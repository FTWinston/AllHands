import { cardTargetTypes } from 'common-data/features/cards/types/CardTargetType';
import { cardTypes } from 'common-data/features/cards/utils/cardTypes';
import { shipSystems } from 'common-data/features/ships/types/ShipSystem';
import { anyMessage, shape } from './messageShape';
import type { Campaign } from '../campaign/Campaign';
import type { GameState } from '../state/GameState';
import type { PlayerShip } from '../state/PlayerShip';
import type { CrewSystemState } from '../state/systems/CrewSystemState';
import type { Client } from '@colyseus/core';
import type { CardRefusal } from 'common-data/features/cards/types/CardRefusal';
import type { CrewRoleName } from 'common-data/features/ships/types/CrewRole';

/** Who sent a crew command, and what it can act on. */
export interface CrewCommandContext {
    readonly state: GameState;
    /** Null until the game has started. */
    readonly campaign: Campaign | null;
    /** The client that sent it, for any reply. */
    readonly client: Client;
    readonly ship: PlayerShip;
    /** The crew member who sent it. */
    readonly role: CrewRoleName;
    /** That crew member's own system. */
    readonly system: CrewSystemState;
}

/** Something a crew member's client asks for, while the game is running. */
export interface CrewCommand<TMessage> {
    /** Only this crew member may send it. Anyone on the crew may if it's left out, and it then acts on their own system. */
    readonly role?: CrewRoleName;
    /** With dev tools, it's also accepted while the game is paused: it takes effect straight away, and only time is frozen. */
    readonly whilePausedForDevTools?: boolean;
    /** Whether the message, which comes from the client and so could hold anything, is what it should be (see `shape`). */
    accepts(message: unknown): message is TMessage;
    /** Carries it out, returning whether it was accepted. */
    run(context: CrewCommandContext, message: TMessage): boolean;
    /** Tells the client that sent it that it wasn't carried out, whatever the reason, so the message could still hold anything. Left out if the client doesn't need to know. */
    onRefused?(client: Client, message: unknown): void;
}

/**
 * Makes a command from what it accepts, and the rest of it.
 * They're separate so that TypeScript knows what the message is by the time it gets to `run`. Together, it'd take the message to be anything.
 */
function crewCommand<TMessage>(accepts: CrewCommand<TMessage>['accepts'], command: Omit<CrewCommand<TMessage>, 'accepts'>): CrewCommand<TMessage> {
    return { accepts, ...command };
}

const deckCard = shape({ cardId: 'integer' });

/** Enough of a message to say which card it was about. */
const namesCard = shape({ cardId: 'integer' });

const chargePrefix = 'charge:';

/**
 * Every crew command, by the type of message that sends it. Who sent it, and whether the game is running, has been checked before `run` is called.
 * What clients can send is type-checked against these: see `CrewMessages`.
 */
export const crewCommands = {
    /** Plays a card from hand on a target. A target of 'any' instead discards it, or for tactical, charges a weapon slot with it. */
    playCard: crewCommand(shape({ cardId: 'integer', cardType: cardTypes, targetType: [...cardTargetTypes, 'any'], targetId: 'string' }), {
        whilePausedForDevTools: true,
        run: ({ ship, role, system }, { cardId, cardType, targetType, targetId }) => {
            if (targetType !== 'any') {
                if (system.playCard(cardId, cardType, targetType, targetId) === null) {
                    return false;
                }

                ship.crewPlayedCard(system.system);
                return true;
            }

            if (targetId.startsWith(chargePrefix)) {
                if (role !== 'tactical' || !ship.tacticalState.chargeWeaponSlot(cardId, targetId.substring(chargePrefix.length))) {
                    return false;
                }

                ship.crewPlayedCard('tactical');
                return true;
            }

            // Discarding a card isn't playing it.
            return targetId === 'discard' && system.discardCard(cardId);
        },
        onRefused: (client, message) => {
            if (namesCard(message)) {
                client.send('cardRefused', { cardId: message.cardId } satisfies CardRefusal);
            }
        },
    }),

    repair: crewCommand(shape({ system: shipSystems }), {
        role: 'engineer',
        run: ({ ship }, { system }) => {
            if (ship.engineerState.repairCapacity <= 0) {
                return false;
            }

            ship.engineerState.repair(system);
            return true;
        },
    }),

    cancelManeuver: crewCommand(anyMessage, {
        role: 'helm',
        run: ({ ship }) => {
            ship.helmState.cancelActiveManeuver();
            return true;
        },
    }),

    closeScan: crewCommand(anyMessage, {
        role: 'science',
        run: ({ ship }) => {
            ship.scienceState.closeScan();
            return true;
        },
    }),

    unmountDeflector: crewCommand(shape({ slot: ['modifier', 'substance', 'delivery'] }), {
        role: 'science',
        run: ({ ship }, { slot }) => {
            switch (slot) {
                case 'modifier':
                    ship.scienceState.unmountModifierCard();
                    break;
                case 'substance':
                    ship.scienceState.unmountSubstanceCard();
                    break;
                case 'delivery':
                    ship.scienceState.unmountDeliveryCard();
                    break;
            }
            return true;
        },
    }),

    ejectWeapon: crewCommand(shape({ slotId: 'string' }), {
        role: 'tactical',
        run: ({ ship }, { slotId }) => ship.tacticalState.ejectWeapon(slotId),
    }),

    /** Tactical's client says which target it's showing, so that the rest of the crew's screens can mark it. An empty id says there's none. */
    selectTarget: crewCommand(shape({ targetId: 'string' }), {
        role: 'tactical',
        run: ({ ship }, { targetId }) => ship.tacticalState.selectTarget(targetId),
    }),

    /** Tactical acknowledges the sector intro or outro message. */
    dismissMessage: crewCommand(anyMessage, {
        role: 'tactical',
        run: ({ campaign }) => campaign?.dismissMessage() === true,
    }),

    /** Tactical answers what's being asked over comms. */
    answerPrompt: crewCommand(shape({ optionId: 'string' }), {
        role: 'tactical',
        run: ({ campaign }, { optionId }) => campaign?.answerPrompt(optionId) === true,
    }),

    /** Plays a card that isn't part of an encounter, such as helm's route cards on the sector map. */
    playNonEncounterCard: crewCommand(deckCard, {
        run: ({ campaign, ship, system }, { cardId }) => {
            const card = system.nonEncounterCards.find(candidate => candidate.id === cardId);
            return card !== undefined && campaign?.selectRoute(ship, card.route.nodeId) === true;
        },
    }),

    moveDeckCard: crewCommand(shape({ cardId: 'integer', toIndex: 'integer' }), {
        run: ({ campaign, ship, system }, { cardId, toIndex }) => campaign?.economy.moveDeckCard(ship, system, cardId, toIndex) === true,
    }),

    sellDeckCard: crewCommand(deckCard, {
        run: ({ campaign, ship, system }, { cardId }) => campaign?.economy.sellDeckCard(ship, system, cardId) === true,
    }),

    buyShopCard: crewCommand(deckCard, {
        run: ({ campaign, ship, system }, { cardId }) => campaign?.economy.buyShopCard(ship, system, cardId) === true,
    }),

    /** Replies with what a work order for the given deck card could deliver. */
    previewOrder: crewCommand(deckCard, {
        run: ({ campaign, client, ship, system }, { cardId }) => {
            const preview = campaign?.economy.previewOrder(ship, system, cardId);
            if (!preview) {
                return false;
            }

            client.send('orderPreview', preview);
            return true;
        },
    }),

    placeOrder: crewCommand(deckCard, {
        run: ({ campaign, ship, system }, { cardId }) => campaign?.economy.placeOrder(ship, system, cardId) === true,
    }),

    takeDelivery: crewCommand(deckCard, {
        run: ({ campaign, ship, system }, { cardId }) => campaign?.economy.takeDelivery(ship, system, cardId) === true,
    }),

    takeSalvage: crewCommand(deckCard, {
        run: ({ campaign, ship, role }, { cardId }) => campaign?.economy.takeSalvage(ship, role, cardId) === true,
    }),

    scrapSalvage: crewCommand(anyMessage, {
        run: ({ campaign, ship, role }) => campaign?.economy.scrapSalvage(ship, role) === true,
    }),

    /** The crew member choosing salvage holds it out of the way, or brings it back. */
    hideSalvage: crewCommand(shape({ hidden: 'boolean' }), {
        run: ({ ship, role }, { hidden }) => ship.hideSalvage(role, hidden),
    }),

    takeOutfitCard: crewCommand(deckCard, {
        run: ({ campaign, ship, role }, { cardId }) => campaign?.economy.takeOutfitCard(ship, role, cardId) === true,
    }),

    voteBundle: crewCommand(shape({ bundleIndex: 'integer' }), {
        run: ({ campaign, ship, role }, { bundleIndex }) => campaign?.economy.voteBundle(ship, role, bundleIndex) === true,
    }),
};
