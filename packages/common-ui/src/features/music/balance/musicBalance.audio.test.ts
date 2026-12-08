import { uiContent } from 'content/content.ui';
import { describe, expect, it } from 'vitest';
import { registerUiContent } from '../../../content/registerUiContent';
import { Conductor } from '../Conductor';
import { MusicPlayer } from '../MusicPlayer';
import { getBands, getSong } from '../musicRegistry';
import { validateScore } from '../utils/validateScore';
import { balanceProblems, formatBalance, measureBalance } from './measureBalance';

/*
 * Renders each band offline in a real browser, and checks its layers' loudness against the target curve (see the Balance check story).
 * Slow, and fails whenever a band's sound changes, so it isn't part of the unit tests: run it with `npm run test:music-balance -- --run`.
 */

/** The song every band is measured with. */
const referenceSong = 'shakedown';

// Registered here rather than in a setup file, as that would bring in the engine's content too. The bands are listed as the tests are collected.
registerUiContent(uiContent);

describe('music balance', () => {
    it('builds the player\'s audio graph, and plays a step', async () => {
        const context = new OfflineAudioContext(2, 44100, 44100);
        const { score } = validateScore(getBands()[0][1], getSong(referenceSong)!);
        const player = new MusicPlayer(context);
        player.mixer.applyScore(score!);
        // The band's recordings load first; until then, their layers are silent.
        await player.mixer.instrumentsLoaded();
        player.mixer.play(new Conductor(score!).step(), 0);
        const rendered = await context.startRendering();
        expect(rendered.getChannelData(0).some(sample => sample !== 0)).toBe(true);
        player.dispose();
    });

    it.each(getBands())('keeps band %s on the target curve', async (_id, band) => {
        const { score, errors } = validateScore(band, getSong(referenceSong)!);
        expect(errors).toEqual([]);
        const report = await measureBalance(score!);
        expect(balanceProblems(report), `${band.name}, in dB:\n${formatBalance(report)}\n`).toEqual([]);
    });
});
