import { getChargePerShot, getShotsPerLoad } from '../../space/utils/weaponShots';
import type { WeaponTargetCardDefinition } from '../types/CardDefinition';
import type { CardParametersBase } from '../types/CardParameters';
import type { CardTrait } from '../types/CardTrait';

/** What a weapon-target card says about which weapons it can be played on, as their modifier. */
export type WeaponModifierRules = Pick<WeaponTargetCardDefinition, 'targetType' | 'requiredWeaponTrait' | 'refusedWeaponTrait' | 'minChargePerShot' | 'minShotsPerLoad'>;

/** A weapon as it is now: any traits it has gained count, as do any changes to its parameters. */
type Weapon = {
    hasTrait: (trait: CardTrait) => boolean;
    parameters: CardParametersBase;
};

/** Whether a modifier card goes on this kind of weapon. Whether the weapon can take any modifier at all just now (one with charge can't, for example) is a separate matter. */
export function weaponTakesModifier(modifier: WeaponModifierRules, weapon: Weapon): boolean {
    const { requiredWeaponTrait, refusedWeaponTrait, minChargePerShot = 0, minShotsPerLoad = 0 } = modifier;

    return (requiredWeaponTrait === undefined || weapon.hasTrait(requiredWeaponTrait))
        && (refusedWeaponTrait === undefined || !weapon.hasTrait(refusedWeaponTrait))
        && getChargePerShot(weapon.parameters) >= minChargePerShot
        && getShotsPerLoad(weapon.parameters) >= minShotsPerLoad;
}
