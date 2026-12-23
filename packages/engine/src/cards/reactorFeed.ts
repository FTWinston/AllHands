import { ExtraTraitType } from 'common-data/features/cards/types/ExtraTraitType';
import { getReactorCardTypeForSystem } from 'common-data/features/cards/utils/getReactorCardTypeForSystem';
import { getReactorFeedTrait, isReactorFeedTrait, parseReactorFeedTrait, ReactorFeedKind } from 'common-data/features/cards/utils/reactorFeedTraits';
import { ShipSystem, shipSystems } from 'common-data/features/ships/types/ShipSystem';
import type { CardState } from 'src/state/CardState';
import type { Ship } from 'src/state/Ship';

/** Every system that draws a card when this reactor card is played: its own, unless it's been rerouted to another, and any it's been split to. */
export function getSystemsFedBy(card: CardState): ShipSystem[] {
    const feeds = [...card.extraTraits.keys()].filter(isReactorFeedTrait).map(parseReactorFeedTrait);

    const mainSystem = feeds.find(feed => feed.kind === 'rerouted')?.system
        ?? shipSystems.find(system => getReactorCardTypeForSystem(system) === card.type);
    const splitSystems = feeds.filter(feed => feed.kind === 'split').map(feed => feed.system);

    return mainSystem ? [mainSystem, ...splitSystems] : splitSystems;
}

/** Put a reactor card back to feeding only its own system. */
export function clearReactorFeeds(card: CardState) {
    for (const trait of [...card.extraTraits.keys()].filter(isReactorFeedTrait)) {
        card.removeTrait(trait);
    }
}

/**
 * Have the next cards the reactor draws feed the given system: instead of the system each would have fed, or as well as it.
 * It lasts until each card is drawn. Rerouting a card replaces any earlier reroute, but leaves it split.
 * Returns false if that changes nothing, as they all do already.
 */
export function feedNextReactorCards(ship: Ship, kind: ReactorFeedKind, system: ShipSystem, count: number): boolean {
    const trait = getReactorFeedTrait(kind, system);
    let changed = false;

    for (const card of ship.reactorState.deck.slice(0, count)) {
        if (kind === 'split' ? card.hasTrait(trait) : getSystemsFedBy(card)[0] === system) {
            continue;
        }

        if (kind === 'rerouted') {
            for (const other of shipSystems) {
                card.removeTrait(getReactorFeedTrait('rerouted', other));
            }
        }

        // A card that's back to feeding its own system needs no trait to say so.
        if (kind === 'split' || getSystemsFedBy(card)[0] !== system) {
            card.addTrait(trait, ExtraTraitType.RemoveOnPlay);
        }
        changed = true;
    }

    if (changed) {
        ship.updateCardGeneration();
    }
    return changed;
}
