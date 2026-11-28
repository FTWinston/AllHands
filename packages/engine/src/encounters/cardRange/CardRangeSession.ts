import { cardRangeEncounterId, defaultCardRangeSetup, isCardRangeStatus, parseCardRangeSetup, type CardRangeCommand, type CardRangeInfo, type CardRangeSetup } from 'common-data/features/cards/types/CardRangeInfo';
import { shipSystems, type ShipSystem } from 'common-data/features/ships/types/ShipSystem';
import { getCardRangeCardTypes, getCardRangeDefinition, getCardRangeExtras, getEffectiveSetup } from './cardRangeCards';
import { CardRangeEncounter } from './CardRangeEncounter';
import type { CardRangeEntry, CardRangeProgress, CardRangeStore } from './cardRangeProgress';
import type { CardType } from 'common-data/features/cards/utils/cardDefinitions';
import type { Campaign } from 'src/campaign/Campaign';

/**
 * Dev tools: goes through every card in turn (or every card of one system) on the card range (see `CardRangeEncounter`), loading it afresh for each.
 * It keeps how each one went, the card last tried, which system's cards are being tried and how the range is set up in its store,
 * so that testing can pick up where it left off in a later game.
 */
export class CardRangeSession {
    private readonly cardTypes = getCardRangeCardTypes();
    private readonly progress: CardRangeProgress;
    private index: number;

    /** @param game Where the campaign is, once the game has started: the room, or anything else that holds one. */
    constructor(private readonly game: { readonly campaign: Campaign | null }, private readonly store: CardRangeStore) {
        this.progress = store.load();
        this.index = Math.max(0, this.cardTypes.indexOf(this.progress.current as CardType));
    }

    get currentCard(): CardType {
        return this.cardTypes[this.index];
    }

    /** Only this system's cards are being tried, or every system's if null. */
    get system(): ShipSystem | null {
        return this.progress.system ?? null;
    }

    get setup(): CardRangeSetup {
        return this.progress.setup ?? defaultCardRangeSetup;
    }

    /** The card range encounter, if it's the one running. */
    private get encounter(): CardRangeEncounter | null {
        const encounter = this.game.campaign?.activeEncounter;
        return encounter instanceof CardRangeEncounter ? encounter : null;
    }

    /** Loads the card range for the given card, or if none is given, the one last tried. Returns whether it could. */
    start(cardType?: string): boolean {
        if (cardType !== undefined) {
            const index = this.cardTypes.indexOf(cardType as CardType);
            if (index === -1) {
                console.error(`[card range] Unknown card: ${cardType}`);
                return false;
            }
            this.index = index;
        }

        return this.setUp();
    }

    /** Does what the dev tools asked, returning whether it could. */
    handle(command: CardRangeCommand): boolean {
        switch (command.action) {
            case 'go':
                return typeof command.cardType === 'string' && this.start(command.cardType);
            case 'step': {
                const index = this.findStep(command.delta === -1 ? -1 : 1, command.untestedOnly === true);
                if (index === null) {
                    return false;
                }
                this.index = index;
                return this.setUp();
            }
            case 'replay': {
                const encounter = this.encounter;
                // After loading another encounter, the card range has to be set up again before there's anything to replay.
                if (!encounter || encounter.currentCard !== this.currentCard) {
                    return this.setUp();
                }
                encounter.replay();
                return true;
            }
            case 'reset':
                return this.setUp();
            case 'mark':
                if (command.status !== null && !isCardRangeStatus(command.status)) {
                    return false;
                }
                this.updateEntry({
                    status: command.status ?? undefined,
                    ...(typeof command.note === 'string' && { note: command.note.trim() || undefined }),
                });
                return true;
            case 'filter':
                return this.filter(command.system);
            case 'setup':
                this.progress.setup = parseCardRangeSetup(command.setup, this.setup);
                return this.setUp();
            default:
                return false;
        }
    }

    getInfo(): CardRangeInfo {
        return {
            cards: this.cardTypes.map((type) => {
                const { status, note } = this.progress.cards[type] ?? {};
                return {
                    type,
                    system: getCardRangeDefinition(type).system,
                    ...(status && { status }),
                    ...(note && { note }),
                };
            }),
            currentIndex: this.index,
            system: this.system,
            setup: this.setup,
            extras: getCardRangeExtras(this.currentCard),
            active: this.encounter !== null,
            progressFile: this.store.location,
        };
    }

    private isTried(cardType: CardType): boolean {
        return this.system === null || getCardRangeDefinition(cardType).system === this.system;
    }

    /** Only tries the given system's cards from now on, or every system's. If the current card isn't one of them, moves on to the first that hasn't been tried. */
    private filter(system: ShipSystem | null): boolean {
        if (system !== null && !shipSystems.includes(system)) {
            return false;
        }

        if (system === null) {
            delete this.progress.system;
        } else {
            this.progress.system = system;
        }

        if (this.isTried(this.currentCard)) {
            this.save();
            return true;
        }

        const tried = this.cardTypes.filter(cardType => this.isTried(cardType));
        const next = tried.find(cardType => !this.progress.cards[cardType]?.status) ?? tried[0];
        this.index = this.cardTypes.indexOf(next);
        return this.setUp();
    }

    /** The index of the next (or previous) card being tried, or of the next one without a status, wrapping around. Null if there's none. */
    private findStep(delta: 1 | -1, untestedOnly: boolean): number | null {
        const count = this.cardTypes.length;

        for (let step = 1; step <= count; step++) {
            const index = (this.index + delta * step + count * step) % count;
            const cardType = this.cardTypes[index];
            if (this.isTried(cardType) && (!untestedOnly || !this.progress.cards[cardType]?.status)) {
                return index;
            }
        }

        return null;
    }

    /** Loads the card range afresh, for the current card. */
    private setUp(): boolean {
        const cardType = this.currentCard;
        this.progress.current = cardType;
        this.save();

        if (!this.game.campaign?.devLoadEncounter(cardRangeEncounterId)) {
            console.error(`[card range] Could not load the card range for ${cardType}`);
            return false;
        }

        const extras = getCardRangeExtras(cardType);
        this.encounter?.setUp(cardType, getEffectiveSetup(this.setup, extras), extras);
        return true;
    }

    /** Changes the current card's entry: a field given as undefined is cleared, and one left out is kept. */
    private updateEntry(changes: Partial<CardRangeEntry>): void {
        const merged: CardRangeEntry = { ...this.progress.cards[this.currentCard], ...changes };
        const entry = Object.fromEntries(Object.entries(merged).filter(([, value]) => value !== undefined)) as CardRangeEntry;

        if (Object.keys(entry).length > 0) {
            this.progress.cards[this.currentCard] = entry;
        } else {
            delete this.progress.cards[this.currentCard];
        }

        this.save();
    }

    /** Saves the progress, with the cards in the order they're tried, so that the file reads in that order too. */
    private save(): void {
        const cards: Record<string, CardRangeEntry> = {};
        for (const cardType of this.cardTypes) {
            const entry = this.progress.cards[cardType];
            if (entry) {
                cards[cardType] = entry;
            }
        }

        // Keep anything for cards that no longer exist, rather than lose it, after those that do.
        for (const [cardType, entry] of Object.entries(this.progress.cards)) {
            if (!(cardType in cards)) {
                cards[cardType] = entry;
            }
        }

        this.store.save({
            current: this.progress.current,
            ...(this.progress.system && { system: this.progress.system }),
            ...(this.progress.setup && { setup: this.progress.setup }),
            cards,
        });
    }
}
