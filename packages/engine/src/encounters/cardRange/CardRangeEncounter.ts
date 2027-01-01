import { cardRangeEncounterId, type CardRangeExtras, type CardRangeSetup } from 'common-data/features/cards/types/CardRangeInfo';
import { ExtraTraitType } from 'common-data/features/cards/types/ExtraTraitType';
import { crewRoleNames } from 'common-data/features/ships/types/CrewRole';
import { RelationshipType } from 'common-data/features/space/types/RelationshipType';
import { hostileToPlayer, playerFactionId } from '../../campaign/factions';
import { createShipSetup, type ShipDesign } from '../../campaign/shipDesigns';
import { AiShip } from '../../state/AiShip';
import { CardState } from '../../state/CardState';
import { getPlayerShips } from '../../utils/shipQueries';
import { Encounter } from '../Encounter';
import { getCardRangeDefinition } from './cardRangeCards';
import type { EncounterDefinition } from '../EncounterDefinition';
import type { CardType, WeaponSlotTargetedCardType } from 'common-data/features/cards/utils/cardDefinitions';
import type { AiGoalInfo, AiPriorities } from 'common-data/features/space/types/GameObjectInfo';
import type { Position } from 'common-data/features/space/types/Position';
import type { GameObject } from 'src/state/GameObject';
import type { PlayerShip } from 'src/state/PlayerShip';
import type { SystemState } from 'src/state/systems/SystemState';
import type { WeaponSlotState } from 'src/state/systems/tactical/WeaponSlotState';
import type { RemovalReason } from 'src/types/RemovalReason';

/** The range's targets, which are hostile so that every card that needs an enemy can be played on them. */
const targetFaction = 'rangeTargets';
/** A friendly ship, for cards played on one, which the targets can be set to go for. */
const allyFaction = 'rangeAllies';

/** How long after a ship on the range is destroyed (or, fleeing, gets away) it comes back, in game time. */
export const respawnDelayMs = 3000;

/** How well the targets fly and shoot, when they do: middling, so they move about convincingly without making short work of the player ship. */
const targetSkill = 0.5;

interface RangeShip {
    design: ShipDesign;
    name: string;
    faction: string;
    position: Position;
}

/** How much harder to hit targets that sit still are, in percentage points, for a card that makes shots more accurate: about what a maneuver gives. */
export const targetEvasion = 25;

/** The player ship starts at the origin, facing along x, so these are ahead of it: within range of most weapons, and in their arcs. */
function target(name: string, design: ShipDesign, x: number, y: number): RangeShip {
    return { design, name, faction: targetFaction, position: { x, y, angle: Math.atan2(-y, -x) } };
}

const targets: readonly RangeShip[] = [
    target('Target A', 'harrier', 7, 0),
    // Close enough to the other to be caught by a blast, but just out of a Laser Cannon's range, so that Extended Range makes a difference.
    target('Target B', 'bulwark', 10, 2.5),
];

/** How far inside a short-range weapon's range the nearest target is brought. */
const rangeMargin = 0.5;

/** Off to one side of the player ship, so that the targets can get at it, and the player ship can get between them. */
const allyShip: RangeShip = { design: 'harrier', name: 'Ally', faction: allyFaction, position: { x: 2, y: 4, angle: 0 } };

/** How much each crew system is damaged by, when the setup asks for damaged systems. */
const systemDamage = 2;

/**
 * Dev tools: somewhere to try out a card, over and over. `setUp` puts the targets around the player ship, doing what the setup says,
 * and deals the card, with any others that build up what it needs. Ships on the range come back a little while after they're destroyed
 * or get away, and the encounter has no objective, so it never ends. The dev tools' card range (`CardRangeSession`) loads it afresh for each card.
 */
export class CardRangeEncounter extends Encounter {
    protected override readonly factions = [
        hostileToPlayer(targetFaction),
        { id: allyFaction, relations: { [playerFactionId]: RelationshipType.Friendly } },
    ];

    private cardType: CardType | null = null;
    private setup: CardRangeSetup | null = null;
    private extras: CardRangeExtras | null = null;
    /** How much closer than usual the targets are, for a weapon that couldn't reach them. */
    private closer = 0;
    /** The friendly ship, while there is one. */
    private ally: AiShip | null = null;
    /** Each ship on the range, and how to bring it back. */
    private readonly rangeShips = new Map<GameObject, RangeShip>();
    /** Cards put into the hull or reactor's deck (as the cards there play themselves), which are taken out again at the end. */
    private readonly addedDeckCards: { system: SystemState; card: CardState }[] = [];
    /** Power given to systems so that the cards dealt could be played, which is taken away again at the end. */
    private readonly addedPower: { system: SystemState; amount: number }[] = [];

    /** Nothing is on the range until `setUp` says what for. */
    protected populate(): void {}

    /** The card being tried out, once `setUp` has been called. */
    get currentCard(): CardType | null {
        return this.cardType;
    }

    /**
     * Sets the range up to try out the given card, then deals it. The setup is the one it's tried with, which already includes what the card needs (see `getEffectiveSetup`).
     * Only call this once, straight after the encounter starts.
     */
    setUp(cardType: CardType, setup: CardRangeSetup, extras: CardRangeExtras): void {
        this.cardType = cardType;
        this.setup = setup;
        this.extras = extras;

        const definition = getCardRangeDefinition(cardType);
        this.closer = definition.targetType === 'weapon-slot'
            ? Math.max(0, targets[0].position.x + rangeMargin - definition.parameters.maxRange)
            : 0;

        this.state.factionRegistry.setRelationship(targetFaction, allyFaction, setup.enemyMove === 'attackAlly' ? RelationshipType.Hostile : RelationshipType.Neutral);

        // The ally first, so that targets going for it know which ship it is.
        if (setup.ally) {
            this.spawnRangeShip(allyShip);
        }

        for (const ship of targets) {
            this.spawnRangeShip(ship);
        }

        for (const ship of getPlayerShips(this.state)) {
            if (setup.damageSystems) {
                for (const role of crewRoleNames) {
                    ship.getCrewSystem(role).adjustHealth(-systemDamage);
                }
            }

            this.loadWeapons(ship, cardType);
            this.deal(ship, cardType);
            this.dealHelpers(ship);
        }
    }

    /** Deals the card being tried out again, to every player ship, along with any of the cards dealt with it that have been played, and any weapons that have been used up. */
    replay(): void {
        if (!this.cardType) {
            return;
        }

        for (const ship of getPlayerShips(this.state)) {
            this.loadWeapons(ship, this.cardType);
            this.deal(ship, this.cardType);
            this.dealHelpers(ship);
        }
    }

    override end(): void {
        for (const { system, card } of this.addedDeckCards.splice(0)) {
            if (!system.removeDeckCard(card.id)) {
                console.warn(`[card range] Could not take ${card.type} back out of the ${system.system} deck`);
            }
        }

        for (const { system, amount } of this.addedPower.splice(0)) {
            system.adjustPowerLevel(-amount);
        }
    }

    protected override onObjectRemoved(object: GameObject, _reason: RemovalReason): void {
        const ship = this.rangeShips.get(object);
        if (!ship) {
            return;
        }

        this.rangeShips.delete(object);
        if (object === this.ally) {
            this.ally = null;
        }

        // Fleeing targets get away, rather than being destroyed, and come back just the same.
        this.after(respawnDelayMs, () => this.spawnRangeShip(ship));
    }

    private spawnRangeShip(rangeShip: RangeShip): void {
        const isAlly = rangeShip === allyShip;
        const move = this.setup?.enemyMove ?? 'still';
        const moving = !isAlly && move !== 'still';
        const firing = !isAlly && (this.setup?.enemiesFire ?? false);

        // Officers that aren't needed are switched off: the helm unless it moves, tactical unless it shoots, and the engineer, to power them, unless either.
        const priorities: AiPriorities = {
            helm: moving ? 1 : 0,
            tactical: firing ? 1 : 0,
            science: 0,
            engineer: moving || firing ? 1 : 0,
        };

        const position = isAlly ? rangeShip.position : { ...rangeShip.position, x: rangeShip.position.x - this.closer };
        const setup = createShipSetup(rangeShip.design, rangeShip.faction, position, {
            name: rangeShip.name,
            goal: isAlly ? { type: 'defend-position', position: rangeShip.position, radius: 2 } : this.getTargetGoal(),
            priorities,
            skill: targetSkill,
        });

        // A ship that runs off when it's damaged can't be tried out on. One that's set to flee does so from the start, whatever its state.
        const ship = new AiShip(this.state, { ...setup, fleeThreshold: 0 });
        this.spawnObjects([ship]);
        this.rangeShips.set(ship, rangeShip);

        if (isAlly) {
            this.ally = ship;
            this.retarget();
        } else if (move === 'flee') {
            ship.ai.commander.withdraw();
        }

        if (!isAlly) {
            if (!moving && this.extras?.targetsEvade) {
                ship.helmState.evasionModifier += targetEvasion;
            }

            if (this.extras?.systemsIdentified) {
                for (const player of getPlayerShips(this.state)) {
                    for (const role of crewRoleNames) {
                        player.scienceState.identifySystem(ship, role);
                    }
                }
            }
        }
    }

    /** What the targets are out to do: hunt, going after the player ship or the ally ahead of anything else, if they're set to. */
    private getTargetGoal(): AiGoalInfo {
        const move = this.setup?.enemyMove;
        const prefer = move === 'attackYou'
            ? getPlayerShips(this.state)[0]?.id
            : move === 'attackAlly'
                ? this.ally?.id
                : undefined;

        return prefer ? { type: 'search-and-destroy', prefer } : { type: 'search-and-destroy' };
    }

    /** Points the targets at the ally that has just appeared, if they're going for it. */
    private retarget(): void {
        if (this.setup?.enemyMove !== 'attackAlly') {
            return;
        }

        for (const object of this.rangeShips.keys()) {
            if (object instanceof AiShip && object !== this.ally) {
                object.ai.commander.setGoal(this.getTargetGoal());
            }
        }
    }

    /**
     * Puts a copy of the card where it can be played: in its crew member's hand, where it's expendable, so it never joins the deck.
     * It isn't priority, as then it couldn't be spent on charging or repairs.
     * The hull and reactor's cards play themselves as they're drawn, so the card goes to the top of that system's deck instead, and is drawn.
     */
    private deal(ship: PlayerShip, cardType: CardType): void {
        const definition = getCardRangeDefinition(cardType);
        const card = new CardState(ship.getCardId(), cardType);

        if (definition.system === 'hull' || definition.system === 'reactor') {
            const system = definition.system === 'hull' ? ship.hullState : ship.reactorState;
            system.addDeckCard(card);
            system.moveDeckCard(card.id, 0);
            this.addedDeckCards.push({ system, card });
            system.drawFromTop();
            return;
        }

        const system = ship.getCrewSystem(definition.system);
        card.addTrait('expendable', ExtraTraitType.Normal);

        this.makeRoom(system, cardType);
        this.ensurePower(system, card.getParameter('cost'));
        system.addCardToHand(card);
    }

    /** Deals each of the cards that help the one being tried that isn't already in the hand, as it hasn't been played yet. */
    private dealHelpers(ship: PlayerShip): void {
        for (const helper of this.extras?.helpers ?? []) {
            const system = ship.getSystem(getCardRangeDefinition(helper).system);
            if (!system.hand.some(card => card.type === helper && card.hasTrait('expendable'))) {
                this.deal(ship, helper);
            }
        }
    }

    /**
     * Puts what the card needs in those of tactical's slots that are empty. The first gets a weapon that the card can be played on, if it's a modifier:
     * a torpedo if it needs one, and otherwise a laser. The rest get weapons that are ready to fire.
     */
    private loadWeapons(ship: PlayerShip, cardType: CardType): void {
        const { loadWeapon = false, readyWeapons = [] } = this.extras ?? {};
        const definition = getCardRangeDefinition(cardType);

        if (loadWeapon) {
            this.loadWeapon(ship, 0, definition.targetType === 'weapon' && definition.requiredWeaponTrait === 'torpedoWeapon' ? 'fusionTorpedo' : 'laserCannon');
        }

        readyWeapons.forEach((weaponType, index) => {
            const slot = this.loadWeapon(ship, index + (loadWeapon ? 1 : 0), weaponType);
            slot?.addCharge(slot.getParameter('totalCharge'), this.state.currentTime);
        });
    }

    /** Puts a weapon in one of tactical's slots, returning that slot, unless there's something in it already. */
    private loadWeapon(ship: PlayerShip, slotIndex: number, weaponType: WeaponSlotTargetedCardType): WeaponSlotState | null {
        const tactical = ship.tacticalState;
        const slot = tactical.slots[slotIndex];
        if (!slot || slot.card) {
            return null;
        }

        const weapon = new CardState(ship.getCardId(), weaponType);
        weapon.addTrait('expendable', ExtraTraitType.Normal);

        this.makeRoom(tactical, weaponType);
        this.ensurePower(tactical, weapon.getParameter('cost'));
        tactical.addCardToHand(weapon);

        if (!tactical.playCard(weapon.id, weaponType, 'weapon-slot', slot.id)) {
            console.warn(`[card range] Could not load ${weaponType} for ${this.cardType}`);
            return null;
        }

        return slot;
    }

    /**
     * Makes room in a full hand for a card of this type, by discarding one of the crew's own, or failing that, one that there'll be another copy of.
     * Otherwise, the cards that were dealt are kept, as they're there to be used together.
     */
    private makeRoom(system: SystemState, cardType: CardType): void {
        if (system.hand.length < system.maxHandSize) {
            return;
        }

        const discardable = system.hand.filter(card => !card.hasTrait('priority'));
        const unwanted = discardable.find(card => !card.hasTrait('expendable'))
            ?? discardable.find(card => card.type === cardType || discardable.some(other => other !== card && other.type === card.type));
        if (unwanted) {
            system.discardCard(unwanted.id);
        }
    }

    /** Raises the system's power as far as the card's cost, if it's below that, so it can be played. */
    private ensurePower(system: SystemState, cost: number): void {
        const amount = Math.min(cost, system.maxPowerLevel) - system.powerLevel;
        if (amount > 0) {
            system.adjustPowerLevel(amount);
            this.addedPower.push({ system, amount });
        }
    }
}

export const cardRangeDefinition: EncounterDefinition = {
    id: cardRangeEncounterId,
    name: 'Card Range',
    kind: 'combat',
    defaultEnvironment: 'deepSpace',
    create: (state, node) => new CardRangeEncounter(state, node),
};
