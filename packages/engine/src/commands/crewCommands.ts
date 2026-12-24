import { shipSystems } from 'common-data/features/ships/types/ShipSystem';
import { anyMessage, shape } from './messageShape';
import type { Campaign } from '../campaign/Campaign';
import type { GameState } from '../state/GameState';
import type { PlayerShip } from '../state/PlayerShip';
import type { CrewSystemState } from '../state/systems/CrewSystemState';
import type { Client } from '@colyseus/core';
import type { CardRefusal } from 'common-data/features/cards/types/CardRefusal';
import type { CardTargetType } from 'common-data/features/cards/types/CardTargetType';
import type { CardType } from 'common-data/features/cards/utils/cardDefinitions';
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

/** Infers a command's message from its `accepts`. */
function crewCommand<TMessage>(command: CrewCommand<TMessage>): CrewCommand<TMessage> {
    return command;
}

const deckCard = shape({ cardId: 'integer' });

/** Enough of a message to say which card it was about. */
const namesCard = shape({ cardId: 'integer' });

const chargePrefix = 'charge:';

/** Every crew command, by the type of message that sends it. Who sent it, and whether the game is running, has been checked before `run` is called. */
export const crewCommands: Readonly<Record<string, CrewCommand<unknown>>> = {
    /** Plays a card from hand on a target. A target of 'any' instead discards it, or for tactical, charges a weapon slot with it. */
    playCard: crewCommand({
        whilePausedForDevTools: true,
        accepts: shape({ cardId: 'integer', cardType: 'string', targetType: 'string', targetId: 'string' }),
        run: ({ ship, role, system }, { cardId, cardType, targetType, targetId }) => {
            if (targetType !== 'any') {
                if (system.playCard(cardId, cardType as CardType, targetType as CardTargetType, targetId) === null) {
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

    repair: crewCommand({
        role: 'engineer',
        accepts: shape({ system: shipSystems }),
        run: ({ ship }, { system }) => {
            if (ship.engineerState.repairCapacity <= 0) {
                return false;
            }

            ship.engineerState.repair(system);
            return true;
        },
    }),

    cancelManeuver: crewCommand({
        role: 'helm',
        accepts: anyMessage,
        run: ({ ship }) => {
            ship.helmState.cancelActiveManeuver();
            return true;
        },
    }),

    closeScan: crewCommand({
        role: 'science',
        accepts: anyMessage,
        run: ({ ship }) => {
            ship.scienceState.closeScan();
            return true;
        },
    }),

    unmountDeflector: crewCommand({
        role: 'science',
        accepts: shape({ slot: ['modifier', 'substance', 'delivery'] }),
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

    ejectWeapon: crewCommand({
        role: 'tactical',
        accepts: shape({ slotId: 'string' }),
        run: ({ ship }, { slotId }) => ship.tacticalState.ejectWeapon(slotId),
    }),

    /** Tactical's client says which target it's showing, so that the rest of the crew's screens can mark it. An empty id says there's none. */
    selectTarget: crewCommand({
        role: 'tactical',
        accepts: shape({ targetId: 'string' }),
        run: ({ ship }, { targetId }) => ship.tacticalState.selectTarget(targetId),
    }),

    /** Tactical acknowledges the sector intro or outro message. */
    dismissMessage: crewCommand({
        role: 'tactical',
        accepts: anyMessage,
        run: ({ campaign }) => campaign?.dismissMessage() === true,
    }),

    /** Tactical answers what's being asked over comms. */
    answerPrompt: crewCommand({
        role: 'tactical',
        accepts: shape({ optionId: 'string' }),
        run: ({ campaign }, { optionId }) => campaign?.answerPrompt(optionId) === true,
    }),

    /** Plays a card that isn't part of an encounter, such as helm's route cards on the sector map. */
    playNonEncounterCard: crewCommand({
        accepts: deckCard,
        run: ({ campaign, ship, system }, { cardId }) => {
            const card = system.nonEncounterCards.find(candidate => candidate.id === cardId);
            return card !== undefined && campaign?.selectRoute(ship, card.route.nodeId) === true;
        },
    }),

    moveDeckCard: crewCommand({
        accepts: shape({ cardId: 'integer', toIndex: 'integer' }),
        run: ({ campaign, ship, system }, { cardId, toIndex }) => campaign?.economy.moveDeckCard(ship, system, cardId, toIndex) === true,
    }),

    sellDeckCard: crewCommand({
        accepts: deckCard,
        run: ({ campaign, ship, system }, { cardId }) => campaign?.economy.sellDeckCard(ship, system, cardId) === true,
    }),

    buyShopCard: crewCommand({
        accepts: deckCard,
        run: ({ campaign, ship, system }, { cardId }) => campaign?.economy.buyShopCard(ship, system, cardId) === true,
    }),

    /** Replies with what a work order for the given deck card could deliver. */
    previewOrder: crewCommand({
        accepts: deckCard,
        run: ({ campaign, client, ship, system }, { cardId }) => {
            const preview = campaign?.economy.previewOrder(ship, system, cardId);
            if (!preview) {
                return false;
            }

            client.send('orderPreview', preview);
            return true;
        },
    }),

    placeOrder: crewCommand({
        accepts: deckCard,
        run: ({ campaign, ship, system }, { cardId }) => campaign?.economy.placeOrder(ship, system, cardId) === true,
    }),

    takeDelivery: crewCommand({
        accepts: deckCard,
        run: ({ campaign, ship, system }, { cardId }) => campaign?.economy.takeDelivery(ship, system, cardId) === true,
    }),

    takeSalvage: crewCommand({
        accepts: deckCard,
        run: ({ campaign, ship, role }, { cardId }) => campaign?.economy.takeSalvage(ship, role, cardId) === true,
    }),

    scrapSalvage: crewCommand({
        accepts: anyMessage,
        run: ({ campaign, ship, role }) => campaign?.economy.scrapSalvage(ship, role) === true,
    }),

    /** The crew member choosing salvage holds it out of the way, or brings it back. */
    hideSalvage: crewCommand({
        accepts: shape({ hidden: 'boolean' }),
        run: ({ ship, role }, { hidden }) => ship.hideSalvage(role, hidden),
    }),

    takeOutfitCard: crewCommand({
        accepts: deckCard,
        run: ({ campaign, ship, role }, { cardId }) => campaign?.economy.takeOutfitCard(ship, role, cardId) === true,
    }),

    voteBundle: crewCommand({
        accepts: shape({ bundleIndex: 'integer' }),
        run: ({ campaign, ship, role }, { bundleIndex }) => campaign?.economy.voteBundle(ship, role, bundleIndex) === true,
    }),
};
