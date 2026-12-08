import { midiToFrequency } from '../utils/theory';
import type { LoadedInstrument, Recording } from './samples';
import type { DrumSound } from '../types/Score';

/*
 * The band's instruments, synthesised with Web Audio: each call schedules one note, from oscillators, noise, filters and gain envelopes.
 * Times and lengths are in seconds; velocities from 0 to about 1. `level` is the layer's intensity, which brightens most of them.
 */

/** What the voices share: noise, the guitar's distortion curve and its rendered strings. */
export interface VoiceKit {
    readonly context: BaseAudioContext;
    readonly noise: AudioBuffer;
    readonly distortion: Float32Array<ArrayBuffer>;
    readonly strings: Map<string, AudioBuffer>;
    /** Seeded, so a render comes out the same each time (which the balance check relies on). */
    readonly random: () => number;
}

/** A small, fast, seeded random number generator (mulberry32). */
export function seededRandom(seed: number) {
    let state = seed >>> 0;
    return () => {
        state = (state + 0x6D2B79F5) >>> 0;
        let t = state;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

export function createVoiceKit(context: BaseAudioContext, seed = 1): VoiceKit {
    const random = seededRandom(seed);

    const noise = context.createBuffer(1, context.sampleRate * 2, context.sampleRate);
    const noiseData = noise.getChannelData(0);
    for (let i = 0; i < noiseData.length; i++) {
        noiseData[i] = random() * 2 - 1;
    }

    // A soft, slightly asymmetric clipping curve, for the guitar amp's drive.
    const distortion = new Float32Array(2048);
    for (let i = 0; i < distortion.length; i++) {
        const x = i / 1023.5 - 1;
        distortion[i] = Math.tanh(3 * x + 0.15 * x * x) / Math.tanh(3);
    }

    return { context, noise, distortion, strings: new Map(), random };
}

export function gain(context: BaseAudioContext, value: number) {
    const node = context.createGain();
    node.gain.value = value;
    return node;
}

export function filter(context: BaseAudioContext, type: BiquadFilterNode['type'], frequency: number, q?: number) {
    const node = context.createBiquadFilter();
    node.type = type;
    node.frequency.value = frequency;
    if (q !== undefined) {
        node.Q.value = q;
    }
    return node;
}

function oscillator(context: BaseAudioContext, type: OscillatorNode['type'], frequency: number, start: number, end: number, detune = 0) {
    const node = context.createOscillator();
    node.type = type;
    node.frequency.value = frequency;
    node.detune.value = detune;
    node.start(start);
    node.stop(end);
    return node;
}

/** Disconnect a note's output once its source has finished, so the graph doesn't grow. */
function cleanUp(source: AudioScheduledSourceNode, output: AudioNode) {
    source.onended = () => output.disconnect();
}

function noiseBurst(kit: VoiceKit, start: number, end: number, destination: AudioNode) {
    const source = kit.context.createBufferSource();
    source.buffer = kit.noise;
    source.connect(destination);
    source.start(start, (start * 7.3) % 1.5);
    source.stop(end);
    return source;
}

/** Two detuned saws through a resonant low-pass that snaps shut, over a sine sub: the bassline. Its filter opens up with intensity. */
export function bass(kit: VoiceKit, destination: AudioNode, time: number, pitch: number, length: number, velocity: number, level: number) {
    const { context } = kit;
    const frequency = midiToFrequency(pitch);
    const end = time + length + 0.4;
    const output = gain(context, 0);
    const lowPass = filter(context, 'lowpass', 100, 7);
    const cutoff = 110 + level * 150;

    output.gain.setValueAtTime(0, time);
    output.gain.linearRampToValueAtTime(0.3 * velocity, time + 0.006);
    output.gain.setValueAtTime(0.3 * velocity, time + length * 0.9);
    output.gain.setTargetAtTime(0, time + length * 0.9, 0.05);
    lowPass.frequency.setValueAtTime(cutoff * 3.2, time);
    lowPass.frequency.setTargetAtTime(cutoff, time + 0.005, 0.08);

    for (const detune of [-7, 7]) {
        oscillator(context, 'sawtooth', frequency, time, end, detune).connect(lowPass);
    }
    const sub = oscillator(context, 'sine', frequency, time, end);
    const subLevel = gain(context, 0.45);
    sub.connect(subLevel).connect(output);
    lowPass.connect(output);
    output.connect(destination);
    cleanUp(sub, output);
}

/** A square and a saw, plucked through a closing filter: the arpeggio. */
export function pluck(kit: VoiceKit, destination: AudioNode, time: number, pitch: number, length: number, velocity: number, level: number) {
    const { context } = kit;
    const frequency = midiToFrequency(pitch);
    const end = time + 1.2;
    const output = gain(context, 0);
    const lowPass = filter(context, 'lowpass', 100, 4);

    output.gain.setValueAtTime(0, time);
    output.gain.linearRampToValueAtTime(0.15 * velocity, time + 0.003);
    output.gain.setTargetAtTime(0, time + 0.01, Math.min(0.2, length * 0.5) + 0.04);
    lowPass.frequency.setValueAtTime(1100 + level * 450, time);
    lowPass.frequency.setTargetAtTime(380, time + 0.005, 0.12);

    const square = oscillator(context, 'square', frequency, time, end);
    const saw = oscillator(context, 'sawtooth', frequency, time, end, 8);
    square.connect(lowPass);
    saw.connect(lowPass);
    lowPass.connect(output).connect(destination);
    cleanUp(square, output);
}

/** Two-operator FM, its brightness decaying: bells. */
export function bell(kit: VoiceKit, destination: AudioNode, time: number, pitch: number, _length: number, velocity: number) {
    const { context } = kit;
    const frequency = midiToFrequency(pitch);
    const end = time + 2.6;
    const output = gain(context, 0);
    const carrier = oscillator(context, 'sine', frequency, time, end);
    const modulator = oscillator(context, 'sine', frequency * 3, time, end);
    const depth = gain(context, 0);

    depth.gain.setValueAtTime(frequency * 1.8, time);
    depth.gain.setTargetAtTime(frequency * 0.1, time, 0.25);
    modulator.connect(depth).connect(carrier.frequency);

    output.gain.setValueAtTime(0, time);
    output.gain.linearRampToValueAtTime(0.12 * velocity, time + 0.002);
    output.gain.setTargetAtTime(0, time + 0.005, 0.5);
    carrier.connect(output).connect(destination);
    cleanUp(carrier, output);
}

/** Detuned saws for each chord note, swelling in through a filter that opens with intensity: the pad. */
export function pad(kit: VoiceKit, destination: AudioNode, time: number, pitches: readonly number[], length: number, velocity: number, level: number) {
    const { context } = kit;
    const end = time + length + 2.2;
    const output = gain(context, 0);
    const lowPass = filter(context, 'lowpass', 100, 0.8);
    const cutoff = 380 + level * 300;
    const peak = 0.075 * velocity * Math.min(1, 3 / pitches.length);
    const releaseAt = time + Math.max(0.4, length - 0.1);

    lowPass.frequency.setValueAtTime(cutoff * 0.6, time);
    lowPass.frequency.linearRampToValueAtTime(cutoff, time + length * 0.5);
    output.gain.setValueAtTime(0, time);
    output.gain.linearRampToValueAtTime(peak, time + 0.4);
    output.gain.setValueAtTime(peak, releaseAt);
    output.gain.setTargetAtTime(0, releaseAt, 0.5);

    let first: OscillatorNode | null = null;
    for (const pitch of pitches) {
        for (const detune of [-9, 9]) {
            const saw = oscillator(context, 'sawtooth', midiToFrequency(pitch), time, end, detune);
            saw.connect(lowPass);
            first ??= saw;
        }
    }
    lowPass.connect(output).connect(destination);
    if (first) {
        cleanUp(first, output);
    }
}

/**
 * Detuned saws for each chord note through a resonant low-pass that blares open and settles back: polysynth brass.
 * Harder hits and higher intensities open it further.
 */
export function brass(kit: VoiceKit, destination: AudioNode, time: number, pitches: readonly number[], length: number, velocity: number, level: number) {
    const { context } = kit;
    const end = time + length + 0.6;
    const output = gain(context, 0);
    const lowPass = filter(context, 'lowpass', 100, 2.5);
    const base = 320 + level * 110;
    const peak = 0.085 * velocity * Math.min(1, 3 / pitches.length);
    const releaseAt = time + Math.max(0.08, length * 0.9);

    lowPass.frequency.setValueAtTime(base, time);
    lowPass.frequency.linearRampToValueAtTime(base * (3 + velocity * 2.5), time + 0.07);
    lowPass.frequency.setTargetAtTime(base * 1.7, time + 0.07, 0.25);
    output.gain.setValueAtTime(0, time);
    output.gain.linearRampToValueAtTime(peak, time + 0.025);
    output.gain.setValueAtTime(peak, releaseAt);
    output.gain.setTargetAtTime(0, releaseAt, 0.12);

    let first: OscillatorNode | null = null;
    for (const pitch of pitches) {
        for (const detune of [-6, 6]) {
            const saw = oscillator(context, 'sawtooth', midiToFrequency(pitch), time, end, detune);
            // Each note scoops up into pitch, like a brass player's attack.
            saw.detune.setValueAtTime(detune - 25, time);
            saw.detune.linearRampToValueAtTime(detune, time + 0.05);
            saw.connect(lowPass);
            first ??= saw;
        }
    }
    lowPass.connect(output).connect(destination);
    if (first) {
        cleanUp(first, output);
    }
}

/**
 * A string section: three slightly detuned saws per note, each with its own drifting vibrato, through a body EQ, with a little bow noise.
 * Long notes bow in slowly, and short ones are played spiccato. Higher intensities brighten it.
 */
export function strings(kit: VoiceKit, destination: AudioNode, time: number, pitches: readonly number[], length: number, velocity: number, level: number) {
    const { context, random } = kit;
    const short = length < 0.3;
    const attack = short ? 0.015 : Math.min(0.35, Math.max(0.06, length * 0.25));
    const release = short ? 0.07 : 0.3;
    const releaseAt = time + Math.max(attack, length * (short ? 0.6 : 0.92));
    const end = releaseAt + release * 6;
    const peak = 0.05 * velocity * Math.min(1, 3 / pitches.length);

    const output = gain(context, 0);
    output.gain.setValueAtTime(0, time);
    output.gain.linearRampToValueAtTime(peak, time + attack);
    output.gain.setValueAtTime(peak, releaseAt);
    output.gain.setTargetAtTime(0, releaseAt, release);

    const highPass = filter(context, 'highpass', 160, 0.6);
    const lowPass = filter(context, 'lowpass', 100, 0.7);
    const cutoff = 1100 + level * 300 + velocity * 900;
    lowPass.frequency.setValueAtTime(cutoff * 0.5, time);
    lowPass.frequency.linearRampToValueAtTime(cutoff, time + attack * 1.5);
    const box = filter(context, 'peaking', 450, 1);
    box.gain.value = -4;
    const rosin = filter(context, 'peaking', 2800, 1.2);
    rosin.gain.value = 3;
    lowPass.connect(highPass).connect(box).connect(rosin).connect(output).connect(destination);

    let first: OscillatorNode | null = null;
    for (const pitch of pitches) {
        const frequency = midiToFrequency(pitch);
        const vibrato = oscillator(context, 'sine', 4.8 + random() * 1.2, time, end);
        for (const [detune, depth] of [[-13, 7], [0, -9], [12, 8]]) {
            const saw = oscillator(context, 'sawtooth', frequency, time, end, detune);
            const vibratoDepth = gain(context, 0);
            vibratoDepth.gain.setValueAtTime(0, time);
            vibratoDepth.gain.linearRampToValueAtTime(depth, time + 0.4);
            vibrato.connect(vibratoDepth).connect(saw.detune);
            saw.connect(lowPass);
            first ??= saw;
        }
    }

    // The bow catching the strings.
    const bow = filter(context, 'bandpass', 2200, 0.9);
    const bowLevel = gain(context, 0);
    bowLevel.gain.setValueAtTime(0.06 * velocity, time);
    bowLevel.gain.setTargetAtTime(0, time + 0.01, short ? 0.02 : 0.06);
    noiseBurst(kit, time, time + 0.3, bow);
    bow.connect(bowLevel).connect(output);

    if (first) {
        cleanUp(first, output);
    }
}

/**
 * A horn section: a saw and a triangle per note through a dark, gentle low-pass that opens as it's blown, with a late vibrato.
 * Rounder than synth brass; harder hits and higher intensities make it brassier.
 */
export function horns(kit: VoiceKit, destination: AudioNode, time: number, pitches: readonly number[], length: number, velocity: number, level: number) {
    const { context } = kit;
    const attack = Math.min(0.12, 0.03 + length * 0.1);
    const releaseAt = time + Math.max(attack, length * 0.9);
    const end = releaseAt + 1;
    const peak = 0.1 * velocity * Math.min(1, 3 / pitches.length);
    const cutoff = 420 + level * 90 + velocity * 700;

    const output = gain(context, 0);
    output.gain.setValueAtTime(0, time);
    output.gain.linearRampToValueAtTime(peak, time + attack);
    output.gain.setValueAtTime(peak, releaseAt);
    output.gain.setTargetAtTime(0, releaseAt, 0.15);

    const lowPass = filter(context, 'lowpass', 100, 0.6);
    lowPass.frequency.setValueAtTime(cutoff * 0.45, time);
    lowPass.frequency.linearRampToValueAtTime(cutoff, time + attack + 0.05);
    lowPass.frequency.setTargetAtTime(cutoff * 0.8, time + attack + 0.05, 0.4);
    const warmth = filter(context, 'peaking', 380, 0.8);
    warmth.gain.value = 3;
    lowPass.connect(warmth).connect(output).connect(destination);

    const vibrato = oscillator(context, 'sine', 5, time, end);
    const vibratoDepth = gain(context, 0);
    vibratoDepth.gain.setValueAtTime(0, time + 0.3);
    vibratoDepth.gain.linearRampToValueAtTime(7, time + 0.8);
    vibrato.connect(vibratoDepth);

    let first: OscillatorNode | null = null;
    for (const pitch of pitches) {
        const frequency = midiToFrequency(pitch);
        for (const [type, detune] of [['sawtooth', -5], ['triangle', 5]] as const) {
            const source = oscillator(context, type, frequency, time, end, detune);
            vibratoDepth.connect(source.detune);
            source.connect(lowPass);
            first ??= source;
        }
    }
    if (first) {
        cleanUp(first, output);
    }
}

/** Partials of a timpani's head, relative to its note: their frequency, level and how many seconds they ring. */
const timpaniPartials = [[1, 1, 1.4], [1.5, 0.45, 0.8], [1.99, 0.3, 0.6], [2.44, 0.16, 0.45], [2.98, 0.1, 0.35]] as const;

/** A timpani: a few inharmonic partials that settle into pitch, and a felt mallet's thud. Higher intensities bring out the upper partials. */
export function timpani(kit: VoiceKit, destination: AudioNode, time: number, pitch: number, _length: number, velocity: number, level: number) {
    const { context } = kit;
    const frequency = midiToFrequency(pitch);
    const output = gain(context, 0.5 * velocity);
    output.connect(destination);

    let first: OscillatorNode | null = null;
    timpaniPartials.forEach(([ratio, amount, ring], index) => {
        const partial = oscillator(context, 'sine', frequency * ratio, time, time + ring * 4);
        partial.detune.setValueAtTime(35, time);
        partial.detune.setTargetAtTime(0, time, 0.04);
        const partialLevel = gain(context, 0);
        const brightness = index ? 0.6 + level * 0.1 : 1;
        partialLevel.gain.setValueAtTime(amount * brightness, time);
        partialLevel.gain.setTargetAtTime(0, time + 0.01, ring / 3);
        partial.connect(partialLevel).connect(output);
        first ??= partial;
    });

    const mallet = filter(context, 'lowpass', 900, 0.7);
    const malletLevel = gain(context, 0);
    malletLevel.gain.setValueAtTime(0.5, time);
    malletLevel.gain.setTargetAtTime(0, time + 0.005, 0.015);
    noiseBurst(kit, time, time + 0.1, mallet);
    mallet.connect(malletLevel).connect(output);

    if (first) {
        cleanUp(first, output);
    }
}

/**
 * Recorded notes: each pitch plays the nearest recording, sped up or slowed down to it.
 * Sustained instruments loop for as long as the note is held, then fade; others ring out. Higher intensities and harder hits are brighter.
 */
export function sampled(kit: VoiceKit, destination: AudioNode, time: number, pitches: readonly number[], length: number, velocity: number, level: number, loaded: LoadedInstrument) {
    const { context } = kit;
    const { release = 0.25, shortUnder = 0.4 } = loaded.instrument;
    const short = length < shortUnder && loaded.short.length > 0;
    const samples = short ? loaded.short : loaded.samples;
    const loopFrom = short ? undefined : loaded.instrument.loopFrom;
    const peak = 0.5 * velocity * Math.min(1, 3 / pitches.length);
    const output = gain(context, 0);
    const lowPass = filter(context, 'lowpass', 1800 + level * 900 + velocity * 3000, 0.5);
    lowPass.connect(output).connect(destination);

    let end = time;
    if (loopFrom !== undefined) {
        const releaseAt = time + Math.max(0.05, length * 0.95);
        output.gain.setValueAtTime(peak, releaseAt);
        output.gain.setTargetAtTime(0, releaseAt, release / 3);
        end = releaseAt + release * 2;
    }

    let first: AudioBufferSourceNode | null = null;
    let earliest = time;
    for (const pitch of pitches) {
        let nearest = samples[0];
        for (const sample of samples) {
            if (Math.abs(sample.pitch - pitch) < Math.abs(nearest.pitch - pitch)) {
                nearest = sample;
            }
        }

        const source = context.createBufferSource();
        source.buffer = nearest.buffer;
        const rate = 2 ** ((pitch - nearest.pitch) / 12);
        source.playbackRate.value = rate;
        if (loopFrom !== undefined) {
            source.loop = true;
            source.loopStart = loopFrom;
            source.loopEnd = nearest.buffer.duration;
        }
        source.connect(lowPass);
        earliest = Math.min(earliest, startOnTheBeat(source, nearest, time, rate));
        source.stop(loopFrom !== undefined ? end : time - nearest.lead / rate + nearest.buffer.duration / rate);
        first ??= source;
    }
    output.gain.setValueAtTime(0, earliest);
    output.gain.linearRampToValueAtTime(peak, earliest + 0.005);
    if (first) {
        cleanUp(first, output);
    }
}

/**
 * Start a recording early by its lead, so its note is heard to start at `time`.
 * If it's too late for that, it starts straight away, partway in. Returns when it starts.
 */
function startOnTheBeat(source: AudioBufferSourceNode, recording: Recording, time: number, rate: number) {
    const from = time - recording.lead / rate;
    const startAt = Math.max(from, source.context.currentTime);
    source.start(startAt, (startAt - from) * rate);
    return startAt;
}

/** A saw with delayed vibrato, and a sub-octave once it's busier: the melody. */
export function lead(kit: VoiceKit, destination: AudioNode, time: number, pitch: number, length: number, velocity: number, level: number) {
    const { context } = kit;
    const frequency = midiToFrequency(pitch);
    const end = time + length + 0.6;
    const output = gain(context, 0);
    const lowPass = filter(context, 'lowpass', 1500 + level * 350, 2);
    const peak = 0.11 * velocity;

    output.gain.setValueAtTime(0, time);
    output.gain.linearRampToValueAtTime(peak, time + 0.02);
    output.gain.setValueAtTime(peak, time + length * 0.95);
    output.gain.setTargetAtTime(0, time + length * 0.95, 0.08);

    const vibrato = oscillator(context, 'sine', 5.2, time, end);
    const vibratoDepth = gain(context, 0);
    vibratoDepth.gain.setValueAtTime(0, time);
    vibratoDepth.gain.linearRampToValueAtTime(12, time + 0.35);
    vibrato.connect(vibratoDepth);

    const sources = [oscillator(context, 'sawtooth', frequency, time, end)];
    if (level >= 3) {
        sources.push(oscillator(context, 'triangle', frequency / 2, time, end));
    }
    for (const source of sources) {
        vibratoDepth.connect(source.detune);
        source.connect(lowPass);
    }
    lowPass.connect(output).connect(destination);
    cleanUp(sources[0], output);
}

/** The guitar's amp: drive, a mid scoop, presence and a speaker cabinet. Palm-muted notes go in through a low-pass first. */
export interface GuitarAmp {
    readonly input: GainNode;
    readonly muted: BiquadFilterNode;
    readonly drive: GainNode;
    readonly cabinet: BiquadFilterNode;
}

export function createGuitarAmp(kit: VoiceKit, destination: AudioNode): GuitarAmp {
    const { context } = kit;
    const input = gain(context, 1);
    const muted = filter(context, 'lowpass', 650, 0.7);
    muted.connect(input);

    const highPass = filter(context, 'highpass', 90);
    const drive = gain(context, 5);
    const shaper = context.createWaveShaper();
    shaper.curve = kit.distortion;
    shaper.oversample = '4x';
    const scoop = filter(context, 'peaking', 750, 0.9);
    scoop.gain.value = -6;
    const presence = filter(context, 'peaking', 2400, 1);
    presence.gain.value = 3;
    const cabinet = filter(context, 'lowpass', 4300, 0.9);
    const cabinet2 = filter(context, 'lowpass', 6500, 0.5);
    const post = gain(context, 0.16);

    input.connect(highPass).connect(drive).connect(shaper).connect(scoop).connect(presence).connect(cabinet).connect(cabinet2).connect(post).connect(destination);
    return { input, muted, drive, cabinet };
}

/** More drive and brightness with each intensity level (which the layer's `trim` evens out). */
export function setGuitarAmpLevel(amp: GuitarAmp, time: number, level: number) {
    amp.drive.gain.setTargetAtTime(1 + level * 0.9, time, 0.15);
    amp.cabinet.frequency.setTargetAtTime(1700 + level * 450, time, 0.15);
    amp.muted.frequency.setTargetAtTime(450 + level * 80, time, 0.15);
}

/** A Karplus-Strong plucked string, rendered once per pitch (and side, so the double-tracked chords differ). */
function guitarString(kit: VoiceKit, pitch: number, side: number) {
    const key = `${pitch}_${side}`;
    const cached = kit.strings.get(key);
    if (cached) {
        return cached;
    }

    const { context, random } = kit;
    const sampleRate = context.sampleRate;
    const length = Math.floor(sampleRate * 2.6);
    const buffer = context.createBuffer(1, length, sampleRate);
    const data = buffer.getChannelData(0);
    const delay = sampleRate / midiToFrequency(pitch) - 0.5;
    const whole = Math.floor(delay);
    const fraction = delay - whole;

    let previous = 0;
    for (let i = 0; i <= whole + 1 && i < length; i++) {
        previous = previous * 0.45 + (random() * 2 - 1) * 0.55;
        data[i] = previous;
    }
    for (let i = whole + 2; i < length; i++) {
        const a = data[i - whole] * (1 - fraction) + data[i - whole - 1] * fraction;
        const b = data[i - whole - 1] * (1 - fraction) + data[i - whole - 2] * fraction;
        data[i] = 0.996 * 0.5 * (a + b);
    }

    kit.strings.set(key, buffer);
    return buffer;
}

/**
 * A synthetic electric guitar: plucked strings through the amp.
 * Chords are double-tracked left and right; `mute` is a palm-muted chug; `lead` is one centred note that slides up into pitch and gains vibrato.
 */
export function guitar(kit: VoiceKit, amp: GuitarAmp, time: number, pitches: readonly number[], length: number, velocity: number, style: 'chord' | 'mute' | 'lead') {
    const { context } = kit;
    const muted = style === 'mute';
    const isLead = style === 'lead';
    const end = time + (muted ? 0.35 : length + 0.4);
    const peak = (isLead ? 0.75 : 0.5) * velocity;

    for (const side of isLead ? [0] : [0, 1]) {
        const start = time + side * 0.008;
        const output = gain(context, 0);
        const panner = context.createStereoPanner();
        panner.pan.value = isLead ? 0.12 : side ? 0.75 : -0.75;

        output.gain.setValueAtTime(0, start);
        output.gain.linearRampToValueAtTime(peak, start + 0.002);
        if (muted) {
            output.gain.setTargetAtTime(0, start + 0.03, 0.07);
        } else {
            output.gain.setValueAtTime(peak, start + length * 0.95);
            output.gain.setTargetAtTime(0, start + length * 0.95, isLead ? 0.1 : 0.06);
        }

        pitches.forEach((pitch, index) => {
            const source = context.createBufferSource();
            source.buffer = guitarString(kit, pitch, side);
            if (isLead) {
                source.detune.setValueAtTime(-90, start);
                source.detune.linearRampToValueAtTime(0, start + 0.06);
                const vibrato = oscillator(context, 'sine', 5.6, start, end);
                const depth = gain(context, 0);
                depth.gain.setValueAtTime(0, start + 0.2);
                depth.gain.linearRampToValueAtTime(18, start + 0.5);
                vibrato.connect(depth).connect(source.detune);
            }
            source.connect(output);
            source.start(start + index * 0.004);
            source.stop(end);
            if (index === 0) {
                cleanUp(source, panner);
            }
        });

        output.connect(panner).connect(muted ? amp.muted : amp.input);
    }
}

/** A drum hit, from a recording if one is given; `semitones` retunes it. */
export function drum(kit: VoiceKit, destination: AudioNode, time: number, sound: DrumSound, velocity: number, semitones: number, recording?: Recording) {
    const { context } = kit;
    const tune = 2 ** (semitones / 12);
    const output = gain(context, 0);
    output.connect(destination);

    if (recording) {
        output.gain.value = 0.5 * velocity;
        const source = context.createBufferSource();
        source.buffer = recording.buffer;
        source.playbackRate.value = tune;
        source.connect(output);
        startOnTheBeat(source, recording, time, tune);
        source.stop(time + (recording.buffer.duration - recording.lead) / tune);
        cleanUp(source, output);
        return;
    }

    switch (sound) {
        case 'kick': {
            const body = oscillator(context, 'sine', 150 * tune, time, time + 0.45);
            body.frequency.exponentialRampToValueAtTime(42 * tune, time + 0.12);
            output.gain.setValueAtTime(0.9 * velocity, time);
            output.gain.exponentialRampToValueAtTime(0.001, time + 0.4);
            body.connect(output);
            const click = gain(context, 0.2 * velocity);
            const highPass = filter(context, 'highpass', 3000);
            noiseBurst(kit, time, time + 0.015, highPass);
            highPass.connect(click).connect(destination);
            cleanUp(body, output);
            break;
        }
        case 'snare': {
            const bandPass = filter(context, 'bandpass', 1900 * tune, 0.8);
            noiseBurst(kit, time, time + 0.25, bandPass);
            bandPass.connect(output);
            output.gain.setValueAtTime(0.5 * velocity, time);
            output.gain.exponentialRampToValueAtTime(0.001, time + 0.2);
            const body = oscillator(context, 'triangle', 185 * tune, time, time + 0.15);
            const bodyLevel = gain(context, 0);
            bodyLevel.gain.setValueAtTime(0.3 * velocity, time);
            bodyLevel.gain.exponentialRampToValueAtTime(0.001, time + 0.1);
            body.connect(bodyLevel).connect(destination);
            break;
        }
        case 'hat':
        case 'open': {
            const highPass = filter(context, 'highpass', 7500 * tune);
            noiseBurst(kit, time, time + 0.4, highPass);
            highPass.connect(output);
            output.gain.setValueAtTime(0.2 * velocity, time);
            output.gain.exponentialRampToValueAtTime(0.001, time + (sound === 'open' ? 0.32 : 0.05));
            break;
        }
        case 'tom': {
            const body = oscillator(context, 'sine', 170 * tune, time, time + 0.35);
            body.frequency.exponentialRampToValueAtTime(105 * tune, time + 0.2);
            output.gain.setValueAtTime(0.55 * velocity, time);
            output.gain.exponentialRampToValueAtTime(0.001, time + 0.3);
            body.connect(output);
            break;
        }
        case 'crash': {
            const highPass = filter(context, 'highpass', 4500 * tune);
            noiseBurst(kit, time, time + 1.8, highPass);
            highPass.connect(output);
            output.gain.setValueAtTime(0.22 * velocity, time);
            output.gain.exponentialRampToValueAtTime(0.001, time + 1.7);
            break;
        }
    }
}
