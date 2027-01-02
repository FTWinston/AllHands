import type { ScanTargetCardDefinition } from '../types/CardDefinition';

/** The deflector's slots (players know it as the projector), each of which takes a scan card for one part of the deflector's effect. */
export type DeflectorSlotName = 'modifier' | 'substance' | 'delivery';

/** Which part of a card's definition each slot is for: a card without it can't go there. */
export const deflectorSlotParts = {
    modifier: 'deflectorModifier',
    substance: 'deflectorSubstance',
    delivery: 'deflectorDelivery',
} as const satisfies Record<DeflectorSlotName, keyof ScanTargetCardDefinition>;

export function isDeflectorSlotName(name: string): name is DeflectorSlotName {
    return Object.hasOwn(deflectorSlotParts, name);
}

/** What a card is played on to put it in one of the deflector's slots. */
export function getDeflectorSlotTargetId(slot: DeflectorSlotName): string {
    return `deflector/${slot}`;
}
