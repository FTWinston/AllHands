import { crewRoleNames, type CrewRoleName } from 'common-data/features/ships/types/CrewRole';
import { table } from './markdown';
import type { CardType } from 'common-data/features/cards/utils/cardDefinitions';

/** What became of every copy of a card that came into a hand. The crew bots and people's games are both counted this way, so that they can be compared. */
export interface CardFates {
    role: CrewRoleName;
    /** Times a copy came into the hand, other than by coming back to it after being used. */
    drawn: number;
    /** Times it was played: loaded, for a weapon. A card that comes back to the hand can be played more often than it's drawn. */
    played: number;
    /** Times it was spent on charging a weapon or on repair capacity, instead of being played. */
    spent: number;
    /** Times its holder threw it away. */
    discarded: number;
    /** Times the game took it from the hand: damage, an effect, or the encounter. */
    taken: number;
    /** Copies still held when the encounter ended. */
    held: number;
    /** Plays, and shots for a weapon or the deflector, that the game turned down. */
    refusals: number;
    /** Shots fired, for a weapon, other than by a card that fires several at once. */
    shots: number;
}

export const noFates = (role: CrewRoleName): CardFates => ({ role, drawn: 0, played: 0, spent: 0, discarded: 0, taken: 0, held: 0, refusals: 0, shots: 0 });

/** Add one count of what became of a card to another. */
export function addFates(total: CardFates, fates: CardFates): void {
    for (const key of ['drawn', 'played', 'spent', 'discarded', 'taken', 'held', 'refusals', 'shots'] as const) {
        total[key] += fates[key];
    }
}

/** Warping away comes after the encounter, so its card, dealt as a run ends, says nothing. */
export const ignoredCards: readonly CardType[] = ['warpAway'];

type NamedCard = CardFates & { card: CardType };

/** By station, in their usual order, then by name. */
export const compareCards = (a: NamedCard, b: NamedCard) =>
    crewRoleNames.indexOf(a.role) - crewRoleNames.indexOf(b.role) || a.card.localeCompare(b.card);

/** A table of what became of each card, with any columns that only one report has at the end. */
export function formatCardTable<T extends NamedCard>(cards: readonly T[], extraColumns: Readonly<Record<string, (card: T) => string | number>>): string {
    const extras = Object.entries(extraColumns);

    return table(
        ['Card', 'Station', 'Drawn', 'Played', 'Spent', 'Discarded', 'Taken', 'Held at end', 'Refused', 'Shots', ...extras.map(([heading]) => heading)],
        // What science makes in the deflector is only ever fired, so has nothing to say about being drawn and held.
        cards.filter(card => card.drawn > 0).map(card => [
            card.card, card.role, card.drawn, card.played, card.spent, card.discarded, card.taken, card.held, card.refusals, card.shots, ...extras.map(([, getValue]) => getValue(card)),
        ])
    );
}

/** A table of what was fired without ever being in a hand, which is whatever science makes in the deflector. */
export function formatDeflectorTable(cards: readonly NamedCard[]): string {
    const fired = cards.filter(card => card.drawn === 0 && card.shots > 0).sort((a, b) => b.shots - a.shots);
    return fired.length > 0 ? table(['Effect', 'Shots', 'Refused'], fired.map(card => [card.card, card.shots, card.refusals])) : 'Nothing.';
}
