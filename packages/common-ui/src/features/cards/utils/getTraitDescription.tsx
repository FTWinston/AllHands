import { isReactorFeedTrait, parseReactorFeedTrait } from 'common-data/features/cards/utils/reactorFeedTraits';
import {
    fracturingDamageIncrease, blastDamagePercent, blastRadius, corruptingCardCount, disruptingDrawsSkipped, drainingPowerLoss, ensnaringSlowdown, irradiationDamagePerTick, joltingAccuracyLoss, markingAccuracyIncrease,
    resonatingFeedbackDamage,
} from 'common-data/features/cards/utils/weaponTraitStats';
import { systemEffectDefinitions } from 'common-data/features/ships/utils/systemEffectDefinitions';
import { describeDistance } from 'common-data/features/space/utils/cells';
import { DisplayableTrait } from './getTraitDisplayName';

const describeTime = (ms: number) => `${ms / 1000} seconds`;

export const getTraitDescription = (trait: DisplayableTrait): string => {
    if (isReactorFeedTrait(trait)) {
        const { kind, system } = parseReactorFeedTrait(trait);
        return kind === 'rerouted'
            ? `When this is next drawn, the ${system} system draws, instead of the one it usually feeds.`
            : `When this is next drawn, the ${system} system draws too.`;
    }

    switch (trait) {
        case 'damaged':
            return 'Card cannot be used.';
        case 'stabilised':
            return 'Card works again, but damaging it again makes it critically damaged. A station repairs it fully.';
        case 'critical':
            return 'Card cannot be used, and cannot be repaired until this encounter is over, when it is stabilised.';
        case 'primary':
            return 'Card returns to hand when played, unless another copy of it is already there.';
        case 'expendable':
            return 'Card is destroyed when played (not added to the deck).';
        case 'unstable':
            return 'Card shuffles back into the deck when played, instead of going to the bottom.';
        case 'rechargeable':
            return 'Once this weapon is used up, it can be charged again. This only works once.';
        case 'autocharging':
            return 'Weapon gains charge by itself every few seconds, until it\'s fully charged.';
        case 'hairTrigger':
            return 'Weapon can fire before it\'s fully charged, as soon as it has charge for a shot, and keep charging. Each shot fired early takes its charge off the weapon\'s total.';
        case 'energised':
            return 'Weapon is fully charged when slotted, so it can\'t be modified. It can be topped up at any time, even while active.';
        case 'priority':
            return 'Cannot be discarded or otherwise used, except by playing it.';
        case 'unplayable':
            return 'This card cannot be played.';
        case 'restrained':
            return 'Your ship is in a tractor beam. Maneuver with high power to break free.';

        // Weapon traits
        case 'energyWeapon':
            return 'A weapon that fires a beam or pulse of energy';
        case 'torpedoWeapon':
            return 'A weapon that fires a projectile';
        case 'blast':
            return `Other ships within ${describeDistance(blastRadius)} of the target, apart from the one firing, take ${blastDamagePercent}% of the damage.`;
        case 'cumbersome':
            return 'Fire, then hold aim for 2 seconds';
        case 'draining':
            return `The system hit loses ${drainingPowerLoss} power for ${describeTime(systemEffectDefinitions.drained.duration)}.`;
        case 'overloading':
            // See `overloadingDrainPercent`.
            return 'Drains the target\'s shields twice as much.';
        case 'irradiating':
            return `The system hit takes ${irradiationDamagePerTick} damage every ${describeTime(systemEffectDefinitions.irradiated.tickInterval)}, for ${describeTime(systemEffectDefinitions.irradiated.duration)}.`;
        case 'hacking':
            return `The crew system hit can't play cards for ${describeTime(systemEffectDefinitions.hacked.duration)}, or longer if the card says so.`;
        case 'phasing':
            // See `phasingAbsorptionPercent`.
            return 'The target\'s shields absorb half as much damage as usual.';
        case 'jolting':
            return `The ship hit is ${joltingAccuracyLoss}% less accurate for ${describeTime(systemEffectDefinitions.jolted.duration)}.`;
        case 'telemetry':
            return 'Unaimed hits land on a system that science hasn\'t identified yet, if any are left. Science identifies the system hit, and scans it if it isn\'t scanning anything.';
        case 'scrambling':
            return 'Shuffles the deck of the system hit.';
        case 'glitching':
            return 'Puts a Glitch card in the hand of the crew system hit. It can only be got rid of by playing it, which damages that system.';
        case 'corrupting':
            return `The next ${corruptingCardCount} cards the system hit would draw become unstable.`;
        case 'disrupting':
            return `The system hit skips its next ${disruptingDrawsSkipped} card draws.`;
        case 'resonating':
            return `The system hit takes ${resonatingFeedbackDamage} damage each time it draws a card, for ${describeTime(systemEffectDefinitions.feedback.duration)}.`;
        case 'fracturing':
            return `The system hit takes ${fracturingDamageIncrease}% more damage from everything, for ${describeTime(systemEffectDefinitions.antiprotonResidue.duration)}.`;
        case 'marking':
            return `Shots aimed at the system hit are ${markingAccuracyIncrease}% more accurate, for ${describeTime(systemEffectDefinitions.tetryonSaturation.duration)}.`;
        case 'ensnaring':
            return `The ship hit's maneuvers are ${ensnaringSlowdown}% slower for ${describeTime(systemEffectDefinitions.gravitonDrag.duration)}, wherever the hit lands.`;

        // Deflector effects
        case 'Phased':
            return 'When slotted into the deflector, its effect isn\'t weakened by shields.';
        case 'Coherent':
            return 'When slotted into the deflector, its effect lasts longer.';
        case 'Inverted':
            return 'When slotted into the deflector, its effect is reversed, and lands on your own and friendly ships instead of hostile ones.';
        case 'Antiproton':
            return 'When slotted into the deflector, the systems it hits take more damage.';
        case 'Tetryon':
            return 'When slotted into the deflector, shots at the systems it hits are more accurate, and the ship\'s shields are drained and scrambled.';
        case 'Chroniton':
            return 'When slotted into the deflector, the systems it hits fail every other card draw.';
        case 'Polaron':
            return 'When slotted into the deflector, the systems it hits lose power.';
        case 'Beam':
            return 'When slotted into the deflector, it hits one system of the target: the one being scanned, if any.';
        case 'Pulse':
            return 'When slotted into the deflector, it hits every system of the target, but less strongly than a beam.';
        case 'Burst':
            return 'When slotted into the deflector, it hits every system of every hostile ship near yours, but less strongly than a pulse.';

        default:
            throw new Error(`Card trait not found: ${trait satisfies never}`);
    }
};
