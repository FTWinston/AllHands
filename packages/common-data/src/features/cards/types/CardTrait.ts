/**
 * A sub-group of @see CardTrait that applies to weapons, affecting how they behave when fired.
 * - blast: other ships near the target take some of the damage.
 * - cumbersome: needs to hold aim for 2 seconds.
 * - sapping: the system hit loses power for a while.
 * - overloading: drains the target's shields more than usual.
 * - irradiating: the system hit takes damage every few seconds for a while.
 * - hacking: the crew system hit can't play cards for a while.
 * - phasing: partly bypasses shields.
 * - suppressing: the ship hit is less accurate for a short while.
 * - telemetry: the system hit is shown to the firing ship's science, as a scan would.
 * - scrambling: the system hit has its deck shuffled.
 * - corrupting: the next cards the system hit would draw become unstable, so they shuffle back into its deck once played.
 * - glitching: puts a Glitch card in the hand of the crew system hit, which damages it when played.
 * - energyWeapon: A group of tactical weapon cards. Shields can be tuned against it.
 * - torpedoWeapon: A group of tactical weapon cards. Shields can be tuned against it.
 */
export type WeaponTrait
    = 'energyWeapon'
        | 'torpedoWeapon'
        | 'blast'
        | 'cumbersome'
        | 'sapping'
        | 'overloading'
        | 'irradiating'
        | 'hacking'
        | 'phasing'
        | 'suppressing'
        | 'telemetry'
        | 'scrambling'
        | 'corrupting'
        | 'glitching';

/**
 * Traits that can be assigned to cards, giving them unique behavior.
 * Includes all @see WeaponTrait values, plus:
 * - damaged: Card cannot be used.
 * - stabilised: Card functionality has been restored after being damaged. Damaging it again makes it critical. Only a station removes this.
 * - critical: Card cannot be used, and cannot be repaired during the encounter. It's stabilised once the encounter is over.
 * - primary: Card returns to hand when played, or when it's used up from a slot, rather than going to the deck.
 *   Not if another primary card of the same type is already in the hand, though: then it goes to the deck as normal.
 *   An encounter can deal one that's also expendable, to keep it in a crew member's hand for as long as the encounter lasts.
 * - expendable: Card is destroyed when played (not added to the deck).
 * - unstable: Card shuffles back into the deck when played, instead of going on the end.
 * - rechargeable: A weapon with this trait can go on being charged after it has been fully charged, any number of times, including while it's active on a target.
 * - energised: A weapon with this trait enters its slot already fully charged, so it can't be given a modifier. (Instant cards can still be played on it.)
 *   These two are how a weapon behaves in its slot, not on hitting a target, so they aren't @see WeaponTrait values.
 * - priority: Cannot be discarded or used for charging, can only be played.
 * - unplayable: Card cannot be played or discarded.
 * - caught: Added to every card in helm's hand while the ship is held in another's tractor beam, to say so.
 *   A manoeuvre started with more helm power than the holder has tactical power breaks free.
 */
export type CardTrait = WeaponTrait | 'damaged' | 'stabilised' | 'critical' | 'primary' | 'expendable' | 'unstable' | 'rechargeable' | 'energised' | 'priority' | 'unplayable' | 'caught';
