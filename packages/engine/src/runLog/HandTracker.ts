import { crewRoleNames, type CrewRoleName } from 'common-data/features/ships/types/CrewRole';
import type { CardUse, HandCardRecord, StationRecord } from './runEvents';
import type { CardState } from 'src/state/CardState';
import type { PlayerShip } from 'src/state/PlayerShip';
import type { CrewSystemState } from 'src/state/systems/CrewSystemState';

type HeldCard = Omit<HandCardRecord, 'fate'> & { use: CardUse | null };
type StationTimes = Omit<StationRecord, 'ship'>;

type Readiness = 'ready' | 'damaged' | 'unaffordable';

function getReadiness(system: CrewSystemState, card: CardState): Readiness {
    if (card.isDamaged || card.hasTrait('unplayable')) {
        return 'damaged';
    }

    return card.getParameter('cost') > system.powerLevel ? 'unaffordable' : 'ready';
}

/**
 * Follows every card through a ship's hands during an encounter, by looking at them once a tick, and reports each as it leaves.
 * That's enough to know how long it was there and whether it could be played, but not why it left: `using` says when its holder did it.
 */
export class HandTracker {
    private readonly held = new Map<number, HeldCard>();
    /** Cards drawn into a hand that haven't been noticed there yet. */
    private readonly drawn = new Set<number>();
    private stations = new Map<CrewRoleName, StationTimes>();
    private sampledAt = 0;

    constructor(private readonly ship: PlayerShip, private readonly onLeft: (record: HandCardRecord) => void) {
        for (const role of crewRoleNames) {
            ship.getCrewSystem(role).cardDrawn.addListener('runLog', card => this.drawn.add(card.id));
        }
    }

    /** Begin following the hands, which have just been dealt. */
    start(now: number): void {
        this.held.clear();
        this.stations = new Map(crewRoleNames.map(role => [role, { role, emptyHandMs: 0, nothingReadyMs: 0, fullHandMs: 0 }]));
        this.sampledAt = now;
        this.sample(now);
    }

    /** Look at what's in each hand, and count the time since the last look. */
    sample(now: number): void {
        const elapsed = now - this.sampledAt;
        this.sampledAt = now;

        for (const role of crewRoleNames) {
            const system = this.ship.getCrewSystem(role);
            const hand = new Map([...system.hand].map(card => [card.id, card]));

            for (const [cardId, card] of this.held) {
                // A primary card is still in the hand once played, so that's the end of one stay there and the start of another.
                if (card.role === role && (card.use || !hand.has(cardId))) {
                    this.leave(card);
                }
            }

            let anyReady = false;
            for (const [cardId, card] of hand) {
                const readiness = getReadiness(system, card);
                anyReady ||= readiness === 'ready';

                const held = this.held.get(cardId);
                if (!held) {
                    this.held.set(cardId, { role, card: card.type, cardId, drawn: this.drawn.has(cardId), use: null, heldMs: 0, damagedMs: 0, unaffordableMs: 0 });
                    continue;
                }

                held.heldMs += elapsed;
                if (readiness === 'damaged') {
                    held.damagedMs += elapsed;
                } else if (readiness === 'unaffordable') {
                    held.unaffordableMs += elapsed;
                }
            }

            const station = this.stations.get(role)!;
            if (hand.size === 0) {
                station.emptyHandMs += elapsed;
            } else if (!anyReady) {
                station.nothingReadyMs += elapsed;
            }
            if (hand.size >= system.maxHandSize) {
                station.fullHandMs += elapsed;
            }
        }

        this.drawn.clear();
    }

    /** Note that the holder of a card is about to use it, or with null, that they weren't allowed to. Does nothing for a card that isn't in a hand, such as a loaded weapon. */
    using(cardId: number, use: CardUse | null): void {
        const card = this.held.get(cardId);
        if (card) {
            card.use = use;
        }
    }

    /** Stop following the hands, reporting every card still in them, and how each crew member fared. */
    finish(now: number): StationTimes[] {
        this.sample(now);
        for (const card of this.held.values()) {
            this.leave(card, 'held');
        }

        return [...this.stations.values()].map(({ role, emptyHandMs, nothingReadyMs, fullHandMs }) => ({
            role,
            emptyHandMs: Math.round(emptyHandMs),
            nothingReadyMs: Math.round(nothingReadyMs),
            fullHandMs: Math.round(fullHandMs),
        }));
    }

    private leave({ use, ...card }: HeldCard, otherwise: 'lost' | 'held' = 'lost'): void {
        this.held.delete(card.cardId);
        this.onLeft({
            ...card,
            fate: use ?? otherwise,
            heldMs: Math.round(card.heldMs),
            damagedMs: Math.round(card.damagedMs),
            unaffordableMs: Math.round(card.unaffordableMs),
        });
    }
}
