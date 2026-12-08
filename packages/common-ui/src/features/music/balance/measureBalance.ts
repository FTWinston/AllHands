import { MusicMixer, type ChannelId } from '../audio/MusicMixer';
import { Conductor, stepsPerBar } from '../Conductor';
import { crewLayerIds, layerIds, type LayerId } from '../types/Score';
import type { Score } from '../types/ValidScore';

/*
 * Each layer's loudness at every intensity, measured by rendering the music offline, as it was measured for the prototype:
 * every layer plays at the same intensity (the reactor and hull up to their power limit of 5), with the build-up off,
 * and each channel's fader output is A-weighted (to count roughly what laptop speakers can play) and averaged over two bars.
 */

export const balanceLevels = [1, 2, 3, 4, 5, 6, 7] as const;

/** How loud the crew stations' layers should be at each intensity, in dB: about -45 at level 1, rising evenly to -38 at level 7. */
export function balanceTarget(level: number) {
    return -45 + (level - 1) * 7 / 6;
}

/** How far off the target a crew layer may be, in dB. */
export const crewTolerance = 1.5;
/** How far under the target the reactor and hull must stay, in dB, so they sit further back than the crew stations. */
export const backgroundMargin = 2;

const fftSize = 8192;
const hopSize = 4096;
const measuredChannels: readonly ChannelId[] = [...layerIds, 'melody'];

export interface LayerBalance {
    readonly id: ChannelId;
    /** A-weighted loudness at each of `balanceLevels`, in dB. */
    readonly loudness: readonly number[];
    /** How far each is from the target, in dB: positive is too loud. */
    readonly offTarget: readonly number[];
    /** For crew layers, the `trim` that would bring each level onto the target. */
    readonly suggestedTrim: readonly number[] | null;
    /** Whether each level is within the tolerance (crew layers), or far enough under the target (the reactor and hull). Always true for the melody. */
    readonly ok: readonly boolean[];
}

export interface BalanceReport {
    readonly bandName: string;
    readonly songName: string;
    readonly layers: readonly LayerBalance[];
}

const isCrew = (id: ChannelId) => crewLayerIds.includes(id as LayerId);
const isBackground = (id: ChannelId) => id === 'reactor' || id === 'hull';

/** The intensity a layer plays at, when measuring the given level: the reactor and hull's power only goes up to 5, and they don't play cards. */
const levelFor = (id: LayerId, level: number) => isCrew(id) ? level : Math.min(level, 5);

/** Render the score offline at every intensity, and measure each layer. Takes a few seconds; needs a browser. */
export async function measureBalance(score: Score, { stage = 2, sampleRate = 44100 } = {}): Promise<BalanceReport> {
    const stepLength = 60 / score.tempo / 4;
    const barLength = stepLength * stepsPerBar;
    // A bar for each level to settle, then two to measure.
    const barsPerLevel = 3;
    const length = Math.ceil((balanceLevels.length * barsPerLevel + 1) * barLength * sampleRate);

    const context = new OfflineAudioContext(measuredChannels.length, length, sampleRate);
    context.destination.channelInterpretation = 'discrete';
    const mixer = new MusicMixer(context, context.createGain(), { volume: 0.7 });
    mixer.applyScore(score);
    await mixer.instrumentsLoaded();

    // Each channel's fader goes to its own channel of the render, mixed down to mono as an analyser would.
    const merger = context.createChannelMerger(measuredChannels.length);
    measuredChannels.forEach((id, index) => {
        const mono = context.createGain();
        mono.channelCount = 1;
        mono.channelCountMode = 'explicit';
        mono.channelInterpretation = 'speakers';
        mixer.channelOutput(id).connect(mono).connect(merger, 0, index);
    });
    merger.connect(context.destination);

    const conductor = new Conductor(score, { buildUp: false });
    conductor.setStage(stage);
    const stepsPerLevel = barsPerLevel * stepsPerBar;
    for (let step = 0; step < balanceLevels.length * stepsPerLevel; step++) {
        if (step % stepsPerLevel === 0) {
            const level = balanceLevels[step / stepsPerLevel];
            for (const id of layerIds) {
                conductor.setPower(id, levelFor(id, level));
            }
        }
        mixer.play(conductor.step(), 0.05 + step * stepLength);
    }

    const rendered = await context.startRendering();
    const weights = aWeights(sampleRate);

    const layers = measuredChannels.map((id, index): LayerBalance => {
        const samples = rendered.getChannelData(index);
        const loudness = balanceLevels.map((_, levelIndex) => {
            const start = Math.floor((0.05 + (levelIndex * barsPerLevel + 1) * barLength) * sampleRate);
            const end = Math.floor((0.05 + (levelIndex + 1) * barsPerLevel * barLength) * sampleRate);
            return round(weightedLoudness(samples, start, end, weights));
        });

        const offTarget = loudness.map((value, levelIndex) => round(value - balanceTarget(balanceLevels[levelIndex])));
        const trim = score.layers.find(layer => layer.id === id)?.trim ?? null;
        return {
            id,
            loudness,
            offTarget,
            suggestedTrim: isCrew(id) ? offTarget.map((off, levelIndex) => Math.round(((trim?.[levelIndex] ?? 0) - off) * 2) / 2) : null,
            ok: offTarget.map(off => isCrew(id) ? Math.abs(off) <= crewTolerance : isBackground(id) ? off <= -backgroundMargin : true),
        };
    });

    return { bandName: score.bandName, songName: score.songName, layers };
}

/** What's out of balance, in words; empty if nothing is. */
export function balanceProblems(report: BalanceReport) {
    return report.layers.flatMap(layer => layer.ok.flatMap((ok, index) => {
        if (ok) {
            return [];
        }
        const level = balanceLevels[index];
        const off = layer.offTarget[index];
        return [isBackground(layer.id)
            ? `${layer.id} at level ${level} is ${layer.loudness[index]} dB, only ${-off} dB under the target; it should be at least ${backgroundMargin} dB under`
            : `${layer.id} at level ${level} is ${layer.loudness[index]} dB, ${Math.abs(off)} dB ${off > 0 ? 'over' : 'under'} the target of ${round(balanceTarget(level))}`];
    }));
}

/** The report as a table of loudness at each level, with the target. */
export function formatBalance(report: BalanceReport) {
    const rows = [
        ['level', ...balanceLevels.map(String)],
        ['target', ...balanceLevels.map(level => round(balanceTarget(level)).toString())],
        ...report.layers.map(layer => [layer.id, ...layer.loudness.map(String)]),
    ];
    return rows.map(row => row.map(cell => cell.padStart(9)).join('')).join('\n');
}

const round = (value: number) => Math.round(value * 10) / 10;

/** The A-weighting curve's power gain at each FFT bin, normalised to 0 dB at 1 kHz. */
function aWeights(sampleRate: number) {
    const weights = new Float64Array(fftSize / 2);
    const binWidth = sampleRate / fftSize;
    for (let i = 1; i < weights.length; i++) {
        const f2 = (i * binWidth) ** 2;
        const response = (12194 ** 2 * f2 * f2) / ((f2 + 20.6 ** 2) * Math.sqrt((f2 + 107.7 ** 2) * (f2 + 737.9 ** 2)) * (f2 + 12194 ** 2));
        weights[i] = response * response * 10 ** (2 / 10);
    }
    return weights;
}

/** Average A-weighted power over overlapping frames between two samples, windowed and scaled as an AnalyserNode does, in dB. */
function weightedLoudness(samples: Float32Array, start: number, end: number, weights: Float64Array) {
    const window = blackman();
    const real = new Float64Array(fftSize);
    const imaginary = new Float64Array(fftSize);
    let total = 0;
    let frames = 0;

    for (let frame = start; frame + fftSize <= end; frame += hopSize) {
        for (let i = 0; i < fftSize; i++) {
            real[i] = samples[frame + i] * window[i];
            imaginary[i] = 0;
        }
        fft(real, imaginary);

        let power = 0;
        for (let i = 1; i < fftSize / 2; i++) {
            power += (real[i] ** 2 + imaginary[i] ** 2) / (fftSize * fftSize) * weights[i];
        }
        total += power;
        frames++;
    }

    return 10 * Math.log10(total / Math.max(1, frames) + 1e-20);
}

let blackmanWindow: Float64Array | null = null;

function blackman() {
    if (!blackmanWindow) {
        blackmanWindow = new Float64Array(fftSize);
        for (let i = 0; i < fftSize; i++) {
            blackmanWindow[i] = 0.42 - 0.5 * Math.cos(2 * Math.PI * i / fftSize) + 0.08 * Math.cos(4 * Math.PI * i / fftSize);
        }
    }
    return blackmanWindow;
}

/** An in-place radix-2 FFT. */
function fft(real: Float64Array, imaginary: Float64Array) {
    const n = real.length;
    for (let i = 1, j = 0; i < n; i++) {
        let bit = n >> 1;
        for (; j & bit; bit >>= 1) {
            j ^= bit;
        }
        j ^= bit;
        if (i < j) {
            [real[i], real[j]] = [real[j], real[i]];
            [imaginary[i], imaginary[j]] = [imaginary[j], imaginary[i]];
        }
    }

    for (let size = 2; size <= n; size <<= 1) {
        const angle = -2 * Math.PI / size;
        const stepReal = Math.cos(angle);
        const stepImaginary = Math.sin(angle);
        for (let start = 0; start < n; start += size) {
            let twiddleReal = 1;
            let twiddleImaginary = 0;
            for (let k = 0; k < size / 2; k++) {
                const a = start + k;
                const b = a + size / 2;
                const productReal = real[b] * twiddleReal - imaginary[b] * twiddleImaginary;
                const productImaginary = real[b] * twiddleImaginary + imaginary[b] * twiddleReal;
                real[b] = real[a] - productReal;
                imaginary[b] = imaginary[a] - productImaginary;
                real[a] += productReal;
                imaginary[a] += productImaginary;
                const nextReal = twiddleReal * stepReal - twiddleImaginary * stepImaginary;
                twiddleImaginary = twiddleReal * stepImaginary + twiddleImaginary * stepReal;
                twiddleReal = nextReal;
            }
        }
    }
}
