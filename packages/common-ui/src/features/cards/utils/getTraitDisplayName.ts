import { AssignableDeflectorEffectDelivery, AssignableDeflectorEffectSubstance, AssignableDeflectorEffectModifier } from 'common-data/features/cards/types/CardDefinition';
import { CardTrait } from 'common-data/features/cards/types/CardTrait';
import { isReactorFeedTrait, parseReactorFeedTrait } from 'common-data/features/cards/utils/reactorFeedTraits';

export type DisplayableTrait = CardTrait
    | AssignableDeflectorEffectModifier
    | AssignableDeflectorEffectSubstance
    | AssignableDeflectorEffectDelivery;

/**
 * Converts a camelCase trait identifier to a user-friendly display string.
 */
export function getTraitDisplayName(trait: DisplayableTrait): string {
    if (isReactorFeedTrait(trait)) {
        const { kind, system } = parseReactorFeedTrait(trait);
        return `${kind === 'rerouted' ? 'Rerouted' : 'Split'}: ${system}`;
    }

    switch (trait) {
        case 'damaged':
            return 'Damaged';
        case 'stabilised':
            return 'Stabilised';
        case 'critical':
            return 'Critically damaged';
        case 'expendable':
            return 'Expendable';
        case 'unstable':
            return 'Unstable';
        case 'primary':
            return 'Primary';
        case 'rechargeable':
            return 'Rechargeable';
        case 'reloading':
            return 'Reloading';
        case 'autocharging':
            return 'Autocharging';
        case 'hairTrigger':
            return 'Hair-trigger';
        case 'energised':
            return 'Energised';
        case 'priority':
            return 'Priority';
        case 'unplayable':
            return 'Unplayable';
        case 'restrained':
            return 'Restrained';

        // Weapon traits
        case 'energyWeapon':
            return 'Energy weapon';
        case 'torpedoWeapon':
            return 'Torpedo weapon';
        case 'blast':
            return 'Blast';
        case 'cumbersome':
            return 'Cumbersome';
        case 'draining':
            return 'Draining';
        case 'overloading':
            return 'Overloading';
        case 'irradiating':
            return 'Irradiating';
        case 'hacking':
            return 'Hacking';
        case 'phasing':
            return 'Phasing';
        case 'jolting':
            return 'Jolting';
        case 'telemetry':
            return 'Telemetry';
        case 'scrambling':
            return 'Scrambling';
        case 'glitching':
            return 'Glitching';
        case 'corrupting':
            return 'Corrupting';
        case 'disrupting':
            return 'Disrupting';
        case 'resonating':
            return 'Resonating';
        case 'annihilating':
            return 'Annihilating';
        case 'marking':
            return 'Marking';
        case 'ensnaring':
            return 'Ensnaring';

        // Deflector effects
        case 'Phased':
            return 'Modifier: Phased';
        case 'Coherent':
            return 'Modifier: Coherent';
        case 'Inverted':
            return 'Modifier: Inverted';
        case 'Antiproton':
            return 'Substance: Antiproton';
        case 'Tetryon':
            return 'Substance: Tetryon';
        case 'Chroniton':
            return 'Substance: Chroniton';
        case 'Polaron':
            return 'Substance: Polaron';
        case 'Beam':
            return 'Delivery: Beam';
        case 'Pulse':
            return 'Delivery: Pulse';
        case 'Burst':
            return 'Delivery: Burst';

        default:
            throw new Error(`Card trait not found: ${trait satisfies never}`);
    }
}
