import type { CardType } from 'common-data/features/cards/utils/cardDefinitions';
import type { EncounterId } from 'common-data/features/sectors/types/SectorNodeInfo';
import type { CrewRoleName } from 'common-data/features/ships/types/CrewRole';
import type { CardFates } from 'src/reports/cardFates';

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
 * - refused: when the bot tried it out in its mock-up (see `MockUp`), the game turned it down on everything, so whatever it needs wasn't there.
 */
export type BlockedReason = 'damaged' | 'unplayable' | 'noTarget' | 'pointless' | 'unaffordable' | 'refused';

/** What became of each copy of a card, and what its holder made of it meanwhile. */
export interface CardTally extends CardFates {
    /** Copies that left the hand, or were held to the end, without the game ever being ready to accept them, as far as the bot could tell. */
    neverPlayable: number;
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
    /** From 0 to 1: how well it went, in encounters that grade a success, as the reward depends on it. 1 for any other success, and 0 without one. */
    score: number;
    seconds: number;
    /** Hull health and shields lost by the player ship. */
    hullTaken: number;
    shieldTaken: number;
    /** Cards damaged across the player ship's four crew systems. */
    systemDamageTaken: number;
    /** Hull health and shields lost by ships hostile to the player, whoever did it. */
    damageDealt: number;
    cards: Partial<Record<CardType, CardTally>>;
    /** What was asked over comms, and what was answered (null if left alone). */
    prompts: { question: string; answer: string | null }[];
    /** Signs of bugs: console errors from the engine, exceptions, and states where nothing was happening. Each with how often it happened. */
    problems: Record<string, number>;
    /** What each bot did, and when, if asked for. */
    trace: string[];
}
