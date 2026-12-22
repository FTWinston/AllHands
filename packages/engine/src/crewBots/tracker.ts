import { crewRoleNames, type CrewRoleName } from 'common-data/features/ships/types/CrewRole';
import type { BlockedReason, CardTally } from './types';
import type { CardType } from 'common-data/features/cards/utils/cardDefinitions';
import type { PlayerShip } from 'src/state/PlayerShip';

export type CardAction = 'played' | 'spent' | 'discarded';

/** One copy of a card, for as long as it stays in a hand. */
interface Held {
    role: CrewRoleName;
    type: CardType;
    /** Whether its holder has looked at it yet. */
    seen: boolean;
    everPlayable: boolean;
    action: CardAction | null;
}

/** Follows every card through the crew's hands, to report what happened to it. */
export class CardTracker {
    readonly tallies: Partial<Record<CardType, CardTally>> = {};
    private readonly held = new Map<number, Held>();

    constructor(private readonly ship: PlayerShip) {
        for (const role of crewRoleNames) {
            const system = ship.getCrewSystem(role);
            system.cardAddedToHand.addListener('crewBots', card => this.added(role, card.id, card.type));
        }
    }

    tally(role: CrewRoleName, type: CardType): CardTally {
        return this.tallies[type] ??= {
            role, drawn: 0, played: 0, spent: 0, discarded: 0, taken: 0, held: 0, neverPlayable: 0, refusals: 0, shots: 0, playableSeconds: 0, blockedSeconds: {},
        };
    }

    private added(role: CrewRoleName, cardId: number, type: CardType) {
        this.tally(role, type).drawn++;
        this.held.set(cardId, { role, type, seen: false, everPlayable: false, action: null });
    }

    /** What the card's holder made of it, over the given time since they last looked. */
    status(cardId: number, status: BlockedReason | 'playable', seconds: number) {
        const card = this.held.get(cardId);
        if (!card) {
            return;
        }

        card.seen = true;
        if (status === 'playable' || status === 'pointless') {
            card.everPlayable = true;
        }

        const tally = this.tally(card.role, card.type);
        if (status === 'playable') {
            tally.playableSeconds += seconds;
        } else {
            tally.blockedSeconds[status] = (tally.blockedSeconds[status] ?? 0) + seconds;
        }
    }

    acted(cardId: number, action: CardAction) {
        const card = this.held.get(cardId);
        if (!card) {
            return;
        }

        card.everPlayable = true;
        card.action = action;
        this.tally(card.role, card.type)[action]++;
    }

    /** Notice what has left the hands. Call after every tick. */
    sweep() {
        for (const [cardId, card] of this.held) {
            const stillHeld = this.ship.getCrewSystem(card.role).hand.some(candidate => candidate.id === cardId);
            if (stillHeld) {
                // A primary card can come straight back to hand once played.
                card.action = null;
                continue;
            }

            const tally = this.tally(card.role, card.type);
            if (!card.action) {
                tally.taken++;
            }
            if (card.seen && !card.everPlayable) {
                tally.neverPlayable++;
            }
            this.held.delete(cardId);
        }

        // A primary card comes back without being drawn, once whatever it did is over (it was in a weapon slot, say). It's been playable already.
        for (const role of crewRoleNames) {
            for (const { id, type } of this.ship.getCrewSystem(role).hand) {
                if (!this.held.has(id)) {
                    this.held.set(id, { role, type, seen: false, everPlayable: true, action: null });
                }
            }
        }
    }

    /** Count what's still in hand as the run ends. */
    finish() {
        this.sweep();
        for (const card of this.held.values()) {
            const tally = this.tally(card.role, card.type);
            tally.held++;
            if (card.seen && !card.everPlayable) {
                tally.neverPlayable++;
            }
        }
        this.held.clear();
    }
}
