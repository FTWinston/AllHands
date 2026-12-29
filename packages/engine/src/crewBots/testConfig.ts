import { buildDecks } from './decks';
import type { RunConfig } from './types';

/** A short fight, for tests to have crew bots play. */
export const testConfig = (overrides: Partial<RunConfig> = {}): RunConfig => ({
    encounterId: 'skirmish', elite: false, seed: 3, skill: 0.7, decks: buildDecks({}), answers: 'first', maxSeconds: 40, tryEverything: false, trace: true, ...overrides,
});
