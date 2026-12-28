import { Room, ServerError } from '@colyseus/core';
import { StateView } from '@colyseus/schema';
import { CardType } from 'common-data/features/cards/utils/cardDefinitions';
import { isKnowableCardType } from 'common-data/features/cards/utils/getKnowableCardTypes';
import { crewRoleNames, getRole, type CrewRole, type CrewRoleName } from 'common-data/features/ships/types/CrewRole';
import { isPlayerShipType } from 'common-data/features/ships/utils/playerShips';
import { difficultySpeeds, easierDifficulty, isGameDifficulty, type GameDifficulty } from 'common-data/types/GameDifficulty';
import { joinRefusalCodes } from 'common-data/types/JoinRefusal';
import { soloCrewIdentifier } from 'common-data/utils/constants';
import { customAlphabet, nanoid } from 'nanoid/non-secure';
import { Campaign } from '../campaign/Campaign';
import { playerFactionId } from '../campaign/factions';
import { getPlayerShipSetup } from '../campaign/playerShipSetup';
import { crewCommands, type CrewCommand, type CrewCommandContext } from '../commands/crewCommands';
import { DevTools, type DevCommand, type DevToolsHost } from '../commands/DevTools';
import { anyMessage, shape } from '../commands/messageShape';
import { DEV_TOOLS_ENABLED } from '../devTools';
import { createFileRunLog } from '../runLog/RunLog';
import { RunRecorder } from '../runLog/RunRecorder';
import { keepRunSaved } from '../savedRun/keepRunSaved';
import { restoreShip, savedRunVersion, saveShip, type SavedRun } from '../savedRun/SavedRun';
import { deleteSavedRun, readSavedRun, writeSavedRun } from '../savedRun/savedRunFile';
import { CrewState } from '../state/CrewState';
import { GameState } from '../state/GameState';
import { PlayerShip } from '../state/PlayerShip';
import { seededRandom } from '../utils/seededRandom';
import { getPlayerShips } from '../utils/shipQueries';
import { IdPool } from './IdPool';
import type { ClientData, GameClient } from '../types/GameClient';
import type { RunLogConfig, ServerConfig } from 'common-data/types/ServerConfig';

interface JoinOptions {
    type?: 'ship' | 'crew';
    crewId?: string;
    /** From a client that was connected before: the `reconnectionToken` it then had, which only it and the server know. */
    rejoinToken?: string;
    /** From a ship client: the card types it knows from earlier games. */
    knownCardTypes?: unknown;
    /** From a ship client: whether the last game that was set up on it was to start with the tutorial. */
    startsWithTutorial?: unknown;
    /** From a ship client: what its crew had chosen in the last lobby it was in, so that trying again starts from the same choices. */
    shipType?: unknown;
    difficulty?: unknown;
    /** From a ship client: whether to start a new game, even if this server was started to continue a saved one, as that one has now been played. */
    newGame?: unknown;
}

/** Something a client asks of the room itself, rather than of their ship. Any client can send it, though it may only be carried out for some. */
interface RoomCommand<TMessage> {
    /** Whether the message, which comes from the client and so could hold anything, is what it should be (see `shape`). */
    accepts(message: unknown): message is TMessage;
    run(client: GameClient, message: TMessage): void;
}

/**
 * Makes a command from what it accepts, and the rest of it.
 * They're separate so that TypeScript knows what the message is by the time it gets to `run`. Together, it'd take the message to be anything.
 */
function roomCommand<TMessage>(accepts: RoomCommand<TMessage>['accepts'], command: Omit<RoomCommand<TMessage>, 'accepts'>): RoomCommand<TMessage> {
    return { accepts, ...command };
}

/** Whether something a client sent could be the role it wants, or an empty string to give up the one it has. */
const isRoleChoice = (role: unknown): role is CrewRole | '' => role === '' || crewRoleNames.some(name => getRole(name) === role);

const isBoolean = (value: unknown): value is boolean => typeof value === 'boolean';

const crewIdCharacters = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
const crewIdLength = 3;

/** Whether something a client sent could be the ID of a crew in a multi-crew game. */
const isCrewId = (id: unknown): id is string => typeof id === 'string' && id.length === crewIdLength && [...id].every(character => crewIdCharacters.includes(character));

/** How long the game waits to start once every role is claimed, in milliseconds, so anyone can still change role. */
export const startCountdownDuration = 5000;

/** The most real time that one tick covers, in milliseconds. If the host computer sleeps or stalls, the game waits for it, rather than playing all of that time at once. */
const maxTickDuration = 250;

/**
 * Looks after the clients: who's on which crew in which role, what each of them is sent, and the lobby until the game starts.
 * What they ask for is carried out by the commands (see `crewCommands` and `DevTools`, and `commands` for the lobby and pausing), and the game itself by the campaign.
 *
 * The game carries on without anyone who leaves once it has started, though it's paused if nobody at all is left. They come back by joining afresh, however long they were away:
 * their `rejoinToken` gets a crew member their old station back, unless someone else has taken it over. Anyone without a station can claim an empty one.
 */
export class GameRoom extends Room<{ state: GameState; metadata: ClientData; client: GameClient }> implements DevToolsHost {
    private idGenerator = customAlphabet(crewIdCharacters, crewIdLength);
    private allowMultipleCrews = false;
    /** Milliseconds left until the game starts, or null when not counting down. */
    private startCountdownRemaining: number | null = null;
    /** Null unless dev tools are enabled. */
    private devTools: DevTools | null = null;
    private _campaign: Campaign | null = null;
    /** Where every bit of chance in the game comes from. */
    private random = seededRandom(0);
    /** What that started from. Kept so that a log of the run can say what it was. */
    private seed = 0;
    /** Identifies this run in its log. If it's a saved one that's being continued, that's a new log, and so a new ID. */
    private readonly runId = nanoid(10);
    /** The saved run that's being continued, if this isn't a new one. */
    private savedRun: SavedRun | null = null;
    /** Where to save the run, if it's to be. */
    private savedRunFile: string | null = null;
    private runLogs: RunLogConfig | null = null;
    /** Keeps a log of the run, once it has started, if logs are wanted. */
    private recorder: RunRecorder | null = null;

    /** Runs the game, once it has started; null until then. */
    get campaign(): Campaign | null {
        return this._campaign;
    }

    getCrewId() {
        if (!this.allowMultipleCrews) {
            return soloCrewIdentifier;
        }

        let id: string;

        do {
            id = this.idGenerator();
        } while (this.state.crews.has(id));

        return id;
    };

    onCreate(config: ServerConfig & Pick<JoinOptions, 'newGame'>) {
        this.allowMultipleCrews = config.multiship;

        this.runLogs = config.runLogs ?? null;

        // Nobody would know which of several crews' runs it was, or have them all back for it.
        this.savedRunFile = config.multiship ? null : config.savedRunFile ?? null;
        this.savedRun = config.continueRun && config.newGame !== true ? this.loadSavedRun() : null;

        this.seed = this.savedRun?.randomState ?? Math.floor(Math.random() * 2 ** 32);
        this.random = seededRandom(this.seed);
        this.state = new GameState(new IdPool(), this.clock, config.timeScale, this.random);

        if (this.savedRun) {
            const { difficulty, runDifficulty } = this.savedRun;
            this.state.runDifficulty = runDifficulty;
            this.setDifficulty(difficulty);
            this.state.isContinued = true;
        }

        this.patchRate = 1000 / config.patchRate;

        // Convert tick rate (per second) to milliseconds, and have the room update the state that often.
        // It can be told that less than no time has passed, if the computer's clock is put back.
        this.setTimestep(deltaTime => this.update(Math.min(Math.max(deltaTime, 0), maxTickDuration)), 1000 / config.tickRate);

        this.registerCommandHandlers();

        if (DEV_TOOLS_ENABLED) {
            this.registerDevCommandHandlers(config.devStart || null);
        }
    }

    /** The menu only offers to continue a run that can be, so if this one can't, something's just happened to it. */
    private loadSavedRun(): SavedRun | null {
        try {
            return this.savedRunFile === null ? null : readSavedRun(this.savedRunFile);
        } catch (error) {
            console.error('[saved run] Starting a new run, as the saved one can\'t be continued:', error);
            return null;
        }
    }

    /**
     * Told of anything thrown by the room's ticks, timers, messages or clients coming and going, such as by a fault in a card or an encounter.
     * Only by having this does Colyseus catch those for us, so that the game carries on, rather than leaving them to end the process.
     */
    onUncaughtException(error: Error, methodName: string) {
        // Refusing to let a client in isn't a fault, and it's told why.
        if (!(error.cause instanceof ServerError)) {
            console.error(`Error in ${methodName}:`, error.cause);
        }
    }

    /** What any client can ask of the room itself, by the type of message that sends it. What clients can send is type-checked against these: see `RoomMessages`. */
    readonly commands = {
        ping: roomCommand(shape({ clientSendTime: 'number' }), {
            run: (client, { clientSendTime }) => {
                // Clients ping as soon as they've joined.
                if (client.userData) {
                    client.userData.rejoinToken = undefined;
                }

                // Echo the client's timestamp back, and add the server's timestamp.
                client.send('pong', {
                    clientSendTime,
                    serverTime: this.state.currentTime,
                    timeScale: this.state.timeScale,
                    paused: this.isPaused,
                    devAutoWin: this.state.devAutoWin,
                });
            },
        }),

        role: roomCommand(isRoleChoice, {
            run: (client, role) => {
                console.log(`Role message from ${client.sessionId}: ${role}`);

                const crewId = client.userData?.crewId;
                if (!crewId) {
                    console.error('Client has no crew ID assigned');
                    return;
                }

                // Once the game has started, the only change allowed is someone without a role taking over an empty one.
                const inGame = this.state.gameStatus !== 'setup';
                if (inGame && (client.userData?.type !== 'crew' || role === '' || this.getCrewMember(client))) {
                    console.warn('Cannot change roles once the game has started');
                    return;
                }

                const crew = this.state.crews.get(crewId);

                if (!crew) {
                    console.error(`Crew ${crewId} not found`);
                    return;
                }

                // Update crew's state to account for client's role (change).
                if (role === '') {
                    crew.unassignRole(client.sessionId);
                } else if (!crew.tryAssignRole(client.sessionId, role)) {
                    console.warn(`Role ${role} is already taken on crew ${crew.crewId}`);
                    return;
                }

                if (inGame) {
                    crew.assignToShip(this.state);

                    const member = this.getCrewMember(client);
                    if (member) {
                        this.recorder?.stationFilled(member.ship, member.role);
                    }
                } else {
                    this.updateStartCountdown();
                }
            },
        }),

        /** Chosen on a viewscreen, for every crew, as they share a clock. Once the game has started, it has to be paused first. */
        difficulty: roomCommand(isGameDifficulty, {
            run: (client, difficulty) => {
                if (client.userData?.type !== 'ship' || !(this.state.gameStatus === 'setup' || this.state.gameStatus === 'paused')) {
                    console.warn(`Rejected difficulty ${difficulty} from ${client.sessionId}`);
                    return;
                }

                this.setDifficulty(difficulty);
            },
        }),

        /** Chosen on a viewscreen, for its own crew, before the game starts. A run that's being continued already has its ship. */
        shipType: roomCommand(isPlayerShipType, {
            run: (client, shipType) => {
                const crew = this.state.crews.get(client.userData?.crewId ?? '');
                if (client.userData?.type !== 'ship' || !crew || this.state.gameStatus !== 'setup' || this.savedRun) {
                    console.warn(`Rejected ship type ${shipType} from ${client.sessionId}`);
                    return;
                }

                crew.shipType = shipType;
            },
        }),

        /** Chosen on a viewscreen, for every crew, as they'd play it together, before the game starts. A run that's being continued is past it. */
        tutorial: roomCommand(isBoolean, {
            run: (client, startsWithTutorial) => {
                if (client.userData?.type !== 'ship' || this.state.gameStatus !== 'setup' || this.savedRun) {
                    console.warn(`Rejected tutorial choice ${startsWithTutorial} from ${client.sessionId}`);
                    return;
                }

                this.state.startsWithTutorial = startsWithTutorial;
            },
        }),

        pause: roomCommand(anyMessage, {
            run: () => {
                if (this.state.gameStatus === 'active') {
                    this.pause();
                } else {
                    console.warn('Cannot pause: game is not active');
                }
            },
        }),

        resume: roomCommand(anyMessage, {
            run: () => {
                if (this.state.gameStatus === 'paused') {
                    this.startOrResume();
                } else {
                    console.warn('Cannot resume: game is not paused');
                }
            },
        }),

        /**
         * Chosen on the viewscreen once a single-crew game is over. Closing the room has everyone rejoin by themselves,
         * which makes a new one, in its lobby. With several crews, one of them shouldn't get to move the others on.
         */
        newGame: roomCommand(anyMessage, {
            run: (client) => {
                if (client.userData?.type !== 'ship' || this.allowMultipleCrews || this.state.gameStatus !== 'ended') {
                    console.warn(`Rejected new game from ${client.sessionId}`);
                    return;
                }

                console.log('Closing the finished game, for a new one');
                void this.disconnect();
            },
        }),
    };

    private setDifficulty(difficulty: GameDifficulty) {
        this.state.difficulty = difficulty;
        this.state.timeScale = difficultySpeeds[difficulty];
        // Part of a run that's being continued has been played already, so that has a say in what it counts as.
        if (this.state.gameStatus === 'setup' && !this.savedRun) {
            this.state.runDifficulty = difficulty;
        }
        this.broadcastTimeScale();
    }

    private registerCommandHandlers() {
        for (const [type, command] of Object.entries(this.commands)) {
            this.onMessage(type, (client, message: unknown) => this.receiveRoomCommand(type, command, client, message));
        }

        for (const [type, command] of Object.entries(crewCommands)) {
            this.onMessage(type, (client, message: unknown) => this.receiveCrewCommand(type, command, client, message));
        }
    }

    /** Carries out something that's asked of the room, if its message is as it should be. */
    private receiveRoomCommand(type: string, command: RoomCommand<unknown>, client: GameClient, message: unknown) {
        if (command.accepts(message)) {
            command.run(client, message);
        } else {
            console.warn(`Rejected malformed ${type} ${JSON.stringify(message)} from ${client.sessionId}`);
        }
    }

    /** Carries out a crew command if it can be, or else tells the client that sent it, if it needs to know. */
    private receiveCrewCommand(type: string, command: CrewCommand<unknown>, client: GameClient, message: unknown) {
        let accepted = false;
        try {
            accepted = this.runCrewCommand(type, command, client, message);
        } finally {
            // Something going wrong with it counts too.
            if (!accepted) {
                command.onRefused?.(client, message);
            }
        }
    }

    /** Carries out a crew command, if the game is running, it's from a crew member on a ship who may send it, and its message is as it should be. Returns whether it was accepted. */
    private runCrewCommand(type: string, command: CrewCommand<unknown>, client: GameClient, message: unknown): boolean {
        const { gameStatus } = this.state;
        if (gameStatus !== 'active' && !(command.whilePausedForDevTools && DEV_TOOLS_ENABLED && gameStatus === 'paused')) {
            return false;
        }

        const sender = this.getCrewMember(client);
        if (!sender) {
            console.error(`${type} from ${client.sessionId}, who has no ship`);
            return false;
        }

        const { ship, role } = sender;
        if (command.role && command.role !== role) {
            console.error(`${type} from ${role} of ship ${ship.id}: only ${command.role} can send it`);
            return false;
        }

        const description = `${type} ${JSON.stringify(message ?? {})} from ${role} of ship ${ship.id}`;
        if (!command.accepts(message)) {
            console.warn(`Rejected malformed ${description}`);
            return false;
        }

        const context: CrewCommandContext = { state: this.state, campaign: this.campaign, client, ship, role, system: ship.getCrewSystem(role) };
        const noteResult = this.recorder?.commandSent(ship, role, type, message);
        const accepted = command.run(context, message);
        noteResult?.(accepted);

        if (accepted) {
            console.log(description);
            return true;
        } else {
            console.warn(`Rejected ${description}`);
            return false;
        }
    }

    private registerDevCommandHandlers(devStart: string | null) {
        console.log('Dev commands are enabled');

        this.devTools = new DevTools(this, devStart);

        for (const [type, command] of Object.entries(this.devTools.commands)) {
            this.onMessage(type, (client, message: unknown) => this.runDevCommand(type, command, client, message));
        }
    }

    /** Carries out a dev command, if it's from a client that can send it, and its message is as it should be. */
    private runDevCommand(type: string, command: DevCommand<unknown>, client: GameClient, message: unknown) {
        if (client.userData?.type !== 'ship' && !command.fromAnyClient) {
            console.error(`[dev] ${type} from ${client.sessionId}: only ship clients can send it`);
            return;
        }

        const ship = this.state.crews.get(client.userData?.crewId ?? '')?.ship ?? null;
        const description = `[dev] ${type} ${JSON.stringify(message ?? {})} from ${client.sessionId}`;

        if (!command.accepts(message) || (command.needsShip && !ship)) {
            console.error(`Rejected ${description}`);
        } else if (command.run({ client, ship }, message)) {
            console.log(description);
            this.recorder?.devCommandRun(type);
        } else {
            console.error(`Could not do ${description}`);
        }
    }

    /** The ship and crew member a client plays, or null if it isn't a crew member with a role on a crew that has a ship. */
    private getCrewMember(client: GameClient): { ship: PlayerShip; role: CrewRoleName } | null {
        const crew = this.state.crews.get(client.userData?.crewId ?? '');
        if (!crew?.ship) {
            return null;
        }

        const role = crewRoleNames.find(name => crew[`${name}ClientId`] === client.sessionId);
        return role ? { ship: crew.ship, role } : null;
    }

    onAuth(_client: GameClient, options: JoinOptions) {
        // Require a type for every join.
        if (options.type === 'ship') {
            return true;
        }
        if (options.type === 'crew' && typeof options.crewId === 'string') {
            return true;
        }

        console.log('rejecting join with invalid options', options);
        return false;
    }

    onJoin(client: GameClient, options: JoinOptions) {
        this.endPreviousConnection(options.rejoinToken);

        if (options.type === 'ship') {
            this.onShipJoin(client, options);
        } else if (options.type === 'crew' && options.crewId) {
            this.onCrewJoin(client, options.crewId, options.rejoinToken);
        } else {
            throw new Error('Invalid join options');
        }
    }

    /** The tokens that a client could rejoin with: its own (as it sees it) or, if it may not have that yet, the one it last used. */
    private getRejoinTokens(client: GameClient): string[] {
        const own = `${this.roomId}:${client.reconnectionToken}`;
        const last = client.userData?.rejoinToken;
        return last ? [own, last] : [own];
    }

    /** A client can be back before we notice that it lost its connection, so don't leave the old one holding its place. */
    private endPreviousConnection(rejoinToken?: string) {
        if (!rejoinToken) {
            return;
        }

        const previous = this.clients.find(client => client.userData && this.getRejoinTokens(client).includes(rejoinToken));
        if (previous) {
            this.onLeave(previous);
            previous.userData = undefined;
            previous.leave();
        }
    }

    private onShipJoin(client: GameClient, { crewId: existingCrewId, knownCardTypes, startsWithTutorial, rejoinToken, shipType, difficulty }: JoinOptions) {
        console.log(`${client.sessionId} ship joined`);

        // Allow reclaiming an existing crew, if present and un-owned. A single-crew game only has the one to claim.
        const requestedId = this.allowMultipleCrews ? existingCrewId : soloCrewIdentifier;
        let crew = requestedId ? this.state.crews.get(requestedId) : undefined;
        if (!crew && rejoinToken) {
            // It forgets its crew's ID if it's reloaded, but not its token.
            crew = [...this.state.crews.values()].find(candidate => !candidate.shipClientId && candidate.lastViewscreen.includes(rejoinToken));
        }
        let crewId: string;

        if (crew?.shipClientId) {
            throw new Error(`Crew ${requestedId} already has a viewscreen`);
        }

        if (crew) {
            crewId = crew.crewId;
            crew.shipClientId = client.sessionId;
        } else if (this.state.gameStatus !== 'setup') {
            throw new Error('The game has already started');
        } else {
            // If its crew was removed because everyone dropped out of the lobby, the others will be looking for it under the ID it had.
            crewId = this.allowMultipleCrews && isCrewId(requestedId) ? requestedId : this.getCrewId();
            crew = new CrewState(this.clients, client.sessionId, crewId);

            if (this.savedRun) {
                crew.shipType = this.savedRun.ship.type;
            } else if (isPlayerShipType(shipType)) {
                crew.shipType = shipType;
            }
            // Every crew shares this, so nobody who joins the others gets to change it.
            if (this.state.crews.size === 0 && isGameDifficulty(difficulty)) {
                this.setDifficulty(difficulty);
            }

            this.state.crews.set(crewId, crew);

            // A new crew has no roles claimed yet.
            this.updateStartCountdown();
        }

        // Ignore anything that isn't a card type that can be known, as this comes from the client.
        crew.knownCardTypes = Array.isArray(knownCardTypes)
            ? knownCardTypes.filter((type): type is CardType => typeof type === 'string' && isKnowableCardType(type))
            : [];
        crew.ship?.markCardTypesSeen(crew.knownCardTypes);

        // Whoever sets the game up has it as they last did. Any other crew that joins them can change it, but not just by joining.
        // A run that's being continued never starts with it, whatever they last chose.
        if (this.state.gameStatus === 'setup' && this.state.crews.size === 1 && !this.savedRun) {
            this.state.startsWithTutorial = startsWithTutorial === true;
        }

        // Tag client so leave logic knows what to do.
        client.userData = {
            type: 'ship',
            crewId,
            rejoinToken,
        };

        client.view = new StateView();
        client.view.add(crew);
        this.addFactionToViews([client]);

        // Send the crew ID back to the ship client, for providing a link for crew members to join.
        client.send('joined', { crewId });

        // A viewscreen rejoining a game that's underway needs its ship back.
        if (this.state.gameStatus !== 'setup' && crew.ship) {
            crew.assignToShip(this.state);
        }

        this.devTools?.onShipClientJoined(client);
    }

    private onCrewJoin(client: GameClient, crewId: string, rejoinToken?: string) {
        console.log(`${client.sessionId} player joined for crew ${crewId}`);

        const crew = this.state.crews.get(crewId);

        if (!crew) {
            throw new ServerError(joinRefusalCodes.noSuchCrew, `Invalid crew ID: ${crewId}`);
        }

        if (!crew.tryAdd(client.sessionId)) {
            throw new ServerError(joinRefusalCodes.crewFull, `That crew is full: ${crewId}`);
        }

        client.userData = {
            type: 'crew',
            crewId: crewId,
            rejoinToken,
        };

        client.view = new StateView();
        client.view.add(crew);
        this.addFactionToViews([client]);

        // Someone who dropped out of the game gets their station back, unless it's been taken over.
        const lastRole = rejoinToken && crewRoleNames.find(name => crew.lastHolders.get(name)?.includes(rejoinToken));
        if (lastRole && crew.tryAssignRole(client.sessionId, getRole(lastRole))) {
            crew.assignToShip(this.state);
            if (crew.ship) {
                this.recorder?.stationFilled(crew.ship, lastRole);
            }
        }

        // Send the crew ID back to the crew client, for reference.
        client.send('joined', { crewId, devTools: DEV_TOOLS_ENABLED });
    }

    /**
     * Add the player faction's state to the given clients' views, if factions have been initialized already
     * (e.g. a client that joins/rejoins after `populateScenario` has run, such as a reconnect mid-game).
     * Clients that join beforehand get it via the catch-up loop in `populateScenario` once factions exist.
     */
    private addFactionToViews(clients: Iterable<GameClient>) {
        const { playerFaction } = this.state;
        if (!playerFaction) {
            return;
        }

        const faction = this.state.factions.get(playerFaction);
        if (!faction) {
            return;
        }

        for (const client of clients) {
            client.view?.add(faction);
        }
    }

    onLeave(client: GameClient) {
        // An empty bridge would soon lose the ship, and with it the game they're all trying to get back to.
        if (this.clients.length === 0 && this.state.gameStatus === 'active') {
            this.pause();
        }

        const crewId = client.userData?.crewId;
        const type = client.userData?.type;

        if (!crewId || !type) {
            console.log(client.sessionId, 'left without proper setup');
            return;
        }

        const crew = this.state.crews.get(crewId);

        if (type === 'ship') {
            this.onShipLeave(client, crew);
        } else {
            this.onCrewLeave(client, crew);
        }
    }

    onShipLeave(client: GameClient, crew: CrewState | undefined) {
        console.log(client.sessionId, 'ship left!');

        // Mark the crew as unowned, so that its client can reclaim it if they rejoin.
        if (crew) {
            crew.shipClientId = '';
            crew.lastViewscreen = this.getRejoinTokens(client);
            this.removeCrewIfUnused(crew);
        }
    }

    onCrewLeave(client: GameClient, crew: CrewState | undefined) {
        console.log(client.sessionId, 'crew member left');

        // Remove crew member from their crew.
        if (crew) {
            const member = this.getCrewMember(client);
            if (member) {
                crew.lastHolders.set(member.role, this.getRejoinTokens(client));

                // Salvage is only hidden while its chooser holds a button, which they no longer are.
                member.ship.hideSalvage(member.role, false);
                this.recorder?.stationEmptied(member.ship, member.role);
            }

            crew.remove(client.sessionId);

            this.removeCrewIfUnused(crew);

            // A role may have been freed up.
            this.updateStartCountdown();
        }
    }

    /** Removes a crew with no members and no viewscreen, so it doesn't hold up the start. Once the game has started, they can come back to it. */
    private removeCrewIfUnused(crew: CrewState) {
        if (crew.isUnused() && this.state.gameStatus === 'setup') {
            this.state.crews.delete(crew.crewId);
            this.updateStartCountdown();
        }
    }

    onDispose() {
        console.log('room disposing...');
        this.recorder?.close();
    }

    /**
     * Once every role on every crew has been claimed, count down to starting the game.
     * If any role is released (or a new crew appears) before it ends, the countdown is cancelled.
     */
    updateStartCountdown() {
        if (this.state.gameStatus !== 'setup') {
            return;
        }

        if (!this.allRolesClaimed()) {
            this.cancelStartCountdown();
        } else if (this.devTools?.startIfAsked()) {
            // The dev tools have started the game in the encounter they were told to, without a countdown.
        } else if (this.startCountdownRemaining === null) {
            console.log('All roles are claimed, starting countdown');
            this.startCountdownRemaining = startCountdownDuration;
            this.state.startCountdown = Math.ceil(startCountdownDuration / 1000);
        }
    }

    /** Starts the game straight away, skipping the lobby and its countdown, if it hasn't started already. */
    startNow() {
        if (this.state.gameStatus !== 'setup') {
            return;
        }

        this.cancelStartCountdown();
        this.startGame();
    }

    private startGame() {
        this.populateScenario();
        this.startOrResume();

        if (this.savedRun) {
            // Not until the crew is aboard, as this can put them straight into an encounter.
            this.campaign!.continueFrom(this.savedRun.progress);
        }
    }

    cancelStartCountdown() {
        if (this.startCountdownRemaining !== null) {
            console.log('Start countdown cancelled');
        }

        this.startCountdownRemaining = null;
        this.state.startCountdown = 0;
    }

    /** The countdown runs in real time, rather than scaled game time. */
    tickStartCountdown(deltaTime: number) {
        if (this.startCountdownRemaining === null) {
            return;
        }

        this.startCountdownRemaining -= deltaTime;

        if (this.startCountdownRemaining > 0) {
            this.state.startCountdown = Math.ceil(this.startCountdownRemaining / 1000);
            return;
        }

        this.cancelStartCountdown();

        // Fade the lobby out before starting. If a role is released meanwhile, the lobby just fades back in.
        this.state.changeScene('start', () => {
            if (this.state.gameStatus === 'setup' && this.allRolesClaimed()) {
                // Another countdown began if a role was released and claimed again during the fade.
                this.cancelStartCountdown();
                this.startGame();
            }
        });
    }

    private allRolesClaimed() {
        const crews = [...this.state.crews.values()];
        return crews.length > 0 && crews.every(crew => crew.allRolesClaimed());
    }

    /** Gives each crew their ship, and starts the campaign, unless there's one to be continued. */
    populateScenario() {
        console.log('Initializing campaign');
        this.state.initFactions([{ id: playerFactionId }], playerFactionId);

        // Factions didn't exist yet when already-connected clients' views were set up
        // (see addFactionToViews), so add the now-created player faction to them here.
        // Clients that join from this point on get it directly from addFactionToViews.
        this.addFactionToViews(this.clients);

        // Create a player ship for each crew.
        for (const crew of this.state.crews.values()) {
            const ship = this.savedRun
                ? restoreShip(this.state, this.savedRun.ship, crew.knownCardTypes)
                : new PlayerShip(this.state, getPlayerShipSetup(crew.shipType), crew.knownCardTypes);
            this.state.add(ship);
            crew.setShip(ship);
        }

        this._campaign = new Campaign(this.state);

        if (this.savedRun) {
            const { salvageDue } = this.savedRun.ship;
            for (const ship of getPlayerShips(this.state)) {
                if (salvageDue) {
                    this._campaign.economy.oweSalvage(ship, salvageDue);
                }
            }

            // Making the ship drew on this.
            this.random.state = this.seed;
        }

        this.startRecording(this._campaign);
        this.startSaving(this._campaign);

        if (!this.savedRun) {
            this._campaign.start();
        }
    }

    /** Keeps the run saved as it goes, if it's to be. It replaces any other run that was saved, but not until this one has something to save. */
    private startSaving(campaign: Campaign) {
        const file = this.savedRunFile;
        const crew = this.state.crews.get(soloCrewIdentifier);
        if (file === null || !crew?.ship) {
            return;
        }

        const { ship, shipType } = crew;
        keepRunSaved(campaign, {
            save: (progress) => {
                const { difficulty, runDifficulty } = this.state;
                writeSavedRun(file, {
                    version: savedRunVersion,
                    runId: this.runId,
                    randomState: this.random.state,
                    difficulty,
                    runDifficulty,
                    progress,
                    ship: saveShip(ship, shipType, campaign.economy.getSalvageDue(ship)),
                });
            },
            clear: () => deleteSavedRun(file),
        });
    }

    /** Starts the run's log, if logs are wanted. Before the campaign begins, so that it has everything. */
    private startRecording(campaign: Campaign) {
        if (!this.runLogs) {
            return;
        }

        const { runId, savedRun, runLogs } = this;
        this.recorder = new RunRecorder(createFileRunLog(runLogs.directory, runId), campaign, {
            runId,
            source: runLogs.source,
            seed: this.seed,
            ...(savedRun && { continuedFrom: savedRun.runId }),
        });
    }

    startOrResume() {
        const resuming = this.state.gameStatus === 'paused';
        console.log(resuming ? 'Game resumed' : 'Game started');
        if (resuming) {
            this.recorder?.resumed();
        }

        for (const crew of this.state.crews.values()) {
            crew.assignToShip(this.state);
        }

        // Only what's played at counts, so trying out an easier one while paused doesn't.
        this.state.runDifficulty = easierDifficulty(this.state.runDifficulty, this.state.difficulty);
        this.state.gameStatus = 'active';
        // Everyone can drop at once, such as when the network does, and the game must still be there when they're back.
        this.autoDispose = false;
        this.broadcastTimeScale();
    }

    pause() {
        console.log('Game paused');
        this.recorder?.paused();
        // Everyone keeps hold of their ship, as they go on showing the game, though nothing can be done in it.
        this.state.gameStatus = 'paused';
        this.broadcastTimeScale();
    }

    private get isPaused() {
        return this.state.gameStatus === 'paused';
    }

    /** Tells clients to re-sync their clocks at once, rather than at their next ping, after a pause, resume or change of time scale. */
    broadcastTimeScale() {
        this.broadcast('timeScale', { timeScale: this.state.timeScale });
    }

    update(deltaTime: number) {
        this.tickStartCountdown(deltaTime);

        if (!this.isPaused) {
            this.state.tick(deltaTime);
        }

        // Once the game's over, there's nothing to keep the room for.
        if (this.state.gameStatus === 'ended') {
            this.autoDispose = true;
        }
    }
}
