import { CardParametersBase } from '../../cards/types/CardParameters';

/** Charge this close to a whole shot's worth counts as that shot, as a shot's share of a weapon's charge can be a fraction. */
export const chargeTolerance = 1e-6;

/** How much of a weapon's charge each shot uses: an even share of its total charge, so that a full load fires exactly its number of shots. */
export function getChargePerShot(parameters: CardParametersBase): number {
    return (parameters['totalCharge'] ?? 0) / Math.max(1, parameters['shots'] ?? 1);
}

/** How many shots a weapon with the given charge has in it, at its charge per shot. */
export function getShotsLeft(charge: number, parameters: CardParametersBase): number {
    const perShot = getChargePerShot(parameters);
    return perShot > 0 ? Math.floor((charge + chargeTolerance) / perShot) : 0;
}
