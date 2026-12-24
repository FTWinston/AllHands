import { type } from '@colyseus/schema';
import { CardCooldown } from 'common-data/types/Cooldown';
import { CardState } from './CardState';
import { CooldownState } from './CooldownState';

export class CardCooldownState extends CooldownState implements CardCooldown {
    constructor(card: CardState, startTime: number, endTime: number, power: number) {
        super(startTime, endTime);
        this.card = card;
        this.power = power;
    }

    /**
     * No client needs this. It's synced to keep the card in the state for as long as it's in use, as Colyseus has trouble with things that leave the state and come back:
     * - Once a client has gone, what it could see is only forgotten for things that are in the state at the time, and then the next client to join is given its ID.
     *   When the card came back, that client would be sent changes to it, without knowing of it.
     * - If a card leaves the hand, comes back and leaves again between two patches, sending that to a client that has only just joined throws, as does every patch after it.
     */
    @type(CardState) card: CardState;

    @type('number') power: number;
}
