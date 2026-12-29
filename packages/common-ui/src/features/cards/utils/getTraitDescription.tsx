import { isReactorFeedTrait, parseReactorFeedTrait } from 'common-data/features/cards/utils/reactorFeedTraits';
import {
    annihilatingDamageIncrease, blastDamagePercent, blastRadius, corruptingCardCount, disruptingDrawsSkipped, drainingPowerLoss, ensnaringSlowdown, irradiationDamagePerTick, joltingAccuracyLoss, markingAccuracyIncrease,
    resonatingFeedbackDamage,
} from 'common-data/features/cards/utils/weaponTraitStats';
import { overloadingDrainPercent, phasingAbsorptionPercent } from 'common-data/features/ships/utils/shieldStats';
import { describeDistance } from 'common-data/features/space/utils/cells';
import { DisplayableTrait } from './getTraitDisplayName';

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
            return 'Weapon can go on being charged after being fully charged, any number of times, even while it\'s active.';
        case 'reloadable':
            return 'Once this weapon is used up, it can be charged again. This only works once.';
        case 'autocharging':
            return 'Weapon gains charge by itself every few seconds, until it\'s fully charged.';
        case 'hairTrigger':
            return 'Weapon can fire before it\'s fully charged, as soon as it has charge for a shot, and keep charging. Each shot fired early takes its charge off the weapon\'s total.';
        case 'energised':
            return 'Weapon is fully charged as soon as it\'s slotted, so it can\'t be modified.';
        case 'priority':
            return 'Cannot be discarded or otherwise used, except by playing it.';
        case 'unplayable':
            return 'This card cannot be played.';
        case 'caught':
            return 'Your ship is in a tractor beam. Maneuver with high power to break free.';

        // Weapon traits
        case 'energyWeapon':
            return 'A weapon that fires a beam or pulse of energy';
        case 'torpedoWeapon':
            return 'A weapon that fires a projectile';
        case 'blast':
            return `Other ships within ${describeDistance(blastRadius)} of the target, apart from the one firing, take ${blastDamagePercent}% of the damage.`;
        case 'cumbersome':
            return 'Needs to hold aim for 2 seconds';
        case 'draining':
            return `The system hit loses ${drainingPowerLoss} power for a while.`;
        case 'overloading':
            return `Drains the target's shields by ${overloadingDrainPercent}% of the usual amount.`;
        case 'irradiating':
            return `The system hit takes ${irradiationDamagePerTick} damage every few seconds for a while.`;
        case 'hacking':
            return 'The crew system hit can\'t play cards for a while.';
        case 'phasing':
            return `The target's shields absorb only ${phasingAbsorptionPercent}% of their usual share of the damage.`;
        case 'jolting':
            return `The ship hit is ${joltingAccuracyLoss}% less accurate for a moment.`;
        case 'telemetry':
            return 'Science identifies the system hit, so it can be aimed at. If science isn\'t scanning anything, it scans that system.';
        case 'scrambling':
            return 'Shuffles the deck of the system hit.';
        case 'glitching':
            return 'Puts a Glitch card in the hand of the crew system hit. It can only be got rid of by playing it, which damages that system.';
        case 'corrupting':
            return `The next ${corruptingCardCount} cards the system hit would draw become unstable.`;
        case 'disrupting':
            return `The system hit skips its next ${disruptingDrawsSkipped} card draws.`;
        case 'resonating':
            return `The system hit takes ${resonatingFeedbackDamage} damage each time it draws a card, for a while.`;
        case 'annihilating':
            return `The system hit takes ${annihilatingDamageIncrease}% more damage from everything, for a while.`;
        case 'marking':
            return `Shots aimed at the system hit are ${markingAccuracyIncrease}% more accurate, for a while.`;
        case 'ensnaring':
            return `The ship hit's maneuvers are ${ensnaringSlowdown}% slower for a while, wherever the hit lands.`;

        // Deflector effects
        case 'Phased':
            return 'When slotted into the deflector, its effect bypasses shields and other barriers.';
        case 'Coherent':
            return 'When slotted into the deflector, its effect is amplified.';
        case 'Inverted':
            return 'When slotted into the deflector, its effect is reversed.';
        case 'Antiproton':
            return 'When slotted into the deflector, its effect deals damage to affected objects.';
        case 'Tetryon':
            return 'When slotted into the deflector, its effect drains shields from affected ships.';
        case 'Chroniton':
            return 'When slotted into the deflector, its effect slows actions of affected ships.';
        case 'Polaron':
            return 'When slotted into the deflector, its effect drains power from the systems of affected ships.';
        case 'Beam':
            return 'When slotted into the deflector, fires a beam directly at a target when activated.';
        case 'Pulse':
            return 'When slotted into the deflector, emits a pulse in all directions when activated.';
        case 'Burst':
            return 'When slotted into the deflector, emits a slower-moving effect towards a target when activated.';

        default:
            throw new Error(`Card trait not found: ${trait satisfies never}`);
    }
};
