import { DisplayableTrait } from './getTraitDisplayName';

export const getTraitDescription = (trait: DisplayableTrait): string => {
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
            return 'Card shuffles back into the deck when played, instead of going on the end.';
        case 'rechargeable':
            return 'Weapon can be topped up with one more card after being fully charged. Doing so removes this trait.';
        case 'priority':
            return 'Cannot be discarded otherwise used, except by playing it.';
        case 'unplayable':
            return 'This card cannot be played.';

        // Weapon traits
        case 'energyWeapon':
            return 'A weapon that fires a beam or pulse of energy';
        case 'torpedoWeapon':
            return 'A weapon that fires a projectile';
        case 'area':
            return 'Damage nearby targets';
        case 'cumbersome':
            return 'Needs to hold aim for 2 seconds';
        case 'draining':
            return 'Adds a power draining effect on target system';
        case 'dampening':
            return 'Extra reduction to shield power';
        case 'persistent':
            return 'Adds a damage over time effect to target system';
        case 'disabling':
            return 'Adds an effect that prevents the target system from playing cards';
        case 'penetrating':
            return 'Partly bypasses shields';
        case 'disrupting':
            return 'Adds a disrupted card to target system hand. Card deals damage when played.';
        case 'destabilizing':
            return 'Adds an unstable effect to cards in the target system\'s hand.';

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
        case 'Graviton':
            return 'When slotted into the deflector, its effect pushes or pulls affected objects.';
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
