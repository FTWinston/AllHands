import { layerIds, type LayerId, type VoiceType } from '../types/Score';
import { loadInstrument, type LoadedInstrument } from './samples';
import { bass, bell, brass, horns, sampled, strings, timpani, createGuitarAmp, createVoiceKit, drum, filter, gain, guitar, lead, pad, pluck, seededRandom, setGuitarAmpLevel, type GuitarAmp, type VoiceKit } from './voices';
import type { ConductorNote, ConductorStep, LayerStep } from '../Conductor';
import type { Instrument } from '../types/Instrument';
import type { Score, ValidLayer } from '../types/ValidScore';

/** The melody's own channel, which isn't a layer: it follows encounter progress rather than a system. */
const melodyChannel = { pan: 0.1, reverb: 0.3, echo: 0.2, volume: 0.6 };

/** A dip around 2 kHz, where speech is clearest, so players can always hear each other over the music. */
const voiceDip = { frequency: 2000, q: 0.8, gain: -5 };

export type ChannelId = LayerId | 'melody';

interface Channel {
    readonly input: GainNode;
    /** Silences the layer for a `cut` damage rule, or the stutter after a hit. */
    readonly gate: GainNode;
    /** Each kick drum pushes this down. */
    readonly duck: GainNode;
    readonly trim: GainNode;
    readonly pan: StereoPannerNode;
    readonly fader: GainNode;
    readonly reverbSend: GainNode;
    readonly echoSend: GainNode;
    readonly analyser: AnalyserNode;
    readonly meterData: Float32Array<ArrayBuffer>;
    amp: GuitarAmp | null;
    layer: ValidLayer | null;
    volume: number;
    muted: boolean;
    solo: boolean;
    lastLevel: number;
    lastAmpLevel: number;
}

/**
 * The music's mixing desk: a channel strip per layer (gate, duck, trim, pan, fader, reverb and echo sends) and one for the melody,
 * into the master bus (fade, voice dip, compressor, volume, limiter). It plays a conductor's steps through the voices, at the times it's given.
 * It works on any audio context, so the balance check can render offline.
 */
export class MusicMixer {
    readonly kit: VoiceKit;
    /** The output, after the master volume and limiter. */
    readonly output: GainNode;
    private readonly bus: GainNode;
    private readonly fade: GainNode;
    private readonly master: GainNode;
    private readonly reverbInput: GainNode;
    private readonly echoInput: GainNode;
    private readonly echo: DelayNode;
    private readonly channels = new Map<ChannelId, Channel>();
    private currentScore: Score | null = null;
    /** Recorded instruments the current score uses: loaded, or still loading. */
    private readonly instruments = new Map<Instrument, LoadedInstrument | null>();
    private readonly loading = new Set<Promise<unknown>>();

    constructor(readonly context: BaseAudioContext, destination: AudioNode, { volume = 0.7, seed = 1 } = {}) {
        this.kit = createVoiceKit(context, seed);

        this.bus = gain(context, 1);
        this.fade = gain(context, 1);
        const dip = filter(context, 'peaking', voiceDip.frequency, voiceDip.q);
        dip.gain.value = voiceDip.gain;
        const compressor = context.createDynamicsCompressor();
        compressor.threshold.value = -16;
        compressor.ratio.value = 3;
        compressor.attack.value = 0.01;
        compressor.release.value = 0.2;
        this.master = gain(context, volume);
        const limiter = context.createDynamicsCompressor();
        limiter.threshold.value = -3;
        limiter.ratio.value = 20;
        limiter.attack.value = 0.002;
        limiter.release.value = 0.1;
        this.output = gain(context, 1);
        this.bus.connect(this.fade).connect(dip).connect(compressor).connect(this.master).connect(limiter).connect(this.output).connect(destination);

        // A dark, 2.8 second hall.
        const random = seededRandom(seed + 1);
        const reverbLength = Math.floor(context.sampleRate * 2.8);
        const impulse = context.createBuffer(2, reverbLength, context.sampleRate);
        for (let channel = 0; channel < 2; channel++) {
            const data = impulse.getChannelData(channel);
            for (let i = 0; i < reverbLength; i++) {
                data[i] = (random() * 2 - 1) * (1 - i / reverbLength) ** 3.5;
            }
        }
        const convolver = context.createConvolver();
        convolver.buffer = impulse;
        this.reverbInput = gain(context, 1);
        this.reverbInput.connect(convolver).connect(filter(context, 'lowpass', 5500)).connect(gain(context, 0.35)).connect(this.bus);

        // A dotted-eighth echo, darkening as it repeats, partly into the reverb.
        this.echoInput = gain(context, 1);
        this.echo = context.createDelay(2);
        this.echo.delayTime.value = 0.45;
        const echoFilter = filter(context, 'lowpass', 3200);
        this.echoInput.connect(this.echo).connect(echoFilter).connect(gain(context, 0.38)).connect(this.echo);
        echoFilter.connect(gain(context, 0.6)).connect(this.bus);
        echoFilter.connect(gain(context, 0.3)).connect(this.reverbInput);

        for (const id of [...layerIds, 'melody'] as const) {
            this.channels.set(id, this.createChannel());
        }
        this.setChannelSettings('melody', melodyChannel);
    }

    get score() {
        return this.currentScore;
    }

    /** Set each channel up for a score's layers: their voices, pans, sends and volumes. Takes effect straight away. */
    applyScore(score: Score) {
        const tempoChanged = score.tempo !== this.currentScore?.tempo;
        this.currentScore = score;

        // Let go of recordings the new score doesn't use, so they can be freed. Notes already playing keep theirs until they end.
        const used = new Set(score.layers.map(layer => layer.instrument));
        for (const instrument of this.instruments.keys()) {
            if (!used.has(instrument)) {
                this.instruments.delete(instrument);
            }
        }

        for (const layer of score.layers) {
            const channel = this.channels.get(layer.id)!;
            channel.layer = layer;
            if (layer.instrument && !this.instruments.has(layer.instrument)) {
                this.loadInstrument(layer.instrument);
            }
            channel.lastLevel = -1;
            if (layer.voice === 'guitar' && !channel.amp) {
                channel.amp = createGuitarAmp(this.kit, channel.input);
            }
            this.setChannelSettings(layer.id, layer);
        }

        if (tempoChanged) {
            // The echo repeats every three steps.
            this.echo.delayTime.setTargetAtTime(60 / score.tempo / 4 * 3, this.context.currentTime, 0.1);
        }
    }

    /** Resolves once every recorded instrument the current score uses has loaded (or failed to). */
    async instrumentsLoaded() {
        await Promise.all(this.loading);
    }

    /**
     * Let go of every loaded recording, so it can be freed: about 12 MB for the recorded orchestra.
     * The next score applied loads what it needs again; until then, its recorded layers are silent.
     */
    releaseInstruments() {
        this.instruments.clear();
    }

    private loadInstrument(instrument: Instrument) {
        this.instruments.set(instrument, null);
        const loading = loadInstrument(this.context, instrument)
            .then((loaded) => {
                // Unless it's been let go of while it was loading.
                if (this.instruments.has(instrument)) {
                    this.instruments.set(instrument, loaded);
                }
            })
            .catch((error: unknown) => {
                console.warn(`Couldn't load the ${instrument.name} recordings`, error);
            })
            .finally(() => {
                this.loading.delete(loading);
            });
        this.loading.add(loading);
    }

    set volume(volume: number) {
        this.master.gain.setTargetAtTime(volume, this.context.currentTime, 0.03);
    }

    setMuted(id: ChannelId, muted: boolean) {
        this.channels.get(id)!.muted = muted;
        this.updateFaders();
    }

    setSolo(id: ChannelId, solo: boolean) {
        this.channels.get(id)!.solo = solo;
        this.updateFaders();
    }

    /** Every channel and the reverb and echo, mixed, before the master bus. The balance check measures it with one layer playing at a time. */
    get mix(): AudioNode {
        return this.bus;
    }

    /** How loud a channel is right now, from 0 to about 1, for a level meter. */
    meter(id: ChannelId) {
        const channel = this.channels.get(id)!;
        channel.analyser.getFloatTimeDomainData(channel.meterData);
        let sum = 0;
        for (const sample of channel.meterData) {
            sum += sample * sample;
        }
        return Math.min(1, Math.sqrt(Math.sqrt(sum / channel.meterData.length)) * 1.9);
    }

    /** Bring the mix back up, after a stop or the outro's fade. */
    resetFade(time = this.context.currentTime) {
        this.fade.gain.cancelScheduledValues(time);
        this.fade.gain.setTargetAtTime(1, time + 0.1, 0.05);
    }

    /** Fade the whole mix out over some seconds, e.g. to stop playing. It stays silent until `resetFade`. */
    fadeOut(seconds: number, time = this.context.currentTime) {
        const param = this.fade.gain;
        // Holding the fade where it is, rather than cancelling, so it doesn't jump back up first if it was already fading.
        if (param.cancelAndHoldAtTime) {
            param.cancelAndHoldAtTime(time);
        } else {
            param.cancelScheduledValues(time);
        }
        param.setTargetAtTime(0, time, seconds / 4);
    }

    /** Play a conductor's step, starting at the given time. */
    play(step: ConductorStep, time: number) {
        const stepLength = step.duration;

        switch (step.fade) {
            case 'pause':
                this.fade.gain.cancelScheduledValues(time);
                this.fade.gain.setTargetAtTime(0, time, stepLength * 4 / 3);
                break;
            case 'resume':
                this.fade.gain.cancelScheduledValues(time);
                this.fade.gain.setTargetAtTime(1, time, 0.05);
                break;
            case 'end':
                this.fade.gain.setValueAtTime(1, time);
                this.fade.gain.setTargetAtTime(0, time, stepLength * 16 * 0.2);
                break;
        }

        const melody = this.channels.get('melody')!;
        for (const note of step.melody) {
            lead(this.kit, melody.input, time + note.offset * stepLength, note.pitches[0], note.length * stepLength, note.velocity, note.level);
        }

        for (const layer of step.layers) {
            this.playLayer(layer, time, stepLength);
        }
    }

    private playLayer(step: LayerStep, time: number, stepLength: number) {
        const channel = this.channels.get(step.id)!;
        const voice = channel.layer?.voice;
        if (!voice) {
            return;
        }

        if (step.level > 0 && step.level !== channel.lastLevel) {
            channel.lastLevel = step.level;
            channel.trim.gain.setTargetAtTime(10 ** (step.trim / 20), time, 0.03);
        }
        if (channel.amp && step.level !== channel.lastAmpLevel) {
            channel.lastAmpLevel = step.level;
            setGuitarAmpLevel(channel.amp, time, step.level);
        }
        if (step.gate) {
            channel.gate.gain.setTargetAtTime(0, time + step.gate.close * stepLength, 0.004);
            channel.gate.gain.setTargetAtTime(1, time + step.gate.open * stepLength, 0.004);
        }

        for (const note of step.notes) {
            this.playNote(channel, voice, note, time + note.offset * stepLength, note.length * stepLength);
        }
    }

    private playNote(channel: Channel, voice: VoiceType, note: ConductorNote, time: number, length: number) {
        switch (voice) {
            case 'drums': {
                const instrument = channel.layer?.instrument;
                const loaded = instrument && this.instruments.get(instrument);
                // Until a kit's recordings have loaded, the layer is silent, rather than switching sound partway through.
                if (!instrument || loaded) {
                    drum(this.kit, channel.input, time, note.drum!, note.velocity, note.semitones ?? 0, loaded?.drums.get(note.drum!));
                }
                if (note.drum === 'kick') {
                    this.duck(time);
                }
                break;
            }
            case 'pad':
                pad(this.kit, channel.input, time, note.pitches, length, note.velocity, note.level);
                break;
            case 'brass':
                brass(this.kit, channel.input, time, note.pitches, length, note.velocity, note.level);
                break;
            case 'strings':
                strings(this.kit, channel.input, time, note.pitches, length, note.velocity, note.level);
                break;
            case 'horns':
                horns(this.kit, channel.input, time, note.pitches, length, note.velocity, note.level);
                break;
            case 'timpani':
                timpani(this.kit, channel.input, time, note.pitches[0], length, note.velocity, note.level);
                break;
            case 'guitar':
                guitar(this.kit, channel.amp!, time, note.pitches, length, note.velocity, note.guitar ?? 'chord');
                break;
            case 'bass':
                bass(this.kit, channel.input, time, note.pitches[0], length, note.velocity, note.level);
                break;
            case 'pluck':
                pluck(this.kit, channel.input, time, note.pitches[0], length, note.velocity, note.level);
                break;
            case 'sampled': {
                const instrument = channel.layer?.instrument;
                const loaded = instrument && this.instruments.get(instrument);
                // Until its recordings have loaded, the layer is silent.
                if (loaded) {
                    sampled(this.kit, channel.input, time, note.pitches, length, note.velocity, note.level, loaded);
                }
                break;
            }
            case 'bell':
                bell(this.kit, channel.input, time, note.pitches[0], length, note.velocity);
                break;
        }
    }

    /** Each kick pushes the layers that duck down, and lets them back up. */
    private duck(time: number) {
        for (const channel of this.channels.values()) {
            const amount = channel.layer?.duck ?? 0;
            if (amount) {
                channel.duck.gain.setValueAtTime(1 - amount, time);
                channel.duck.gain.setTargetAtTime(1, time + 0.02, 0.09);
            }
        }
    }

    private createChannel(): Channel {
        const { context } = this;
        const input = gain(context, 1);
        const gate = gain(context, 1);
        const duck = gain(context, 1);
        const trim = gain(context, 1);
        const pan = context.createStereoPanner();
        const fader = gain(context, 0);
        input.connect(gate).connect(duck).connect(trim).connect(pan).connect(fader).connect(this.bus);

        const reverbSend = gain(context, 0);
        fader.connect(reverbSend).connect(this.reverbInput);
        const echoSend = gain(context, 0);
        fader.connect(echoSend).connect(this.echoInput);

        const analyser = context.createAnalyser();
        analyser.fftSize = 512;
        fader.connect(analyser);

        return {
            input, gate, duck, trim, pan, fader, reverbSend, echoSend, analyser,
            meterData: new Float32Array(analyser.fftSize),
            amp: null,
            layer: null,
            volume: 0,
            muted: false,
            solo: false,
            lastLevel: -1,
            lastAmpLevel: -1,
        };
    }

    private setChannelSettings(id: ChannelId, settings: { pan: number; reverb: number; echo: number; volume: number }) {
        const channel = this.channels.get(id)!;
        const time = this.context.currentTime;
        channel.pan.pan.setTargetAtTime(Math.max(-1, Math.min(1, settings.pan)), time, 0.05);
        channel.reverbSend.gain.setTargetAtTime(settings.reverb, time, 0.05);
        channel.echoSend.gain.setTargetAtTime(settings.echo, time, 0.05);
        channel.volume = settings.volume;
        this.updateFaders();
    }

    private updateFaders() {
        const anySolo = [...this.channels.values()].some(channel => channel.solo);
        const time = this.context.currentTime;
        for (const [id, channel] of this.channels) {
            // Soloing a layer also silences the melody, which has no solo of its own.
            const silenced = channel.muted || (anySolo && (id === 'melody' || !channel.solo));
            channel.fader.gain.setTargetAtTime(silenced ? 0 : channel.volume, time, 0.03);
        }
    }
}
