import type { ShipSystem } from '../../ships/types/ShipSystem';

/**
 * A sub-group of @see CardTrait that applies to weapons, affecting how they behave when fired.
 * - blast: other ships near the target take some of the damage.
 * - cumbersome: once fired, needs to hold aim for 2 seconds before it shoots.
 * - draining: the system hit loses power for a while.
 * - overloading: drains the target's shields more than usual.
 * - irradiating: the system hit takes damage every few seconds for a while.
 * - hacking: the crew system hit can't play cards for a while.
 * - phasing: partly bypasses shields.
 * - jolting: the ship hit is less accurate for a short while.
 * - telemetry: the firing ship's science identifies the system hit, and scans it if it's scanning nothing else. An unaimed hit lands on a crew system it hasn't identified yet, if there are any.
 * - scrambling: the system hit has its deck shuffled.
 * - corrupting: the next cards the system hit would draw become unstable, so they shuffle back into its deck once played.
 * - glitching: puts a Glitch card in the hand of the crew system hit, which damages it when played.
 * - disrupting: the system hit skips its next few card draws (Disrupted).
 * - resonating: the system hit takes damage each time it draws a card, for a while (Feedback).
 * - annihilating: the system hit takes more damage from everything, for a while (Antiproton Residue).
 * - marking: shots aimed at the system hit are more accurate, for a while (Tetryon Saturation).
 * - ensnaring: the ship hit's maneuvers are slower for a while, wherever the hit lands (Graviton Drag).
 *   These last five are only carried by enemy weapons (see `CardDefinition.enemyOnly`).
 * - energyWeapon: A group of tactical weapon cards. Shields can be tuned against it.
 * - torpedoWeapon: A group of tactical weapon cards. Shields can be tuned against it.
 */
export type WeaponTrait
    = 'energyWeapon'
        | 'torpedoWeapon'
        | 'blast'
        | 'cumbersome'
        | 'draining'
        | 'overloading'
        | 'irradiating'
        | 'hacking'
        | 'phasing'
        | 'jolting'
        | 'telemetry'
        | 'scrambling'
        | 'corrupting'
        | 'glitching'
        | 'disrupting'
        | 'resonating'
        | 'annihilating'
        | 'marking'
        | 'ensnaring';

/**
 * A trait of a reactor card that changes which systems draw a card when it's drawn, until it is (see `reactorFeed.ts`).
 * - rerouted: that system draws, rather than the reactor card's own.
 * - split: that system draws as well.
 */
export type ReactorFeedTrait = `${'rerouted' | 'split'}${Capitalize<ShipSystem>}`;

/**
 * Traits that can be assigned to cards, giving them unique behavior.
 * Includes all @see WeaponTrait and @see ReactorFeedTrait values, plus:
 * - damaged: Card cannot be used.
 * - stabilised: Card functionality has been restored after being damaged. Damaging it again makes it critical. Only a station removes this.
 * - critical: Card cannot be used, and cannot be repaired during the encounter. It's stabilised once the encounter is over.
 * - primary: Card returns to hand when played, or when it's used up from a slot, rather than going to the deck.
 *   Not if another primary card of the same type is already in the hand, though: then it goes to the deck as normal.
 *   An encounter can deal one that's also expendable, to keep it in a crew member's hand for as long as the encounter lasts.
 * - expendable: Card is destroyed when played, or spent on charging or repairs (not added to the deck).
 * - unstable: Card shuffles back into the deck when played, instead of going on the end.
 * - rechargeable: Once a weapon with this trait is used up, it stays in its slot to be charged again, losing the trait, so that only happens once.
 * - autocharging: A weapon with this trait gains a point of charge every few seconds by itself, until it's fully charged.
 * - hairTrigger: A weapon with this trait can fire before it has been fully charged, as soon as it has charge for a shot. It goes on charging, but each shot fired before it's full takes its charge off the weapon's total, so its load gives no more shots than usual.
 * - energised: A weapon with this trait enters its slot already fully charged, so it can't be given a modifier. (Instant cards can still be played on it.)
 *   It can then be topped up whenever it has room for more charge, any number of times, including while it's active on a target.
 *   These four are how a weapon behaves in its slot, not on hitting a target, so they aren't @see WeaponTrait values.
 * - priority: Cannot be discarded, or spent on charging or repairs. It can only be played.
 * - unplayable: Card cannot be played or discarded.
 * - restrained: Added to every card in helm's hand while the ship is held in another's tractor beam, to say so.
 *   A maneuver started with more helm power than the holder has tactical power breaks free.
 */
export type CardTrait = WeaponTrait | ReactorFeedTrait | 'damaged' | 'stabilised' | 'critical' | 'primary' | 'expendable' | 'unstable' | 'rechargeable' | 'autocharging' | 'hairTrigger' | 'energised' | 'priority' | 'unplayable' | 'restrained';
