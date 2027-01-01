import { ClockTimer } from '@colyseus/timer';
import { ExtraTraitType } from 'common-data/features/cards/types/ExtraTraitType';
import { crewRoleNames, type CrewRoleName } from 'common-data/features/ships/types/CrewRole';
import { shipSystems, type ShipSystem } from 'common-data/features/ships/types/ShipSystem';
import { isLeveledSystemEffectType, type SystemEffectType } from 'common-data/features/ships/utils/systemEffectDefinitions';
import { playerFactionId } from 'src/campaign/factions';
import { playerShipSetup } from 'src/campaign/playerShipSetup';
import { getCardDefinition } from 'src/cards/getEngineCardDefinition';
import { CardCooldownState } from 'src/state/CardCooldownState';
import { CardState } from 'src/state/CardState';
import { CooldownState } from 'src/state/CooldownState';
import { GameState } from 'src/state/GameState';
import { MotionKeyframe } from 'src/state/MotionKeyframe';
import { Ship } from 'src/state/Ship';
import { seededRandom } from 'src/utils/seededRandom';
import type { CardType, UntargetedCardType } from 'common-data/features/cards/utils/cardDefinitions';
import type { WeakPointInfo } from 'common-data/features/space/types/GameObjectInfo';
import type { RelationshipType } from 'common-data/features/space/types/RelationshipType';
import type { IRandom } from 'common-data/types/IRandom';
import type { GameObject } from 'src/state/GameObject';
import type { SystemState } from 'src/state/systems/SystemState';
import type { WeaponSlotState } from 'src/state/systems/tactical/WeaponSlotState';

/** How often a mock-up's clock ticks. Coarser is much quicker, and what cards do is mostly a matter of seconds. */
export const mockTickMs = 1000;
/** Cards that come into being in a mock-up get ids from here up, so they're never taken for a real one that's been copied into it. */
const firstNewCardId = 1_000_000;

/** The decks and power of any system that a station can't see: like a player ship's to begin with, but with no more cards than it takes to show what happens to them, as that's quicker. */
const ordinaryDecks: Record<ShipSystem, readonly CardType[]> = {
    ...Object.fromEntries(crewRoleNames.map(role => [role, playerShipSetup[role].cards.slice(0, 4)])) as unknown as Record<CrewRoleName, CardType[]>,
    hull: playerShipSetup.hull.cards,
    reactor: [...new Set(playerShipSetup.reactor.cards)],
};
const ordinaryPower = 3;

/** What science or tactical remembers having done to another ship, as it can't see most of it. */
export interface KnownTrouble {
    system: ShipSystem;
    effect: SystemEffectType;
    level: number;
    until: number | null;
}

/** Another ship, as a station can see it: where it is, whose side it's on, and whatever scans have shown. */
export interface Contact {
    object: GameObject;
    relationship: RelationshipType;
    /** Its hull and shields, if a scan shows them. */
    hull: { shield: number } | null;
    /** The crew systems that the crew has found, so can aim at. */
    identified: readonly ShipSystem[];
    /** Where on it science has found each system, by scan slot. */
    scanOrder: readonly (CrewRoleName | null)[];
    trouble: readonly KnownTrouble[];
}

/** A ship that only exists in a mock-up. */
class MockShip extends Ship {
    // Its own field initialiser would only run once the systems, which need this, had been built.
    private static nextId = firstNewCardId;

    static restartIds() {
        MockShip.nextId = firstNewCardId;
    }

    override getCardId() {
        return MockShip.nextId++;
    }
}

/** Says yes to anything likelier than its luck, so that a better chance is never a worse result, and otherwise repeats itself every time. */
function steadyRandom(luck: number): IRandom {
    const random = seededRandom(1);
    random.getBoolean = chance => chance === undefined || chance > luck;
    return random;
}

/**
 * A little world of its own, in which a bot can try out a card by the game's own rules before playing it, as a player pictures what a card will do.
 * It holds a copy of only what the bot's station can see, with everything else as it would be on an ordinary ship, so trying things out in it can't give anything away.
 */
export class MockUp {
    readonly state: GameState;
    readonly ship: Ship;
    private readonly clock = new ClockTimer(false);
    private nextId = '';
    private lateIds = 0;

    /** @param luck From 0 to 1. Chances better than this come off. */
    constructor(real: Ship, role: CrewRoleName, contacts: readonly Contact[], now: number, luck = 0.5) {
        MockShip.restartIds();
        // Every object keeps its real id, so that a play has the same target in here as it would outside.
        const ids = { getId: () => this.nextId || `mock${this.lateIds++}`, releaseId: () => {} };
        this.state = new GameState(ids, this.clock, 1, steadyRandom(luck));
        this.state.currentTime = now;
        this.state.initFactions([{ id: playerFactionId }, ...contacts.map(({ object }) => ({ id: `side ${object.id}` }))], playerFactionId);

        this.ship = this.addShip(real, playerFactionId, role === 'engineer' ? getDecks(real) : { [role]: getCards(real.getSystem(role), role) });
        for (const contact of contacts) {
            const side = `side ${contact.object.id}`;
            this.state.factionRegistry.setRelationship(playerFactionId, side, contact.relationship);
            const ship = this.addShip(contact.object, side, {});
            this.setUpContact(ship, contact);
            for (const [system, { damageBonus, isOpen, progress }] of getShownWeakPoints(real, role, contact.object)) {
                addEffect(ship.getSystem(system), isOpen ? 'weakPoint' : 'weakPointForming', damageBonus, progress);
            }
        }
        this.nextId = '';
        this.ship.updateKnownObjects(now);

        const scanned = real.scienceState.getScannedSystemTarget();
        for (const { object, identified } of contacts) {
            this.ship.tacticalState.setSystemSubTargets(object.id, [...identified]);
            const target = this.state.objects.get(object.id) as Ship;
            if (role === 'science') {
                this.ship.scienceState.copyVulnerabilities(real.scienceState, object as Ship, target);
                // Whatever is being scanned now comes last, as it's what stays on the screen.
                const systems = scanned?.ship === object ? [...identified.filter(system => system !== scanned.system), scanned.system] : identified;
                systems.forEach(system => this.ship.scienceState.subscribeToSystem(target, system, { gainInsight: false }));
            }
        }
        if (role === 'science' && !scanned) {
            this.ship.scienceState.closeScan();
        }

        for (const system of role === 'engineer' ? real.engineerState.systems.map(tile => tile.systemState) : [real.getSystem(role)]) {
            copySystem(getKnownCards(system, role), system, this.ship.getSystem(system.system), getShownEffects(role, system));
        }
        this.copyStation(real, role, now);
        this.ship.updateKnownObjects(now);
        this.ship.updateCardGeneration();
    }

    /** Let time pass. */
    advance(ms: number) {
        for (let passed = 0; passed < ms; passed += mockTickMs) {
            this.state.tick(mockTickMs);
            tickDelayed(this.clock, mockTickMs);
        }
    }

    get isShipLost() {
        return this.state.objects.get(this.ship.id) !== this.ship;
    }

    private addShip(object: GameObject, faction: string, decks: Partial<Record<ShipSystem, CardType[]>>): MockShip {
        this.nextId = object.id;
        const position = object.getPosition(this.state.currentTime);
        const setup = Object.fromEntries(shipSystems.map(system => [system, { ...playerShipSetup[system], cards: decks[system] ?? ordinaryDecks[system] }]));
        const ship = new MockShip(this.state, {
            ...playerShipSetup, ...setup, name: object.name, appearance: object.appearance, faction, position,
        } as ConstructorParameters<typeof Ship>[1]);

        ship.motion.clear();
        ship.motion.push(...object.motion.map(({ time, x, y, angle }) => new MotionKeyframe(time, x, y, angle)));
        this.state.add(ship);
        ship.hullState.restoreShields();

        // What nobody can see is taken to be ordinary: a couple of cards in each hand.
        if (!decks.reactor) {
            for (const system of shipSystems) {
                ship.getSystem(system).adjustPowerLevel(ordinaryPower - ship.getSystem(system).powerLevel);
            }
        }
        for (const role of crewRoleNames) {
            if (!decks[role]) {
                ship.getSystem(role).drawFromTop(2);
            }
        }
        return ship;
    }

    private setUpContact(ship: MockShip, { hull, trouble, scanOrder }: Contact) {
        if (hull) {
            ship.hullState.adjustShield(hull.shield - ship.hullState.shield);
        }

        // Put its systems where they've been found to be on a scan, moving whatever was there to where they were.
        scanOrder.forEach((role, slot) => {
            if (role) {
                const system = ship.getCrewSystem(role) as { scannedSystemIndex: number };
                const other = crewRoleNames.map(name => ship.getCrewSystem(name)).find(candidate => candidate.scannedSystemIndex === slot) as { scannedSystemIndex: number };
                other.scannedSystemIndex = system.scannedSystemIndex;
                system.scannedSystemIndex = slot;
            }
        });

        for (const { system, effect, level, until } of trouble) {
            addEffect(ship.getSystem(system), effect, level, until === null ? null : { startTime: this.state.currentTime, endTime: until });
        }
    }

    /** What each station has on its screen besides its cards. */
    private copyStation(real: Ship, role: CrewRoleName, now: number) {
        switch (role) {
            case 'engineer':
                this.ship.hullState.adjustShield(real.hullState.shield - this.ship.hullState.shield);
                this.ship.engineerState.repairCapacity = real.engineerState.repairCapacity;
                break;
            case 'helm': {
                const { followOn, activeManeuver: maneuver } = real.helmState;
                if (followOn) {
                    // The time left to follow one maneuver with another, which the helm's screen counts down.
                    this.ship.helmState.followOn = new CooldownState(followOn.startTime, followOn.endTime);
                    this.ship.helmState['lastManeuverEndTime'] = followOn.startTime;
                }
                if (maneuver) {
                    this.ship.helmState.setActiveManeuver(new CardCooldownState(maneuver.card.cloneCard(), maneuver.startTime, maneuver.endTime, maneuver.power));
                }
                break;
            }
            case 'tactical': {
                const { slots } = this.ship.tacticalState;
                real.tacticalState.slots.forEach((slot, index) => slots[index] && copySlot(slot, slots[index], now));
                break;
            }
            case 'science': {
                const { modifierSlotCard, substanceSlotCard, deliverySlotCard } = real.scienceState;
                const loaded = (card: CardState | null) => {
                    const definition = card && getCardDefinition(card.type);
                    return definition?.targetType === 'scan' ? definition : null;
                };
                this.ship.scienceState.presetDeflector(
                    loaded(modifierSlotCard)?.deflectorModifier ?? null,
                    loaded(substanceSlotCard)?.deflectorSubstance ?? null,
                    loaded(deliverySlotCard)?.deflectorDelivery ?? null
                );
                break;
            }
        }
    }

    /** Start with Lock on a ship, as tactical can see it has. */
    lockOnto(targetId: string, levels: number) {
        const target = this.state.objects.get(targetId);
        if (target) {
            this.ship.tacticalState.addLock(target, levels);
        }
    }
}

/** The game's clock isn't running, so what's waiting on it is moved on by hand. */
export function tickDelayed(clock: ClockTimer, ms: number) {
    for (const delayed of clock.delayed) {
        delayed.tick(ms);
    }
    clock.delayed = clock.delayed.filter(delayed => delayed.active);
}

interface KnownCard {
    card: CardState;
    isDamaged: boolean;
    /** Whether it's in the draw pile of a station that can't see it. */
    unseen: boolean;
}

/**
 * A system's hand and then its draw pile, as the station knows them. Only the engineer's screen shows a draw pile.
 * Anyone else knows what's in their own, and how many of those are damaged, but not which, nor what comes next.
 */
function getKnownCards(system: SystemState, role: CrewRoleName): KnownCard[] {
    const hand = system.hand.map(card => ({ card, isDamaged: card.isDamaged, unseen: false }));
    if (role === 'engineer') {
        return [...hand, ...system.deck.map(card => ({ card, isDamaged: card.isDamaged, unseen: false }))];
    }

    const pile = [...system.deck].sort((a, b) => a.id - b.id);
    seededRandom(1).shuffle(pile);
    const damaged = pile.filter(card => card.isDamaged).length;
    // Spread the damaged ones evenly through it.
    const damagedBefore = (index: number) => Math.floor(index * damaged / pile.length);
    return [...hand, ...pile.map((card, index) => ({ card, isDamaged: damagedBefore(index + 1) > damagedBefore(index), unseen: true }))];
}

const getCards = (system: SystemState, role: CrewRoleName): CardType[] => getKnownCards(system, role).map(({ card }) => card.type);

const getDecks = (ship: Ship) => Object.fromEntries(ship.engineerState.systems.map(tile => [tile.system, getCards(tile.systemState, 'engineer')])) as Record<ShipSystem, UntargetedCardType[]>;

/** The one effect on its own system that each station's screen shows. Only the engineer sees the rest. */
const ownEffects: Partial<Record<CrewRoleName, SystemEffectType>> = { helm: 'momentum', science: 'insight' };

function getShownEffects(role: CrewRoleName, system: SystemState) {
    return role === 'engineer' ? [...system.getEffects()] : system.getEffects().filter(effect => effect.type === ownEffects[role]);
}

/** The weak points on another ship that a station's screen shows: science only sees one on the system it's scanning. */
function getShownWeakPoints(real: Ship, role: CrewRoleName, target: GameObject): [ShipSystem, WeakPointInfo][] {
    if (role === 'tactical') {
        return [...real.tacticalState.subTargetsByTarget.get(target.id)?.subTargets ?? []].flatMap(({ system, weakPoint }) => weakPoint ? [[system, weakPoint]] : []);
    }

    const scanned = real.scienceState.getScannedSystemTarget();
    const { weakPoint } = real.scienceState;
    return role === 'science' && scanned?.ship === target && weakPoint ? [[scanned.system, weakPoint]] : [];
}

function addEffect(system: SystemState, type: SystemEffectType, level: number, progress: { startTime: number; endTime: number } | null) {
    const tile = system.getShip().engineerState.systems.find(candidate => candidate.system === system.system)!;
    if (isLeveledSystemEffectType(type) || !tile.hasEffect(type)) {
        tile.addEffect(type, level);
    }

    const effect = tile.effects.find(candidate => candidate.type === type);
    if (effect) {
        effect.progress = progress && new CooldownState(progress.startTime, progress.endTime);
    }
}

/** Make a mock system, built with the same cards as a real one, match it: the same hand, and the same condition of every card, power and effects. */
function copySystem(cards: readonly KnownCard[], from: SystemState, to: SystemState, effects: ReturnType<typeof getShownEffects>) {
    const copies = [...to.deck];

    copies.forEach((copy, index) => {
        const { card, unseen } = cards[index];
        (copy as { id: number }).id = card.id;
        if (!unseen && (card.hasTrait('critical') || card.hasTrait('stabilised'))) {
            copy.addTrait('stabilised', ExtraTraitType.Normal);
        }
    });

    // Damaging a stabilised card is what makes it critical.
    const damaged = new Set(copies.filter((_, index) => cards[index].isDamaged));
    to['damageSpecificCards'](card => damaged.has(card));

    // That can have had effects of its own, which the real system will be showing if it still has them.
    const tile = to.getShip().engineerState.systems.find(candidate => candidate.system === to.system)!;
    tile.clearEffects();
    for (const { type, level, progress } of effects) {
        addEffect(to, type, level, progress);
    }
    to.adjustPowerLevel(from.powerLevel - to.powerLevel);

    copies.forEach((copy, index) => {
        copyCard(cards[index].card, copy);
        if (cards[index].unseen) {
            copy.extraTraits.delete('critical');
            copy.extraTraits.delete('stabilised');
        }
    });
    to.hand.push(...to.deck.splice(0, from.hand.length));
}

function copyCard(from: CardState, to: CardState) {
    to.modifiers.clear();
    for (const [parameter, adjustment] of from.modifiers) {
        to.modifiers.set(parameter, adjustment);
    }
    to.extraTraits.clear();
    for (const [trait, removal] of from.extraTraits) {
        to.extraTraits.set(trait, removal);
    }
}

function copySlot(from: WeaponSlotState, to: WeaponSlotState, now: number) {
    if (!from.card) {
        return;
    }

    to.insertCard(from.card.cloneCard(), now);
    to.modifiers.clear();
    for (const [parameter, adjustment] of from.modifiers) {
        to.modifiers.set(parameter, adjustment);
    }
    to.modified = from.modified;
    to.charge = from.charge;
    to.hasBeenFullyCharged = from.hasBeenFullyCharged;
    to.expendedCharge = from.expendedCharge;
    to.decayDuration = from.decayDuration;
    to.decay = from.decay && new CooldownState(from.decay.startTime, from.decay.endTime);
    to.activeTargetId = from.activeTargetId;
    to.aim = from.aim && new CooldownState(from.aim.startTime, from.aim.endTime);
    to.aimedShot = from.aimedShot;
}
