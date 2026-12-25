import type { CardRangeInfo } from '../features/cards/types/CardRangeInfo';
import type { CardRefusal } from '../features/cards/types/CardRefusal';
import type { OrderPreview } from '../features/cards/types/OrderPreview';
import type { DevEncounterInfo } from '../features/sectors/types/DevEncounterInfo';
import type { CardPlayed } from '../features/ships/types/CardPlayed';
import type { ShipHit } from '../features/ships/types/ShipHit';
import type { WeaponEffect } from '../features/space/types/WeaponEffect';

/** The answer to a client's ping, from which it works out what time it is in the game. */
export interface Pong {
    /** When the client sent its ping, by its own clock, as it said in it. */
    clientSendTime: number;
    serverTime: number;
    timeScale: number;
    /** Set while the server has frozen the game, so its clock isn't advancing whatever the time scale says. */
    paused: boolean;
    devAutoWin: boolean;
}

/** Everything the server sends to clients, besides the state, by the type of message. Both what it sends and what they listen for are type-checked against this. */
export interface ServerMessages {
    /** Welcomes a client that has just joined. */
    joined: {
        crewId: string;
        /** Whether the server has dev tools on. Only crew members are told. */
        devTools?: boolean;
    };
    /** Says which ship the crew has. */
    ship: { shipId: string };
    pong: Pong;
    /** Has clients ping again at once, as the time scale has changed, or the game has been paused or resumed. */
    timeScale: { timeScale: number };
    cardRefused: CardRefusal;
    cardPlayed: CardPlayed;
    shipHit: ShipHit;
    weaponEffect: WeaponEffect;
    orderPreview: OrderPreview;
    devEncounterList: DevEncounterInfo[];
    /** How the card range stands, whenever that changes. Only sent when the dev tools are on. */
    cardRange: CardRangeInfo;
}
