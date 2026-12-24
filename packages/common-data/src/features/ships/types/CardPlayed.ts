import { CrewRoleName } from './CrewRole';

/**
 * Sent to every client on a crew whenever one of its crew members plays a card successfully during an encounter, e.g. for the music to follow.
 * Spending a card to charge a weapon counts. Discarding doesn't, and nor do the reactor's and hull's cards, which play themselves.
 */
export interface CardPlayed {
    system: CrewRoleName;
}
