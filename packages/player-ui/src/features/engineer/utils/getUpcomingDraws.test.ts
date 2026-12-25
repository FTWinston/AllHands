import { ExtraTraitType } from 'common-data/features/cards/types/ExtraTraitType';
import { describe, expect, it } from 'vitest';
import { getUpcomingDraws } from './getUpcomingDraws';

describe('getUpcomingDraws', () => {
    it('gives the systems that the next 4 reactor cards are for, in order', () => {
        const draws = getUpcomingDraws([
            { id: 1, type: 'reactorPowerHull' },
            { id: 2, type: 'reactorPowerHelm' },
            { id: 3, type: 'reactorPowerTactical' },
            { id: 4, type: 'reactorPowerReactor' },
            { id: 5, type: 'reactorPowerScience' },
        ]);

        expect(draws).toEqual([
            { cardId: 1, systems: ['hull'], isDamaged: false, isRerouted: false },
            { cardId: 2, systems: ['helm'], isDamaged: false, isRerouted: false },
            { cardId: 3, systems: ['tactical'], isDamaged: false, isRerouted: false },
            { cardId: 4, systems: ['reactor'], isDamaged: false, isRerouted: false },
        ]);
    });

    it('allows for cards that are rerouted, split, both, or damaged', () => {
        const draws = getUpcomingDraws([
            { id: 1, type: 'reactorPowerHelm', extraTraits: { reroutedTactical: ExtraTraitType.RemoveOnPlay } },
            { id: 2, type: 'reactorPowerHelm', extraTraits: { splitTactical: ExtraTraitType.RemoveOnPlay } },
            { id: 3, type: 'reactorPowerHelm', extraTraits: { splitTactical: ExtraTraitType.RemoveOnPlay, reroutedScience: ExtraTraitType.RemoveOnPlay } },
            { id: 4, type: 'reactorPowerHelm', extraTraits: { critical: ExtraTraitType.Normal } },
        ]);

        expect(draws).toEqual([
            { cardId: 1, systems: ['tactical'], isDamaged: false, isRerouted: true },
            { cardId: 2, systems: ['helm', 'tactical'], isDamaged: false, isRerouted: false },
            { cardId: 3, systems: ['science', 'tactical'], isDamaged: false, isRerouted: true },
            { cardId: 4, systems: ['helm'], isDamaged: true, isRerouted: false },
        ]);
    });

    it('gives fewer when the deck is that small', () => {
        expect(getUpcomingDraws([])).toEqual([]);
        expect(getUpcomingDraws([{ id: 1, type: 'reactorPowerHull' }])).toHaveLength(1);
    });
});
