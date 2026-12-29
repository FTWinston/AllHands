import { cardDefinitions } from 'common-data/features/cards/utils/cardDefinitions';
import { hasCardTrait } from 'src/features/cardui/utils/cardTraits';
import { describe, expect, it } from 'vitest';
import { getLockPips, maxLockLevel } from './lockPips';
import { canChargeWeapon, canPlayOnWeapon, canSpendOnCharge, getAimedFor, getChargeValue, isWeaponActive, isWeaponLoaded } from './weaponCards';

const cannon = { type: 'laserCannon' as const };
const torpedo = { type: 'fusionTorpedo' as const };
const tractorBeam = { type: 'tractorBeam' as const };

describe('canPlayOnWeapon', () => {
    it('lets a modifier be played only on a loaded weapon without one, before it has been given any charge', () => {
        const modifier = cardDefinitions.efficiency;

        expect(canPlayOnWeapon(modifier, { card: cannon, modified: false, charge: 0, hasBeenFullyCharged: false })).toBe(true);
        expect(canPlayOnWeapon(modifier, { card: cannon, modified: true, charge: 0, hasBeenFullyCharged: false })).toBe(false);
        expect(canPlayOnWeapon(modifier, { card: null, modified: false, charge: 0, hasBeenFullyCharged: false })).toBe(false);
        expect(canPlayOnWeapon(modifier, { card: cannon, modified: false, charge: 1, hasBeenFullyCharged: false })).toBe(false);
        expect(canPlayOnWeapon(modifier, { card: cannon, modified: false, charge: 0, hasBeenFullyCharged: true })).toBe(false);
    });

    it('still needs the weapon to have the trait the card requires', () => {
        expect(canPlayOnWeapon(cardDefinitions.precisionFocus, { card: torpedo, modified: false, charge: 0, hasBeenFullyCharged: false })).toBe(true);
        expect(canPlayOnWeapon({ targetType: 'weapon', requiredWeaponTrait: 'energyWeapon' }, { card: torpedo, modified: false, charge: 0, hasBeenFullyCharged: false })).toBe(false);
        expect(canPlayOnWeapon({ targetType: 'weapon', requiredWeaponTrait: 'energyWeapon' }, { card: cannon, modified: false, charge: 0, hasBeenFullyCharged: false })).toBe(true);
        expect(canPlayOnWeapon({ targetType: 'weapon', requiredWeaponTrait: 'energyWeapon' }, { card: { ...torpedo, extraTraits: { energyWeapon: 0 } }, modified: false, charge: 0, hasBeenFullyCharged: false })).toBe(true);
    });
});

describe('a modifier that would gain a weapon nothing', () => {
    const fresh = { modified: false, charge: 0, hasBeenFullyCharged: false };

    it('can\'t be played on it: Efficiency on one using 1 charge a shot, Overcharge on one with a single shot, or Reload on one that can already be reloaded', () => {
        expect(canPlayOnWeapon(cardDefinitions.efficiency, { card: { type: 'pulseArray' }, ...fresh })).toBe(false);
        expect(canPlayOnWeapon(cardDefinitions.overcharge, { card: { type: 'fusionTorpedo' }, ...fresh })).toBe(false);
        expect(canPlayOnWeapon(cardDefinitions.reload, { card: { type: 'photonicCannon' }, ...fresh })).toBe(false);

        expect(canPlayOnWeapon(cardDefinitions.efficiency, { card: cannon, ...fresh })).toBe(true);
        expect(canPlayOnWeapon(cardDefinitions.overcharge, { card: cannon, ...fresh })).toBe(true);
        expect(canPlayOnWeapon(cardDefinitions.reload, { card: cannon, ...fresh })).toBe(true);
    });

    it('depends on the weapon as it is now, with any changes to its card or its slot', () => {
        const pulseArray = { type: 'pulseArray' as const };
        expect(canPlayOnWeapon(cardDefinitions.efficiency, { card: { ...pulseArray, modifiers: { chargePerShot: 1 } }, ...fresh })).toBe(true);
        expect(canPlayOnWeapon(cardDefinitions.efficiency, { card: pulseArray, modifiers: { chargePerShot: 1 }, ...fresh })).toBe(true);
        expect(canPlayOnWeapon(cardDefinitions.reload, { card: { ...cannon, extraTraits: { reloadable: 0 } }, ...fresh })).toBe(false);
    });
});

describe('an energised weapon', () => {
    it('is the Tractor Beam, which is also rechargeable', () => {
        expect(hasCardTrait(tractorBeam, 'energised')).toBe(true);
        expect(hasCardTrait(tractorBeam, 'rechargeable')).toBe(true);
        expect(hasCardTrait(cannon, 'energised')).toBe(false);
    });

    it('can\'t take a modifier', () => {
        expect(canPlayOnWeapon(cardDefinitions.efficiency, { card: tractorBeam, modified: false, charge: 0, hasBeenFullyCharged: false })).toBe(false);
    });

    it('counts a gained trait as well as its definition\'s', () => {
        expect(canPlayOnWeapon(cardDefinitions.efficiency, { card: { ...cannon, extraTraits: { energised: 0 } }, modified: false, charge: 0, hasBeenFullyCharged: false })).toBe(false);
    });
});

describe('canChargeWeapon', () => {
    it('lets a weapon be charged until it\'s first full, and not after', () => {
        expect(canChargeWeapon({ card: cannon, charge: 0, hasBeenFullyCharged: false }, 8)).toBe(true);
        expect(canChargeWeapon({ card: cannon, charge: 8, hasBeenFullyCharged: true }, 8)).toBe(false);
        expect(canChargeWeapon({ card: cannon, charge: 6, hasBeenFullyCharged: true }, 8)).toBe(false);
        expect(canChargeWeapon({ card: null, charge: 0, hasBeenFullyCharged: false }, 8)).toBe(false);
    });

    it('lets a rechargeable weapon go on being charged after it\'s been full, whenever it has room', () => {
        const rechargeable = { card: { ...cannon, extraTraits: { rechargeable: 1 } }, hasBeenFullyCharged: true };
        expect(canChargeWeapon({ ...rechargeable, charge: 2 }, 8)).toBe(true);
        expect(canChargeWeapon({ ...rechargeable, charge: 7 }, 8)).toBe(true);
        expect(canChargeWeapon({ ...rechargeable, charge: 8 }, 8)).toBe(false);
    });

    it('lets a Tractor Beam be charged once it has lost charge, active or not, as it\'s rechargeable', () => {
        expect(canChargeWeapon({ card: tractorBeam, charge: 8, hasBeenFullyCharged: true }, 8)).toBe(false);
        expect(canChargeWeapon({ card: tractorBeam, charge: 3, hasBeenFullyCharged: true }, 8)).toBe(true);
    });
});

describe('canSpendOnCharge', () => {
    it('takes weapons and weapon modifiers, but no other card', () => {
        expect(canSpendOnCharge({ type: 'fusionTorpedo' })).toBe(true);
        expect(canSpendOnCharge({ type: 'precisionFocus' })).toBe(true);
        expect(canSpendOnCharge({ type: 'powerCell' })).toBe(true);
        expect(canSpendOnCharge({ type: 'acquireLock' })).toBe(false);
    });

    it('doesn\'t take one that is damaged or priority, even if it only became so', () => {
        for (const trait of ['damaged', 'critical', 'priority'] as const) {
            expect(canSpendOnCharge({ type: 'precisionFocus', extraTraits: { [trait]: 0 } })).toBe(false);
        }
    });

    it('takes an expendable card', () => {
        expect(canSpendOnCharge({ type: 'firingSolutionShot' })).toBe(true);
        expect(canSpendOnCharge({ type: 'precisionFocus', extraTraits: { expendable: 0 } })).toBe(true);
    });
});

describe('isWeaponLoaded', () => {
    it('is once the weapon has been fully charged, or at any time with a hair trigger', () => {
        expect(isWeaponLoaded({ card: cannon, hasBeenFullyCharged: false })).toBe(false);
        expect(isWeaponLoaded({ card: cannon, hasBeenFullyCharged: true })).toBe(true);
        expect(isWeaponLoaded({ card: { ...cannon, extraTraits: { hairTrigger: 1 } }, hasBeenFullyCharged: false })).toBe(true);
        expect(isWeaponLoaded({ card: null, hasBeenFullyCharged: false })).toBe(false);
    });
});

describe('isWeaponActive', () => {
    it('is whether the slot names a target its weapon is active on', () => {
        expect(isWeaponActive({ activeTargetId: 'enemy' })).toBe(true);
        expect(isWeaponActive({ activeTargetId: '' })).toBe(false);
        expect(isWeaponActive({})).toBe(false);
    });
});

describe('getChargeValue', () => {
    it('is a card\'s chargeValue parameter, where it has one', () => {
        expect(getChargeValue({ type: 'firingSolutionShot' })).toBe(1);
    });

    it('is otherwise its cost, including any change to that', () => {
        expect(getChargeValue({ type: 'laserCannon' })).toBe(3);
        expect(getChargeValue({ type: 'powerCell' })).toBe(1);
        expect(getChargeValue({ type: 'laserCannon', modifiers: { cost: -1 } })).toBe(2);
    });
});

describe('getLockPips', () => {
    it(`shows a filled pip for each level of Lock, out of ${maxLockLevel}`, () => {
        expect(maxLockLevel).toBe(5);
        expect(getLockPips(3)).toBe('●●●○○');
        expect(getLockPips(0)).toBe('○○○○○');
        expect(getLockPips(9)).toBe('●●●●●');
    });
});

describe('getAimedFor', () => {
    const siegeLance = { type: 'siegeLance' as const };

    it('is only for a cumbersome weapon', () => {
        expect(getAimedFor({ card: cannon }, 'a', 5000, false)).toBeUndefined();
        expect(getAimedFor({ card: null }, 'a', 5000, false)).toBeUndefined();
        expect(getAimedFor({ card: siegeLance }, 'a', 5000, false)).toBe(0);
    });

    it('is how long the target has been in position, and nothing for one that isn\'t', () => {
        const slot = { card: siegeLance, aimStartTimes: { a: 3500 } };

        expect(getAimedFor(slot, 'a', 5000, false)).toBe(1500);
        expect(getAimedFor(slot, 'b', 5000, false)).toBe(0);
        expect(getAimedFor(slot, null, 5000, false)).toBe(0);
    });

    it('isn\'t needed while the helm is holding the ship steady', () => {
        expect(getAimedFor({ card: siegeLance, aimStartTimes: {} }, 'a', 5000, true)).toBeUndefined();
    });
});
