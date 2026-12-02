import { seededRandom } from 'src/testUtils';
import { describe, expect, it } from 'vitest';
import { getSynergyCardTypes } from '../cards/cardSynergies';
import { deliveryCardCount, pickDeliveryCardTypes } from './workOrders';
import type { CardType } from 'common-data/features/cards/utils/cardDefinitions';

describe('pickDeliveryCardTypes', () => {
    // Efficiency, a Gun Line builder, matches the six cards that want weapon charge.
    const matches = getSynergyCardTypes('efficiency');

    it.each([1, 2, 3, 4, 5])('picks different matching types the crew member doesn\'t own (seed %i)', (seed) => {
        const picked = pickDeliveryCardTypes(seededRandom(seed), 'efficiency', new Set());

        expect(picked).toHaveLength(deliveryCardCount);
        expect(new Set(picked).size).toBe(deliveryCardCount);
        for (const type of picked) {
            expect(matches).toContain(type);
        }
    });

    it.each([1, 2, 3, 4, 5])('only tops up with owned types when there aren\'t enough new ones (seed %i)', (seed) => {
        const owned = new Set<CardType>(['steadyFire', 'ionicSurge', 'weaponOvercharge', 'pulseArray']);

        const picked = pickDeliveryCardTypes(seededRandom(seed), 'efficiency', owned);

        expect(picked).toHaveLength(deliveryCardCount);
        expect(picked).toContain('photonicCannon');
        expect(picked).toContain('tractorBeam');
        expect(picked.filter(type => owned.has(type))).toHaveLength(1);
    });

    it('offers fewer cards when there are fewer matches', () => {
        // Ion Projector only matches the two Saboteur payoffs.
        const picked = pickDeliveryCardTypes(seededRandom(1), 'ionProjector', new Set(['exploit']));

        expect([...picked].sort()).toEqual(['cripple', 'exploit']);
    });
});
