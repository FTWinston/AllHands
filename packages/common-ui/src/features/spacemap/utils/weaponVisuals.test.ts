import { CardDefinition } from 'common-data/features/cards/types/CardDefinition';
import { cardDefinitions } from 'common-data/features/cards/utils/cardDefinitions';
import { projectileFlightTime } from 'common-data/features/space/types/WeaponEffect';
import { describe, expect, it } from 'vitest';
import { getWeaponVisual } from './weaponVisuals';

describe('getWeaponVisual', () => {
    const weapons = (Object.entries(cardDefinitions) as [string, CardDefinition][])
        .filter(([, definition]) => definition.targetType === 'weapon-slot')
        .map(([type, { traits }]) => [type, !!traits?.includes('torpedoWeapon')] as const);

    // A torpedo's damage lands once it has flown to its target, so one that looked like anything else would hit long after it was seen to.
    it.each(weapons)('draws %s as a projectile only if it\'s a torpedo (%s)', (weapon, isTorpedo) => {
        const { kind, duration } = getWeaponVisual(weapon);

        expect(kind === 'projectile').toBe(isTorpedo);
        if (isTorpedo) {
            expect(duration).toBe(projectileFlightTime);
        }
    });

    const withRipples = ['ionProjector', 'scrambler', 'tetryonPulse'];

    it.each(weapons.filter(([, isTorpedo]) => !isTorpedo))('draws %s as bolts only if it\'s a cannon, and otherwise as ripples or a beam', (weapon) => {
        expect(getWeaponVisual(weapon).kind).toBe(weapon.endsWith('Cannon') ? 'bolts' : withRipples.includes(weapon) ? 'ripples' : 'beam');
    });

    it('gives every weapon a color of its own, other than the lasers, which share one', () => {
        const others = weapons.filter(([, isTorpedo]) => !isTorpedo).map(([weapon]) => weapon);
        const torpedoes = weapons.filter(([, isTorpedo]) => isTorpedo).map(([weapon]) => weapon);
        const getColor = (weapon: string) => getWeaponVisual(weapon).color;

        expect(getColor('laserCannon')).toBe(getColor('laserArray'));
        expect(new Set(others.map(getColor)).size).toBe(others.length - 1);
        expect(new Set(torpedoes.map(getColor)).size).toBe(torpedoes.length);
    });
});
