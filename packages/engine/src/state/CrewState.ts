import { ClientArray } from '@colyseus/core';
import { Schema, type, view, ArraySchema } from '@colyseus/schema';
import { CardType } from 'common-data/features/cards/utils/cardDefinitions';
import { CardPlayed } from 'common-data/features/ships/types/CardPlayed';
import { CrewRole, ownHelmClientRole, ownScienceClientRole as scienceClientRole, ownTacticalClientRole, ownEngineerClientRole, ownShipClientRole, otherShipClientRole, otherHelmClientRole, otherTacticalClientRole, otherScienceClientRole, knowsGhostClientRole } from 'common-data/features/ships/types/CrewRole';
import { ShipHit } from 'common-data/features/ships/types/ShipHit';
import { defaultPlayerShip, type PlayerShipType } from 'common-data/features/ships/utils/playerShips';
import { WeaponEffect } from 'common-data/features/space/types/WeaponEffect';
import { GameObject } from './GameObject';
import { GameState } from './GameState';
import { PlayerShip } from './PlayerShip';
import { PromptState } from './PromptState';
import { SensorGhost } from './SensorGhost';
import { Ship } from './Ship';
import type { GameClient } from '../types/GameClient';
import type { ServerMessages } from 'common-data/types/ServerMessages';

export class CrewState extends Schema {
    constructor(clients: ClientArray<GameClient>, shipClientId: string, crewId: string) {
        super();
        this.clients = clients;
        this.shipClientId = shipClientId;
        this.crewId = crewId;
    }

    crewId: string; // unique ID of this crew

    private clients: ClientArray<GameClient>;

    // Tracks which clients currently have the ship in their view, and under what role.
    // Used by assignToShip to do same-tick remove→add when a role changes, keeping both
    // operations in one state patch and avoiding Colyseus 'refId not found' errors.
    private shipViewRoles = new Map<string, number>(); // clientId → role

    setShip(ship: PlayerShip | null) {
        if (ship) {
            ship.crew = this;
        }

        this.ship = ship;
        this.shipId = ship?.id ?? null;

        if (!ship) {
            this.shipViewRoles.clear();
        }
    }

    /** The kind of ship this crew has chosen to start with. */
    @type('string') shipType: PlayerShipType = defaultPlayerShip;

    ship: PlayerShip | null = null;

    /**
     * Puts what's being asked over comms on this crew's ship, for its viewscreen and tactical, and nobody else (see `PlayerShip.comms`).
     * Those clients already see the ship, but not a new prompt on it until it's added to their views.
     */
    setPrompt(prompt: PromptState | null) {
        if (!this.ship) {
            return;
        }

        this.ship.comms.prompt = prompt;

        if (!prompt || !this.clients) {
            return;
        }

        for (const clientId of [this.shipClientId, this.tacticalClientId]) {
            this.clients.getById(clientId)?.view?.add(prompt);
        }
    }

    @type('string') shipId: string | null = null;

    shipClientId: string; // sessionId of the ship client

    /** Card types the ship client already knew when it joined, from earlier games on that device. Seen by this crew's ship from the start. */
    knownCardTypes: CardType[] = [];

    @view() @type('string') helmClientId: string = '';
    @view() @type('string') tacticalClientId: string = '';
    @view() @type('string') scienceClientId: string = '';
    @view() @type('string') engineerClientId: string = '';

    @view() @type(['string']) crewClientIds = new ArraySchema<string>(); // Client IDs of crew members, whether or not they have a role

    /** For each role (by name) that has been left empty since the game started, who last held it, as the tokens they could rejoin with, so they get it back. */
    readonly lastHolders = new Map<string, readonly string[]>();

    /** The tokens the last viewscreen to leave could rejoin with, to find its crew by. */
    lastViewscreen: readonly string[] = [];

    tryAdd(crewClientId: string): boolean {
        // There's no limit once the game has started, or someone without a role could keep out a player who's trying to rejoin.
        if (this.crewClientIds.length >= 4 && !this.ship) {
            return false;
        }

        this.crewClientIds.push(crewClientId);
        return true;
    }

    remove(crewClientId: string): void {
        const index = this.crewClientIds.indexOf(crewClientId);
        if (index !== -1) {
            this.crewClientIds.splice(index, 1);
        }
        this.unassignRole(crewClientId);
        this.shipViewRoles.delete(crewClientId);
    }

    isUnused() {
        return this.crewClientIds.length === 0 && this.shipClientId === '';
    }

    /**
     * Assign to the requested role if it's unoccupied.
     * Return false if occupied by another crew member.
     * Return true if already in the requested role.
     */
    tryAssignRole(clientId: string, role: CrewRole): boolean {
        if (role === ownHelmClientRole) {
            if (this.helmClientId) {
                return this.helmClientId === clientId;
            }
            this.helmClientId = clientId;
        } else if (role === ownTacticalClientRole) {
            if (this.tacticalClientId) {
                return this.tacticalClientId === clientId;
            }
            this.tacticalClientId = clientId;
        } else if (role === scienceClientRole) {
            if (this.scienceClientId) {
                return this.scienceClientId === clientId;
            }
            this.scienceClientId = clientId;
        } else if (role === ownEngineerClientRole) {
            if (this.engineerClientId) {
                return this.engineerClientId === clientId;
            }
            this.engineerClientId = clientId;
        } else {
            return false;
        }

        // Unassign from any existing roles.
        if (clientId === this.helmClientId && role !== ownHelmClientRole) {
            this.helmClientId = '';
        }
        if (clientId === this.tacticalClientId && role !== ownTacticalClientRole) {
            this.tacticalClientId = '';
        }
        if (clientId === this.scienceClientId && role !== scienceClientRole) {
            this.scienceClientId = '';
        }
        if (clientId === this.engineerClientId && role !== ownEngineerClientRole) {
            this.engineerClientId = '';
        }

        return true;
    }

    unassignRole(crewClientId: string): void {
        if (crewClientId === this.helmClientId) {
            this.helmClientId = '';
        }
        if (crewClientId === this.tacticalClientId) {
            this.tacticalClientId = '';
        }
        if (crewClientId === this.scienceClientId) {
            this.scienceClientId = '';
        }
        if (crewClientId === this.engineerClientId) {
            this.engineerClientId = '';
        }
    }

    allRolesClaimed(): boolean {
        return !!this.helmClientId && !!this.tacticalClientId && !!this.scienceClientId && !!this.engineerClientId;
    }

    /**
     * Add a game object to the viewscreen, helm and tactical clients' views.
     * (Only add to tactical & science if it's a ship, since that's currently the only thing that can be targeted.)
     *
     * A sensor ghost is the exception to that: ships it fools are sent it as they are a ship, in every view, with nothing to tell it apart.
     * Everyone else is sent it as a ghost, to the viewscreen and helm only, so it can be drawn, and isn't offered as a target.
     */
    addObjectToViews(object: GameObject): void {
        if (!this.clients || object === this.ship) {
            return;
        }

        const fooled = !(object instanceof SensorGhost) || (this.ship !== null && object.isTakenForShipBy(this.ship));
        const ghostTag = fooled ? 0 : knowsGhostClientRole;
        const targetable = fooled && (object instanceof Ship || object instanceof SensorGhost);

        const shipClient = this.clients.getById(this.shipClientId);
        if (shipClient?.view && !shipClient.view.has(object)) {
            shipClient.view.add(object, otherShipClientRole | ghostTag);
        }

        const helmClient = this.clients.getById(this.helmClientId);
        if (helmClient?.view && !helmClient.view.has(object)) {
            helmClient.view.add(object, otherHelmClientRole | ghostTag);
        }

        const tacticalClient = this.clients.getById(this.tacticalClientId);
        if (tacticalClient?.view && !tacticalClient.view.has(object) && targetable) {
            tacticalClient.view.add(object, otherTacticalClientRole);
        }

        const scienceClient = this.clients.getById(this.scienceClientId);
        if (scienceClient?.view && !scienceClient.view.has(object) && targetable) {
            scienceClient.view.add(object, otherScienceClientRole);
        }
    }

    /** Remove a game object from all client views on this crew. */
    removeObjectFromViews(object: GameObject): void {
        if (!this.clients) {
            return;
        }

        const shipClient = this.clients.getById(this.shipClientId);
        if (shipClient?.view) {
            shipClient.view.remove(object);
        }

        const helmClient = this.clients.getById(this.helmClientId);
        if (helmClient?.view) {
            helmClient.view.remove(object);
        }

        const tacticalClient = this.clients.getById(this.tacticalClientId);
        if (tacticalClient?.view) {
            tacticalClient.view.remove(object);
        }

        const scienceClient = this.clients.getById(this.scienceClientId);
        if (scienceClient?.view) {
            scienceClient.view.remove(object);
        }

        const engineerClient = this.clients.getById(this.engineerClientId);
        if (engineerClient?.view) {
            engineerClient.view.remove(object);
        }
    }

    /** Add the ship to each client's view, in the correct view role. */
    assignToShip(state: GameState) {
        if (this.ship === null) {
            throw new Error(`Crew ${this.crewId} has no ship to assign to`);
        }

        // Build the desired (clientId → role) mapping from current crew assignments.
        const newShipViewRoles = new Map<string, number>(
            ([
                [this.shipClientId, ownShipClientRole],
                [this.helmClientId, ownHelmClientRole],
                [this.tacticalClientId, ownTacticalClientRole],
                [this.scienceClientId, scienceClientRole],
                [this.engineerClientId, ownEngineerClientRole],
            ] as [string, number][]).filter(([clientId]) => !!clientId)
        );

        // A crew stays assigned to their ship after it's destroyed, but it's no longer in the state for clients to view.
        if (state.objects.get(this.ship.id) === this.ship) {
            // Remove the ship from clients whose role changed or who no longer hold a role.
            // Doing remove and add in the same call means both land in the same state patch,
            // so the client sees DELETE + full CREATE rather than a stale delta refId.
            for (const [clientId, oldRole] of this.shipViewRoles) {
                if (newShipViewRoles.get(clientId) !== oldRole) {
                    this.clients.getById(clientId)?.view?.remove(this.ship, oldRole);
                }
            }

            // Add the ship to clients with a new or changed role.
            for (const [clientId, newRole] of newShipViewRoles) {
                if (this.shipViewRoles.get(clientId) !== newRole) {
                    this.clients.getById(clientId)?.view?.add(this.ship, newRole);
                }
            }
        }

        this.shipViewRoles = newShipViewRoles;

        // Add every object the ship knows of to the clients' views. The ship adds the rest as it detects them.
        for (const object of state.objects.values()) {
            if (this.ship.knownObjects.has(object.id)) {
                this.addObjectToViews(object);
            }
        }

        // Notify all clients about the ship assignment.
        this.sendShipMessage(this.ship!.id);
    }

    /** Signal clients that the ship is unassigned (pause). Does not touch views.
     *
     * The ship is intentionally kept in every client's view during pause to avoid
     * Colyseus 'refId not found' errors. Those errors occur when an object is removed
     * from a view in one state patch and then re-added in a later patch: the client
     * discards the refId tracking on removal, so the subsequent delta is undecodable.
     *
     * Role changes during pause are handled atomically in assignToShip on resume —
     * the old-role remove and the new-role add both land in the same state patch.
     */
    unassignFromShip() {
        if (this.ship === null) {
            throw new Error(`Crew ${this.crewId} has no ship to unassign from`);
        }

        this.sendShipMessage(null);
    }

    /** Send a 'ship' message with the given ship ID to all clients on this crew. */
    private sendShipMessage(shipId: string | null) {
        this.sendToAllClients('ship', { shipId });
    }

    /** Tell every client on this crew that their ship has been hit. */
    sendShipHit(hit: ShipHit) {
        this.sendToAllClients('shipHit', hit);
    }

    /** Tell every client on this crew that one of them has played a card. */
    sendCardPlayed(played: CardPlayed) {
        this.sendToAllClients('cardPlayed', played);
    }

    private sendToAllClients<TType extends keyof ServerMessages>(type: TType, message: ServerMessages[TType]) {
        if (!this.clients) {
            return;
        }

        const clientIds = [
            this.shipClientId,
            this.helmClientId,
            this.tacticalClientId,
            this.scienceClientId,
            this.engineerClientId,
        ];

        for (const clientId of clientIds) {
            if (clientId) {
                const client = this.clients.getById(clientId);
                client?.send(type, message);
            }
        }
    }

    /** Send a weapon effect message to the viewscreen (ship) and helm clients. */
    sendWeaponEffect(effect: WeaponEffect) {
        if (!this.clients) {
            return;
        }

        this.clients.getById(this.shipClientId)
            ?.send('weaponEffect', effect);

        this.clients.getById(this.helmClientId)
            ?.send('weaponEffect', effect);
    }
}
