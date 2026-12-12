import { MusicMixer, type ChannelId } from '../audio/MusicMixer';
import { filter } from '../audio/voices';
import { Conductor, stepsPerBar, type ConductorStep } from '../Conductor';
import { crewLayerIds, layerIds, type LayerId } from '../types/Score';
import type { Score } from '../types/ValidScore';

/*
 * Each layer's loudness at every intensity, measured by rendering the music offline: every layer plays at the same intensity
 * (the reactor and hull up to their power limit of 5), with the build-up off.
 * Each layer is rendered on its own, with its reverb and echo, and measured as ITU-R BS.1770 measures a programme's loudness:
 * K-weighted, in 400 ms blocks, leaving out blocks more than 10 dB under their average (so a sparse part is measured by how loud it is when it plays),
 * over four bars, a whole chord progression, so it's as loud as it is over the song and not just on some of its chords. That's measured twice: on full-range speakers, and on small ones (a laptop or TV) that play next to nothing below about 200 Hz.
 * A layer's loudness is the average of the two, so it's balanced on both; low parts need enough overtones to still be heard on small speakers.
 */

export const balanceLevels = [1, 2, 3, 4, 5, 6, 7] as const;

/** How loud the crew stations' layers should be at intensity 4, in LUFS. */
const targetAtLevel4 = -28.5;

/**
 * How loud the crew stations' layers should be at each intensity, in LUFS:
 * rising evenly through level 4's target, by the band's `dynamics` (in dB) from level 1 to 7.
 */
export function balanceTarget(level: number, dynamics: number) {
    return targetAtLevel4 + (level - 4) * dynamics / 6;
}

/** How far off the target a crew layer may be, in dB. */
export const crewTolerance = 1.5;
/**
 * How far under the target the reactor and hull should sit, in dB, so they're further back than the crew stations, but still heard.
 * As their power only goes up to 5, they're measured against level 5's target at levels 6 and 7.
 */
export const backgroundRange = { min: 2, max: 5 } as const;
const backgroundAim = (backgroundRange.min + backgroundRange.max) / 2;

const measuredChannels: readonly ChannelId[] = [...layerIds, 'melody'];

export interface LayerBalance {
    readonly id: ChannelId;
    /** Loudness at each of `balanceLevels`, in LUFS: the average of the full-range and small-speaker loudness. */
    readonly loudness: readonly number[];
    /** Loudness at each level on full-range speakers, in LUFS. */
    readonly fullRange: readonly number[];
    /** Loudness at each level on small speakers, in LUFS. */
    readonly smallSpeakers: readonly number[];
    /** How far each is from the target (for the reactor and hull, the target at the level they play at), in dB: positive is too loud. */
    readonly offTarget: readonly number[];
    /** The `trim` that would bring each level onto the target, or for the reactor and hull, into the middle of their range under it. Null for the melody. */
    readonly suggestedTrim: readonly number[] | null;
    /** Whether each level is within the tolerance (crew layers), or the right amount under the target (the reactor and hull). Always true for the melody. */
    readonly ok: readonly boolean[];
}

export interface BalanceReport {
    readonly bandName: string;
    readonly songName: string;
    /** The crew layers' target at each of `balanceLevels`, in LUFS. */
    readonly target: readonly number[];
    readonly layers: readonly LayerBalance[];
}

const isCrew = (id: ChannelId) => crewLayerIds.includes(id as LayerId);
const isBackground = (id: ChannelId) => id === 'reactor' || id === 'hull';

/** The intensity a layer plays at, when measuring the given level: the reactor and hull's power only goes up to 5, and they don't play cards. */
const levelFor = (id: LayerId, level: number) => isCrew(id) ? level : Math.min(level, 5);

/** A bar for each level to settle, then four to measure: a whole progression, so every chord is heard at every level, whichever stage is measured. */
const barsPerLevel = 5;

/** Render the score offline at every intensity, and measure each layer. Takes a few seconds; needs a browser. */
export async function measureBalance(score: Score, { stage = 2, sampleRate = 44100 } = {}): Promise<BalanceReport> {
    const barLength = 60 / score.tempo / 4 * stepsPerBar;
    const target = balanceLevels.map(level => balanceTarget(level, score.dynamics));
    const renders = await Promise.all(measuredChannels.map(id => renderAlone(score, id, stage, sampleRate)));

    const layers = measuredChannels.map((id, index): LayerBalance => {
        const measure = (channels: readonly [Float32Array, Float32Array]) => balanceLevels.map((_, levelIndex) => {
            const start = Math.floor((0.05 + (levelIndex * barsPerLevel + 1) * barLength) * sampleRate);
            const end = Math.floor((0.05 + (levelIndex + 1) * barsPerLevel * barLength) * sampleRate);
            return gatedLoudness(channels, start, end, sampleRate);
        });
        const fullRange = measure(renders[index].fullRange);
        const smallSpeakers = measure(renders[index].smallSpeakers);
        const loudness = fullRange.map((full, levelIndex) => round((full + smallSpeakers[levelIndex]) / 2));

        const offTarget = loudness.map((value, levelIndex) => round(value - (isBackground(id) ? target[Math.min(levelIndex, 4)] : target[levelIndex])));
        const trim = score.layers.find(layer => layer.id === id)?.trim ?? null;
        const aim = isBackground(id) ? -backgroundAim : 0;
        return {
            id,
            loudness,
            fullRange: fullRange.map(round),
            smallSpeakers: smallSpeakers.map(round),
            offTarget,
            suggestedTrim: id === 'melody' ? null : offTarget.map((off, levelIndex) => Math.round(((trim?.[levelIndex] ?? 0) - off + aim) * 2) / 2),
            ok: offTarget.map(off => isCrew(id)
                ? Math.abs(off) <= crewTolerance
                : isBackground(id) ? off <= -backgroundRange.min && off >= -backgroundRange.max : true),
        };
    });

    return { bandName: score.bandName, songName: score.songName, target: target.map(round), layers };
}

/** Render one layer (or the melody) on its own through every level, with its reverb and echo, K-weighted, as full-range and small speakers play it. */
async function renderAlone(score: Score, id: ChannelId, stage: number, sampleRate: number) {
    const stepLength = 60 / score.tempo / 4;
    const length = Math.ceil((balanceLevels.length * barsPerLevel + 1) * stepLength * stepsPerBar * sampleRate);
    const context = new OfflineAudioContext(4, length, sampleRate);
    context.destination.channelInterpretation = 'discrete';
    const mixer = new MusicMixer(context, context.createGain(), { volume: 0.7 });
    mixer.applyScore(score);
    await mixer.instrumentsLoaded();

    // BS.1770's K-weighting: a high shelf for the head's effect, and a high-pass for how little we hear the lowest bass.
    const shelf = filter(context, 'highshelf', 1682);
    shelf.gain.value = 4;
    const kWeighted = mixer.mix.connect(shelf).connect(filter(context, 'highpass', 38, -6));
    // Full-range speakers on channels 0 and 1; small speakers, rolling off steeply below 200 Hz, on 2 and 3.
    const merger = context.createChannelMerger(4);
    const splitter = context.createChannelSplitter(2);
    kWeighted.connect(splitter);
    splitter.connect(merger, 0, 0);
    splitter.connect(merger, 1, 1);
    const small = context.createChannelSplitter(2);
    kWeighted.connect(filter(context, 'highpass', 200, -3)).connect(filter(context, 'highpass', 200, -3)).connect(small);
    small.connect(merger, 0, 2);
    small.connect(merger, 1, 3);
    merger.connect(context.destination);

    const conductor = new Conductor(score, { buildUp: false });
    conductor.setStage(stage);
    const stepsPerLevel = barsPerLevel * stepsPerBar;
    for (let step = 0; step < balanceLevels.length * stepsPerLevel; step++) {
        if (step % stepsPerLevel === 0) {
            const level = balanceLevels[step / stepsPerLevel];
            for (const layerId of layerIds) {
                conductor.setPower(layerId, levelFor(layerId, level));
            }
        }
        mixer.play(only(conductor.step(), id), 0.05 + step * stepLength);
    }

    const rendered = await context.startRendering();
    return {
        fullRange: [rendered.getChannelData(0), rendered.getChannelData(1)] as const,
        smallSpeakers: [rendered.getChannelData(2), rendered.getChannelData(3)] as const,
    };
}

/** A step with just one layer's notes, or just the melody's. */
function only(step: ConductorStep, id: ChannelId): ConductorStep {
    return { ...step, layers: step.layers.filter(layer => layer.id === id), melody: id === 'melody' ? step.melody : [] };
}

/** BS.1770 gated loudness between two samples, in LUFS: the power of 400 ms blocks (every 100 ms), leaving out those 10 dB under their average. */
function gatedLoudness([left, right]: readonly [Float32Array, Float32Array], start: number, end: number, sampleRate: number) {
    const block = Math.round(0.4 * sampleRate);
    const hop = Math.round(0.1 * sampleRate);
    const blocks: number[] = [];
    for (let from = start; from + block <= end; from += hop) {
        let power = 0;
        for (let i = from; i < from + block; i++) {
            power += left[i] * left[i] + right[i] * right[i];
        }
        blocks.push(power / block);
    }

    const toLufs = (power: number) => -0.691 + 10 * Math.log10(power + 1e-20);
    const audible = blocks.filter(power => toLufs(power) > -70);
    if (!audible.length) {
        return -70;
    }
    const gate = toLufs(audible.reduce((sum, power) => sum + power, 0) / audible.length) - 10;
    const gated = audible.filter(power => toLufs(power) > gate);
    return toLufs(gated.reduce((sum, power) => sum + power, 0) / gated.length);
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
            ? `${layer.id} at level ${level} is ${layer.loudness[index]} LUFS, ${off > 0 ? `${off} dB over` : `${-off} dB under`} the target; it should be ${backgroundRange.min} to ${backgroundRange.max} dB under`
            : `${layer.id} at level ${level} is ${layer.loudness[index]} LUFS, ${Math.abs(off)} dB ${off > 0 ? 'over' : 'under'} the target of ${report.target[index]}`];
    }));
}

/** The report as a table of loudness at each level, with the target, and under each layer its full-range and small-speaker loudness, and the trim it needs. */
export function formatBalance(report: BalanceReport) {
    const rows = [
        ['level', ...balanceLevels.map(String)],
        ['target', ...report.target.map(String)],
        ...report.layers.flatMap(layer => [
            [layer.id, ...layer.loudness.map(String)],
            ['  full', ...layer.fullRange.map(String)],
            ['  small', ...layer.smallSpeakers.map(String)],
            ...layer.suggestedTrim ? [['  trim', ...layer.suggestedTrim.map(String)]] : [],
        ]),
    ];
    return rows.map(row => row.map(cell => cell.padStart(9)).join('')).join('\n');
}

const round = (value: number) => Math.round(value * 10) / 10;
