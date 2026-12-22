import type { CardType } from 'common-data/features/cards/utils/cardDefinitions';
import type { EncounterId } from 'common-data/features/sectors/types/SectorNodeInfo';
import type { CrewRoleName } from 'common-data/features/ships/types/CrewRole';

/** How the bots answer what's asked over comms: the first or a random option, or not at all, leaving the encounter's default to happen. */
export type AnswerPolicy = 'first' | 'random' | 'default';

export interface RunConfig {
    encounterId: EncounterId;
    elite: boolean;
    seed: number;
    /** From 0 to 1: how quickly the bots react, and how well they judge what's worth doing. */
    skill: number;
    decks: Record<CrewRoleName, CardType[]>;
    answers: AnswerPolicy;
    /** Game time after which a run that's still undecided is given up on. */
    maxSeconds: number;
    /** Whether the bots play cards that they can see no good in, when there's nothing better to do. That's no way to win, but shows what goes wrong with them. */
    tryEverything: boolean;
    /** Whether to record what every bot does, and when. */
    trace: boolean;
}

/**
 * Why a card in hand couldn't be played, as of one of its holder's decisions.
 * - damaged, unplayable: the game forbids it.
 * - noTarget: there was nothing to play it on.
 * - pointless: there was something to play it on, but the bot could see no good in it (e.g. a power card with nobody asking for power). A person might have.
 * - unaffordable: the system hadn't the power.
 * - refused: the game turned down everything the bot could try, so whatever it needs wasn't there.
 */
export type BlockedReason = 'damaged' | 'unplayable' | 'noTarget' | 'pointless' | 'unaffordable' | 'refused';

export interface CardTally {
    role: CrewRoleName;
    /** Times a copy came into the hand. */
    drawn: number;
    /** Times it was played: loaded, for a weapon. */
    played: number;
    /** Times it was spent on charging a weapon or on repair capacity, instead of being played. */
    spent: number;
    /** Times the bot threw it away from a full hand. */
    discarded: number;
    /** Times the game took it from the hand: damage, an effect, or the encounter. */
    taken: number;
    /** Copies still held when the run ended. */
    held: number;
    /** Copies that left the hand, or were held to the end, without the game ever being ready to accept them, as far as the bot could tell. */
    neverPlayable: number;
    /** Plays the game turned down. */
    refusals: number;
    /** Shots fired, for a weapon. */
    shots: number;
    /** Game seconds held in hand while the bot had something worth playing it for. */
    playableSeconds: number;
    /** Game seconds held in hand for each reason it wasn't. */
    blockedSeconds: Partial<Record<BlockedReason, number>>;
}

/** How a run ended. `lost` is the ship destroyed; `timeout` still undecided at `maxSeconds`. */
export type RunOutcome = 'success' | 'failure' | 'lost' | 'timeout' | 'crash';

export interface RunResult {
    encounterId: EncounterId;
    elite: boolean;
    seed: number;
    outcome: RunOutcome;
    seconds: number;
    /** Hull health and shields lost by the player ship. */
    hullTaken: number;
    shieldTaken: number;
    /** Cards damaged across the player ship's four crew systems. */
    systemDamageTaken: number;
    /** Hull health and shields lost by ships hostile to the player. */
    damageDealt: number;
    cards: Partial<Record<CardType, CardTally>>;
    /** What was asked over comms, and what was answered (null if left alone). */
    prompts: { question: string; answer: string | null }[];
    /** Signs of bugs: console errors from the engine, exceptions, and states where nothing was happening. Each with how often it happened. */
    problems: Record<string, number>;
    /** What each bot did, and when, if asked for. */
    trace: string[];
}
