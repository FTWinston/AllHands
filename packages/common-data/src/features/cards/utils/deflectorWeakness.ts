import type { AssignableDeflectorEffectDelivery, AssignableDeflectorEffectModifier, AssignableDeflectorEffectSubstance, DeflectorEffectDelivery, DeflectorEffectModifier, DeflectorEffectSubstance } from '../types/CardDefinition';

/**
 * What a system is vulnerable to: a deflector with these three parts, each of which counts by itself.
 * It never names a part that an empty slot gives, as that would take no finding.
 */
export interface DeflectorWeakness {
    modifier: AssignableDeflectorEffectModifier;
    substance: AssignableDeflectorEffectSubstance;
    delivery: AssignableDeflectorEffectDelivery;
}

export const weaknessModifiers = ['Phased', 'Coherent', 'Inverted'] as const satisfies readonly DeflectorWeakness['modifier'][];
export const weaknessSubstances = ['Antiproton', 'Tetryon', 'Chroniton', 'Polaron'] as const satisfies readonly DeflectorWeakness['substance'][];
export const weaknessDeliveries = ['Beam', 'Pulse', 'Burst'] as const satisfies readonly DeflectorWeakness['delivery'][];

/** How much more damage, in percent, the next shot to hit a weak point does, for a deflector that matched none, one, two or all three parts of its weakness. */
export const weakPointDamageBonuses = [0, 25, 50, 100] as const;

/** How many parts of a weakness a deflector loaded with the given parts matches. */
export function countMatchingParts(
    weakness: DeflectorWeakness,
    parts: { modifier: DeflectorEffectModifier; substance: DeflectorEffectSubstance; delivery: DeflectorEffectDelivery }
): 0 | 1 | 2 | 3 {
    return (Number(parts.modifier === weakness.modifier)
        + Number(parts.substance === weakness.substance)
        + Number(parts.delivery === weakness.delivery)) as 0 | 1 | 2 | 3;
}

/** The deflector card that matches every part of a weakness. */
export function getWeaknessCardType({ modifier, substance, delivery }: DeflectorWeakness) {
    return `deflector${modifier}${substance}${delivery}` as const;
}
