import { midiToFrequency } from '../utils/theory';
import type { LoadedInstrument, Recording } from './samples';

/*
 * The music's sounds, with Web Audio: each call schedules one note. The layers play recordings; only the melody's lead is synthesised.
 * Times and lengths are in seconds; velocities from 0 to about 1. `level` is the layer's intensity, which brightens them.
 */

/** What the voices share. */
export interface VoiceKit {
    readonly context: BaseAudioContext;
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

export function createVoiceKit(context: BaseAudioContext): VoiceKit {
    return { context };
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

/** A drum hit, from its recording; `semitones` retunes it. */
export function drum(kit: VoiceKit, destination: AudioNode, time: number, recording: Recording, velocity: number, semitones: number) {
    const { context } = kit;
    const tune = 2 ** (semitones / 12);
    const output = gain(context, 0);
    output.connect(destination);
    output.gain.value = 0.5 * velocity;
    const source = context.createBufferSource();
    source.buffer = recording.buffer;
    source.playbackRate.value = tune;
    source.connect(output);
    startOnTheBeat(source, recording, time, tune);
    source.stop(time + (recording.buffer.duration - recording.lead) / tune);
    cleanUp(source, output);
}
