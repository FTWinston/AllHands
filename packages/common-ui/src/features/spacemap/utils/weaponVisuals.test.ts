import { CardDefinition } from 'common-data/features/cards/types/CardDefinition';
import { cardDefinitions } from 'common-data/features/cards/utils/cardDefinitions';
import { projectileFlightTime } from 'common-data/features/space/types/WeaponEffect';
import { describe, expect, it } from 'vitest';
import { getWeaponVisual } from './weaponVisuals';

describe('getWeaponVisual', () => {
    const weapons = (Object.entries(cardDefinitions) as [string, CardDefinition][])
        .filter(([, definition]) => definition.targetType === 'weapon-slot')
        .map(([type, { traits }]) => [type, !!traits?.includes('torpedoWeapon')] as const);

    // A torpedo's damage lands once it has flown to its target, so one that looked like a beam would hit long after it was seen to.
    it.each(weapons)('draws %s as a projectile only if it\'s a torpedo (%s)', (weapon, isTorpedo) => {
        const { kind, duration } = getWeaponVisual(weapon);

        expect(kind).toBe(isTorpedo ? 'projectile' : 'beam');
        if (isTorpedo) {
            expect(duration).toBe(projectileFlightTime);
        }
    });
});
