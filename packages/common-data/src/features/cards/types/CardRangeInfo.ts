import type { CardType, WeaponSlotTargetedCardType } from '../utils/cardDefinitions';
import type { ShipSystem } from 'src/features/ships/types/ShipSystem';

/** The dev tools' card range: an encounter for trying out every card in turn, against targets that do as much as each card needs. */
export const cardRangeEncounterId = 'cardRange';

/** What the targets on the range do: sit still, come at the player ship, run from it, or go for the friendly ship there. */
export const cardRangeEnemyMoves = ['still', 'attackYou', 'flee', 'attackAlly'] as const;

export type CardRangeEnemyMove = (typeof cardRangeEnemyMoves)[number];

/** What's set up around the player ship, as chosen in the dev tools. It stays as chosen from card to card. */
export interface CardRangeSetup {
    enemyMove: CardRangeEnemyMove;
    /** Whether the targets shoot, at whatever they're going for (or, sitting still, at whatever's nearest). */
    enemiesFire: boolean;
    /** Whether there's a friendly ship on the range. There always is when the targets are going for it. */
    ally: boolean;
    /** Whether the crew systems start damaged. */
    damageSystems: boolean;
}

export const defaultCardRangeSetup: CardRangeSetup = {
    enemyMove: 'still',
    enemiesFire: false,
    ally: false,
    damageSystems: false,
};

/** A setup from somewhere that can't be trusted to have one, such as a message or a file: whatever isn't understood is the default. */
export function parseCardRangeSetup(value: unknown, fallback: CardRangeSetup = defaultCardRangeSetup): CardRangeSetup {
    const raw = (value ?? {}) as Partial<Record<keyof CardRangeSetup, unknown>>;
    return {
        enemyMove: cardRangeEnemyMoves.includes(raw.enemyMove as CardRangeEnemyMove) ? raw.enemyMove as CardRangeEnemyMove : fallback.enemyMove,
        enemiesFire: typeof raw.enemiesFire === 'boolean' ? raw.enemiesFire : fallback.enemiesFire,
        ally: typeof raw.ally === 'boolean' ? raw.ally : fallback.ally,
        damageSystems: typeof raw.damageSystems === 'boolean' ? raw.damageSystems : fallback.damageSystems,
    };
}

/** What's set up for the card being tried on top of the chosen setup, because that card needs it. */
export interface CardRangeExtras {
    /** A weapon in tactical's first slot, for a card that's played on one. */
    loadWeapon: boolean;
    /** A friendly ship, for a card that's played on one. */
    ally: boolean;
    /** Damaged crew systems, for a card that repairs them. */
    damageSystems: boolean;
    /** Targets that shoot, for a card that does something about being shot at. */
    enemiesFire: boolean;
    /** Weapons put in tactical's free slots, fully charged, for a card that needs something to fire. */
    readyWeapons: WeaponSlotTargetedCardType[];
    /** Targets that are hard to hit even while they sit still, for a card that makes shots more accurate. Those that are moving evade as they fly. */
    targetsEvade: boolean;
    /** The targets' systems identified from the start, for a card that needs a shot aimed at one. */
    systemsIdentified: boolean;
    /** How much more power the card needs than its system starts a game with, which it's given here. */
    extraPower: number;
    /** Cards dealt alongside it, that build up what it needs, such as Momentum. */
    helpers: CardType[];
}

/** How trying a card out went. */
export type CardRangeStatus = 'pass' | 'fail' | 'skip';

export function isCardRangeStatus(value: unknown): value is CardRangeStatus {
    return value === 'pass' || value === 'fail' || value === 'skip';
}

export interface CardRangeCardInfo {
    type: CardType;
    system: ShipSystem;
    status?: CardRangeStatus;
    note?: string;
}

/** What the dev tools show of the card range: every card, in the order they're tried, and how each went. */
export interface CardRangeInfo {
    /** Every card, whichever system's are being tried. */
    cards: CardRangeCardInfo[];
    /** The index in `cards` of the card being tried. */
    currentIndex: number;
    /** Only this system's cards are being tried, or every system's if null. */
    system: ShipSystem | null;
    setup: CardRangeSetup;
    /** What's added for the card being tried. */
    extras: CardRangeExtras;
    /** Whether the card range encounter is the one running. */
    active: boolean;
    /** Where how each card went is kept, between games. */
    progressFile: string;
}

/** What the dev tools can ask of the card range (sent as `devCardRange`). Each sets the range up afresh, but for `replay` and `mark`. */
export type CardRangeCommand
    /** Try out this card, loading the card range encounter if it isn't running. */
    = | { action: 'go'; cardType: CardType }
        /** Try out the next or previous card of those being tried, or the next or previous one without a status. */
        | { action: 'step'; delta: 1 | -1; untestedOnly?: boolean }
        /** Deal the card being tried again (and anything dealt with it, that's been played), without setting anything else up afresh. */
        | { action: 'replay' }
        /** Set the card being tried up afresh. */
        | { action: 'reset' }
        /** Record how the card being tried went. A null status clears it. A note left out is kept; an empty one is cleared. */
        | { action: 'mark'; status: CardRangeStatus | null; note?: string }
        /** Only try this system's cards, or every system's. If the card being tried isn't one of them, move on to the first of them that hasn't been tried. */
        | { action: 'filter'; system: ShipSystem | null }
        /** Change what's set up around the player ship, from now on. */
        | { action: 'setup'; setup: Partial<CardRangeSetup> };
