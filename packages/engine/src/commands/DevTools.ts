import { cardRangeEncounterId, type CardRangeCommand } from 'common-data/features/cards/types/CardRangeInfo';
import { cardTypes } from 'common-data/features/cards/utils/cardTypes';
import { crewRoleNames } from 'common-data/features/ships/types/CrewRole';
import { shipSystems } from 'common-data/features/ships/types/ShipSystem';
import { isLeveledSystemEffectType, systemEffectDefinitions, type SystemEffectType } from 'common-data/features/ships/utils/systemEffectDefinitions';
import { minTimeScale, maxTimeScale } from 'common-data/utils/constants';
import { createFileStore, getDefaultProgressFile } from '../encounters/cardRange/cardRangeProgress';
import { CardRangeSession } from '../encounters/cardRange/CardRangeSession';
import { getDevEncounterList, getEncounterIds, hasEncounter } from '../encounters/EncounterRegistry';
import { CardState } from '../state/CardState';
import { anyMessage, optional, shape } from './messageShape';
import type { Campaign } from '../campaign/Campaign';
import type { GameState } from '../state/GameState';
import type { PlayerShip } from '../state/PlayerShip';
import type { GameClient } from '../types/GameClient';

/** What the dev tools need of the room. */
export interface DevToolsHost {
    readonly state: GameState;
    /** Null until the game has started. */
    readonly campaign: Campaign | null;
    /** Everyone connected to the room. */
    readonly clients: Iterable<GameClient>;
    /** Starts the game straight away, skipping the lobby and its countdown, if it hasn't started already. */
    startNow(): void;
    /** Tells clients to re-sync their clocks, after the time scale changes. */
    broadcastTimeScale(): void;
}

/** Who sent a dev command. */
export interface DevCommandContext {
    readonly client: GameClient;
    /** The sender's crew's ship, or null before the game has started. */
    readonly ship: PlayerShip | null;
}

/** Something the dev tools ask for. Only ship (viewscreen) clients can send them, unless they say otherwise. */
export interface DevCommand<TMessage> {
    /** Whether crew clients can send it too, as well as ship clients. */
    readonly fromAnyClient?: boolean;
    /** Whether it acts on the sender's ship, and so is turned down until there is one. */
    readonly needsShip?: boolean;
    /** Whether the message, which comes from the client and so could hold anything, is what it should be (see `shape`). */
    accepts(message: unknown): message is TMessage;
    /** Carries it out, returning whether it could. */
    run(context: DevCommandContext, message: TMessage): boolean;
}

const systemEffectTypes = Object.keys(systemEffectDefinitions) as SystemEffectType[];
const cardRangeActions = ['go', 'step', 'replay', 'reset', 'mark', 'filter', 'setup'] as const satisfies readonly CardRangeCommand['action'][];

/**
 * Makes a command from what it accepts, and the rest of it.
 * They're separate so that TypeScript knows what the message is by the time it gets to `run`. Together, it'd take the message to be anything.
 */
function devCommand<TMessage>(accepts: DevCommand<TMessage>['accepts'], command: Omit<DevCommand<TMessage>, 'accepts'>): DevCommand<TMessage> {
    return { accepts, ...command };
}

/** Dev tools: the commands that let a ship client change the game at will, and anything else that only exists for them. */
export class DevTools {
    /** Going through every card on the card range. */
    private readonly cardRange: CardRangeSession;

    /**
     * @param devStart The encounter to start in once every role is claimed, without the countdown (see `ServerConfig.devStart`), if any.
     */
    constructor(private readonly host: DevToolsHost, private devStart: string | null = null) {
        const progressFile = getDefaultProgressFile();
        this.cardRange = new CardRangeSession(host, createFileStore(progressFile));
        console.log(`[dev] Card range progress is kept in ${progressFile}`);
    }

    /** Every dev command, by the type of message that sends it. What clients can send is type-checked against these: see `DevMessages`. */
    readonly commands = {
        adjustHealth: devCommand(shape({ system: shipSystems, relative: 'boolean', amount: 'number' }), {
            needsShip: true,
            run: ({ ship }, { system, relative, amount }) => {
                const systemState = ship!.getSystem(system);
                systemState.adjustHealth(relative ? amount : amount - systemState.health);
                return true;
            },
        }),

        addEffect: devCommand(shape({ system: shipSystems, effect: systemEffectTypes }), {
            needsShip: true,
            run: ({ ship }, { system, effect }) => {
                const systemState = ship!.getSystem(system);
                if (isLeveledSystemEffectType(effect)) {
                    systemState.adjustEffectLevel(effect, 1);
                } else {
                    systemState.addEffect(effect);
                }
                return true;
            },
        }),

        addCard: devCommand(shape({ system: crewRoleNames, cardId: cardTypes }), {
            needsShip: true,
            run: ({ ship }, { system, cardId }) => {
                ship!.getCrewSystem(system).addCardToHand(new CardState(ship!.getCardId(), cardId));
                return true;
            },
        }),

        adjustTimeScale: devCommand(shape({ timeScale: 'number' }), {
            fromAnyClient: true,
            run: (_context, { timeScale }) => {
                this.host.state.timeScale = Math.max(minTimeScale, Math.min(maxTimeScale, timeScale));
                this.host.broadcastTimeScale();
                return true;
            },
        }),

        devAutoWin: devCommand(shape({ enabled: 'boolean' }), {
            fromAnyClient: true,
            run: (_context, { enabled }) => {
                this.host.state.devAutoWin = enabled;
                return true;
            },
        }),

        /** Starts the given encounter standalone, starting the game first if it's still in the lobby. */
        devLoadEncounter: devCommand(shape({ encounterId: getEncounterIds(), elite: optional('boolean') }), {
            run: (_context, { encounterId, elite }) => {
                this.host.startNow();
                return this.host.state.gameStatus !== 'ended' && this.loadEncounter(encounterId, elite === true);
            },
        }),

        /** Steps through the card range, sets it up, or records how a card went. The session checks the rest of the message. */
        devCardRange: devCommand((message): message is CardRangeCommand => shape({ action: cardRangeActions })(message), {
            run: (_context, command) => {
                const handled = this.host.state.gameStatus !== 'ended' && this.cardRange.handle(command);
                this.sendCardRangeInfo();
                return handled;
            },
        }),

        devCardRangeInfo: devCommand(anyMessage, {
            run: ({ client }) => {
                this.sendCardRangeInfo([client]);
                return true;
            },
        }),
    };

    /** Loads an encounter: the card range is loaded by its session, for the card last tried there. */
    private loadEncounter(encounterId: string, elite = false): boolean {
        const loaded = encounterId === cardRangeEncounterId
            ? this.cardRange.start()
            : this.host.campaign?.devLoadEncounter(encounterId, elite) === true;

        // Whether the card range is running has changed, which its info shows.
        this.sendCardRangeInfo();
        return loaded;
    }

    /** Sends the card range's info to ship clients (all of them, unless told which), which are the only ones that show it. */
    private sendCardRangeInfo(clients: Iterable<GameClient> = this.host.clients) {
        const info = this.cardRange.getInfo();
        for (const client of clients) {
            if (client.userData?.type === 'ship') {
                client.send('cardRange', info);
            }
        }
    }

    /**
     * Called once every role is claimed. If told to start in an encounter (see `devStart`), starts the game straight away, without the countdown,
     * and loads it in place of the first sector's intro. Returns whether it did.
     * `devStart` is an encounter id, optionally followed by a colon and either a card type for the card range (which otherwise picks up at the card last tried) or `elite`.
     */
    startIfAsked(): boolean {
        const devStart = this.devStart;
        if (devStart === null) {
            return false;
        }

        this.devStart = null;
        this.host.startNow();

        const separator = devStart.indexOf(':');
        const encounterId = separator === -1 ? devStart : devStart.substring(0, separator);
        const argument = separator === -1 ? undefined : devStart.substring(separator + 1);

        const loaded = !hasEncounter(encounterId)
            ? false
            : encounterId === cardRangeEncounterId && argument
                ? this.cardRange.start(argument)
                : this.loadEncounter(encounterId, argument === 'elite');

        if (loaded) {
            console.log(`[dev] Started in ${devStart}`);
        } else {
            console.error(`[dev] Could not start in ${devStart}`);
        }

        this.sendCardRangeInfo();
        return true;
    }

    /** Tells a ship client that has just joined what it needs to know for the dev tools. */
    onShipClientJoined(client: GameClient) {
        client.send('devEncounterList', getDevEncounterList());
    }
}
