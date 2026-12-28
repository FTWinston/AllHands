import { ClockTimer } from '@colyseus/timer';
import { describe, expect, it, vi } from 'vitest';

// The same swap as a demo build makes (see `edition.mjs`). The test setup has already registered the full game's content,
// so everything is then imported afresh, for this to have an engine that has only ever been given the demo's.
vi.mock('content/content.shared', () => import('content/demo.shared'));
vi.mock('content/content.engine', () => import('content/demo.engine'));
vi.resetModules();

const { engineContent } = await import('content/content.engine');
const { registerEngineContent } = await import('engine/content/registerEngineContent');
const { sectorThemes } = await import('engine/campaign/sectorThemes');
const { IdPool } = await import('engine/classes/IdPool');
const { GameState } = await import('engine/state/GameState');
const { seededRandom, settleRewards, startCampaign } = await import('engine/testUtils');

registerEngineContent(engineContent);

describe('demo campaign', () => {
    // Which encounters are met on the way depends on the seed.
    it.each([1, 2, 3, 4, 5])('is won by beating its only sector, with seed %i', (seed) => {
        expect(sectorThemes.map(({ id }) => id)).toEqual(['sector1']);

        const state = new GameState(new IdPool(), new ClockTimer(false), 1, seededRandom(seed));
        // Change scenes straight away, rather than waiting for screens to fade.
        state.sceneChangeDelay = 0;
        const { campaign, ships: [ship] } = startCampaign(state);
        expect(state.map!.sectorCount).toBe(1);
        expect(state.phase).toBe('sectorIntro');
        campaign.dismissMessage();
        settleRewards(campaign);
        campaign.warpAway(ship);

        let lastNodeId: string | null = null;
        while (state.phase === 'map') {
            expect(campaign.selectRoute(ship, state.map!.availableNodeIds[0])).toBe(true);
            lastNodeId = state.map!.currentNodeId;
            // Long enough for whatever it starts with to act, and for its ships to draw their cards. How it's won is up to its own tests.
            for (let i = 0; i < 20; i++) {
                state.currentTime += 100;
                campaign.tick(100);
            }
            (campaign.activeEncounter as unknown as { complete(outcome: 'success'): void }).complete('success');
            settleRewards(campaign);
            expect(campaign.warpAway(ship)).toBe(true);
            settleRewards(campaign);
        }

        expect(lastNodeId).toBe(state.map!.bossNodeId);
        expect(state.phase).toBe('sectorOutro');
        expect(state.outcome).toBeNull();

        expect(campaign.dismissMessage()).toBe(true);
        expect(state.outcome).toBe('victory');
        expect(state.gameStatus).toBe('ended');
    });
});
