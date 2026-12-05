import { CardParametersBase } from '../../cards/types/CardParameters';

/** How much of a weapon's charge each shot uses: a whole number, at least 1. */
export function getChargePerShot(parameters: CardParametersBase): number {
    return Math.max(1, parameters['chargePerShot'] ?? 1);
}

/** How many shots a weapon with the given charge has in it, at its charge per shot. Any charge short of another shot is left over. */
export function getShotsLeft(charge: number, parameters: CardParametersBase): number {
    return Math.floor(charge / getChargePerShot(parameters));
}

/** How many shots a full load gives a weapon. */
export function getShotsPerLoad(parameters: CardParametersBase): number {
    return getShotsLeft(parameters['totalCharge'] ?? 0, parameters);
}
