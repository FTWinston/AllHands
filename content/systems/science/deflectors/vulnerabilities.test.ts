import { countMatchingParts, type DeflectorWeakness } from 'common-data/features/cards/utils/deflectorWeakness';
import { playerShips } from 'common-data/features/ships/utils/playerShips';
import { RelationshipType } from 'common-data/features/space/types/RelationshipType';
import { AiShip } from 'engine/state/AiShip';
import { CardState } from 'engine/state/CardState';
import { MotionKeyframe } from 'engine/state/MotionKeyframe';
import { setupGameRoom, shipSetup } from 'engine/testUtils';
import { describe, expect, it, vi } from 'vitest';
import { applyDeflector } from './applyDeflector.engine';
import { deflectorBurstRadius, type DeflectorParts } from './deflectorParts.shared';
import type { CardType, EnemyTargetedCardType, WeaponSlotTargetedCardType } from 'common-data/features/cards/utils/cardDefinitions';
import type { CrewRoleName } from 'common-data/features/ships/types/CrewRole';
import type { Damage } from 'common-data/features/space/types/Damage';

const rooms = setupGameRoom();

const weaponDamage = 20;

function createWorld() {
    const state = rooms.createState();
    state.initFactions([
        { id: 'player' },
        { id: 'raiders', relations: { player: RelationshipType.Hostile } },
    ], 'player');

    const createShip = (faction: string, x: number, y: number) => {
        const setup = { ...shipSetup(faction, x, y), goal: { type: 'search-and-destroy' as const }, skill: 1 };
        setup.science = { ...setup.science, cards: ['passiveScan', 'passiveScan'], initialHandSize: 0 };
        // Enough shields to last through a few hits.
        setup.hull = { ...setup.hull, cards: Array(10).fill('hullShieldEmitter') };
        const ship = new AiShip(state, setup);
        state.add(ship);
        return ship;
    };

    const ship = createShip('player', 0, 0);
    // Ahead of the ship and facing away from it, so that its engines are towards it.
    const target = createShip('raiders', 5, 0);
    const other = createShip('raiders', 0, 5);
    ship.updateKnownObjects(0);

    const { scienceState: science, tacticalState: tactical } = ship;
    science.adjustPowerLevel(5);

    const playScan = (type: CardType, targetId: string) => {
        const card = new CardState(ship.getCardId(), type);
        science.addCardToHand(card);
        const played = science.playCard(card.id, type, 'scan', targetId) !== null;
        science.discardCard(card.id);
        return played;
    };
    const reveal = (system: CrewRoleName, type: CardType = 'passiveScan', on = target) => playScan(type, `target/${on.id}/${on.getCrewSystem(system).scannedSystemIndex}`);
    const find = (system: CrewRoleName, type: CardType = 'passiveScan', on = target) => playScan(type, `vuln/${on.id}/${system}`);

    /** What science's screen says to use. */
    const weakness = (): DeflectorWeakness => {
        const [, modifier, substance, delivery] = /^deflector([A-Z][a-z]+)([A-Z][a-z]+)([A-Z][a-z]+)$/.exec(science.identifiedVulnerability!)!;
        return { modifier, substance, delivery } as DeflectorWeakness;
    };
    /** Parts for a deflector that matches that many of the weakness's parts: never by the slots' defaults. */
    const matching = (count: 0 | 1 | 2 | 3): DeflectorParts => {
        const { modifier, substance, delivery } = weakness();
        return {
            modifier: count > 0 ? modifier : 'Modulated',
            substance: count > 1 ? substance : 'Graviton',
            delivery: count > 2 ? delivery : delivery === 'Pulse' ? 'Beam' : 'Pulse',
        };
    };
    const fire = (parts: DeflectorParts, at = target) => applyDeflector(state, ship, at, parts);

    const weakPoint = (system: CrewRoleName, on = target) => tactical.subTargetsByTarget.get(on.id)?.subTargets.find(subTarget => subTarget.id === `${system}:weakPoint`);

    /** Fires a laser cannon at the target, always hitting it or always missing, and returns how much damage arrived. */
    const shoot = (aim = '', hits = true) => {
        vi.spyOn(state.random, 'getBoolean').mockReturnValue(hits);
        const damage: Damage[] = [];
        target.hitReceived.addListener('test', hit => damage.push(hit.damage));

        const slot = tactical.slots[0];
        const type: WeaponSlotTargetedCardType = 'laserCannon';
        slot.insertCard(new CardState(ship.getCardId(), type), state.currentTime);
        slot.adjustParameter('damage', weaponDamage - slot.getParameter('damage'));
        slot.charge = slot.getParameter('totalCharge');
        slot.hasBeenFullyCharged = true;
        const fired = tactical.playWeapon(slot, type, `${target.id}${aim}`);

        target.hitReceived.removeListener('test');
        slot.clear();
        vi.restoreAllMocks();
        return { fired: fired !== null, amounts: damage.map(({ amount }) => amount), systems: damage.map(({ targetSystem }) => targetSystem) };
    };

    return { state, ship, target, other, science, tactical, reveal, find, weakness, matching, fire, weakPoint, shoot };
}

describe('Finding a vulnerability', () => {
    it('is the same for that system however often it\'s looked at, and is only shown while scanning it', () => {
        const { science, reveal, find } = createWorld();
        reveal('helm');
        expect(science.canFindVulnerability).toBe(true);
        expect(find('helm')).toBe(true);
        const found = science.identifiedVulnerability;
        expect(found).not.toBeNull();
        expect(science.canFindVulnerability).toBe(false);

        reveal('tactical');
        expect(science.identifiedVulnerability).toBeNull();
        expect(science.canFindVulnerability).toBe(true);

        reveal('helm');
        expect(science.identifiedVulnerability).toBe(found);

        science.closeScan();
        expect(science.identifiedVulnerability).toBeNull();
        expect(science.canFindVulnerability).toBe(false);
    });

    it('is refused when it has been found already, and does nothing', () => {
        const { science, reveal, find } = createWorld();
        reveal('helm');
        find('helm');
        const { insight } = science;

        expect(find('helm', 'invertedPulseScan')).toBe(false);
        // Coherent Beam Scan finds it as it reveals the system, so only gains Insight for revealing it.
        expect(reveal('helm', 'coherentBeamScan')).toBe(true);

        expect(science.insight).toBe(insight + 1);
    });

    it('can name any part but those that an empty slot gives', () => {
        const { science, target } = createWorld();
        const seen = new Set<string>();
        science.subscribeToSystem(target, 'helm');
        for (let i = 0; i < 1000; i++) {
            science.findVulnerability(target, 'helm');
            seen.add(science.identifiedVulnerability!);
            science.vulnerabilityUsed(target.id, 'helm');
        }

        expect(seen.size).toBe(36);
        expect([...seen].filter(type => /Modulated|Graviton|Field/.test(type))).toEqual([]);
    });

    it('finds nothing on a ship that has none', () => {
        const { science, target, reveal, find } = createWorld();
        target.hasVulnerabilities = false;

        expect(reveal('helm', 'coherentBeamScan')).toBe(true);
        expect(find('helm')).toBe(false);

        expect(science.identifiedVulnerability).toBeNull();
        expect(science.canFindVulnerability).toBe(false);
        expect(science.insight).toBe(1);
    });

    it('is forgotten with its ship', () => {
        const { science, target, reveal, find } = createWorld();
        reveal('helm');
        find('helm');

        science.forgetShip(target.id);

        expect(science.identifiedVulnerability).toBeNull();
        science.subscribeToSystem(target, 'helm');
        expect(science.canFindVulnerability).toBe(true);
    });
});

describe('Opening a weak point', () => {
    it.each([[1, 25], [2, 50], [3, 100]] as const)('with %i matching parts gives the next shot to hit it more damage: by %i percent', (count, bonus) => {
        const { science, reveal, find, matching, fire, weakPoint, shoot } = createWorld();
        reveal('helm');
        find('helm');
        const parts = matching(count);
        // Antiproton would raise the damage done by itself, but only as the system takes it, after what's measured here.
        fire(parts);

        expect(weakPoint('helm')).toMatchObject({ system: 'helm', damageBonus: bonus });
        expect(science.weakPointBonus).toBe(bonus);

        expect(shoot(':helm:weakPoint')).toEqual({ fired: true, amounts: [weaponDamage * (1 + bonus / 100)], systems: ['helm'] });

        // It's used up, and there's another to find.
        expect(weakPoint('helm')).toBeUndefined();
        expect(science.identifiedVulnerability).toBeNull();
        expect(science.weakPointBonus).toBe(0);
        expect(science.canFindVulnerability).toBe(true);
        expect(shoot(':helm:weakPoint').fired).toBe(false);
        expect(shoot().amounts).toEqual([weaponDamage]);
    });

    it('takes at least one matching part', () => {
        const { science, reveal, find, matching, fire, weakPoint } = createWorld();
        reveal('helm');
        find('helm');
        fire(matching(0));

        expect(weakPoint('helm')).toBeUndefined();
        expect(science.weakPointBonus).toBe(0);
        expect(science.identifiedVulnerability).not.toBeNull();
    });

    it('is raised by a better match, but not lowered by a worse one', () => {
        const { science, reveal, find, matching, fire, weakPoint } = createWorld();
        reveal('helm');
        find('helm');

        fire(matching(2));
        expect(weakPoint('helm')!.damageBonus).toBe(50);
        fire(matching(1));
        expect(weakPoint('helm')!.damageBonus).toBe(50);
        fire(matching(3));
        expect(weakPoint('helm')!.damageBonus).toBe(100);
        expect(science.weakPointBonus).toBe(100);
    });

    it('is kept by a shot that misses, or that\'s aimed elsewhere', () => {
        const { reveal, find, matching, fire, weakPoint, shoot } = createWorld();
        reveal('helm');
        find('helm');
        fire(matching(3));

        expect(shoot(':helm:weakPoint', false)).toMatchObject({ fired: true, amounts: [] });
        expect(shoot(':helm').amounts).toEqual([weaponDamage]);
        expect(shoot().amounts).toEqual([weaponDamage]);

        expect(weakPoint('helm')!.damageBonus).toBe(100);
    });

    it('can only be hit from off its own side', () => {
        const { state, target, reveal, find, matching, fire, shoot } = createWorld();
        reveal('helm');
        find('helm');
        fire(matching(3));

        // The engines are at the stern, so out of reach once it faces the ship.
        target.setMotion(new MotionKeyframe(state.currentTime, 5, 0, Math.PI));

        expect(shoot(':helm:weakPoint').fired).toBe(false);
    });

    it('only happens to the system being scanned, on a ship that the deflector hits', () => {
        const { state, target, other, reveal, find, weakness, matching, fire, weakPoint } = createWorld();
        reveal('helm');
        find('helm');
        const full = matching(3);

        // Another ship, then out of a Burst's reach.
        fire({ ...full, delivery: 'Beam' }, other);
        target.setMotion(new MotionKeyframe(state.currentTime, deflectorBurstRadius + 1, 0, 0));
        fire({ ...full, delivery: 'Burst' });
        // A system that science isn't scanning just now.
        reveal('tactical');
        fire(full);
        expect(weakPoint('helm')).toBeUndefined();
        expect(weakPoint('tactical')).toBeUndefined();

        target.setMotion(new MotionKeyframe(state.currentTime, deflectorBurstRadius - 1, 0, 0));
        reveal('helm');
        fire({ ...weakness(), delivery: 'Burst' }, other);
        expect(weakPoint('helm')).toBeDefined();
    });

    describe('with an Inverted deflector', () => {
        /** A world where helm is weak to an Inverted Polaron deflector with a given delivery. */
        function createInverted(delivery: DeflectorWeakness['delivery']) {
            const world = createWorld();
            world.reveal('helm');
            vi.spyOn(world.state.random, 'pick').mockReturnValueOnce('Inverted').mockReturnValueOnce('Polaron').mockReturnValueOnce(delivery);
            world.science.findVulnerability(world.target, 'helm');
            vi.restoreAllMocks();
            const effects = (on: AiShip) => [...on.engineerState.systems].flatMap(tile => [...tile.effects].map(effect => effect.type));
            const moveTarget = (x: number) => world.target.setMotion(new MotionKeyframe(world.state.currentTime, x, 0, 0));
            return { ...world, effects, moveTarget };
        }

        it.each(['Beam', 'Pulse', 'Burst'] as const)('opens the ship it\'s fired at, while its %s only affects the ship firing it', (delivery) => {
            const { ship, target, fire, weakPoint, effects } = createInverted(delivery);
            fire({ modifier: 'Inverted', substance: 'Polaron', delivery });

            expect(weakPoint('helm')!.damageBonus).toBe(100);
            expect(effects(ship)).toContain('polaronCharge');
            expect(effects(target)).not.toContain('polaronCharge');
            expect(effects(target)).not.toContain('polaronBombardment');
        });

        it('only opens a ship that a Burst would have reached, whichever it\'s fired at', () => {
            const { other, fire, weakPoint, moveTarget } = createInverted('Burst');
            const parts = { modifier: 'Inverted', substance: 'Polaron', delivery: 'Burst' } as const;

            moveTarget(deflectorBurstRadius + 1);
            fire(parts);
            expect(weakPoint('helm')).toBeUndefined();

            moveTarget(deflectorBurstRadius - 1);
            fire(parts, other);
            expect(weakPoint('helm')!.damageBonus).toBe(100);
        });

        it('only opens a ship that a Field would have been left around', () => {
            const { target, other, fire, weakPoint } = createInverted('Beam');
            const parts = { modifier: 'Inverted', substance: 'Polaron', delivery: 'Field' } as const;

            fire(parts, other);
            expect(weakPoint('helm')).toBeUndefined();

            fire(parts, target);
            expect(weakPoint('helm')!.damageBonus).toBe(50);
        });

        it('doesn\'t open a ship when another is hit', () => {
            const { other, fire, weakPoint } = createInverted('Beam');
            fire({ modifier: 'Inverted', substance: 'Polaron', delivery: 'Beam' }, other);
            expect(weakPoint('helm')).toBeUndefined();
        });
    });

    it('happens when science plays the deflector\'s own card', () => {
        const { science, target, reveal, find, weakPoint, weakness } = createWorld();
        reveal('helm');
        find('helm');
        const { modifier, substance } = weakness();
        science.presetDeflector(modifier, substance, 'Pulse');
        science.adjustPowerLevel(5);
        const { id, type } = science.deflectorCard;

        expect(science.playCard(id, type as EnemyTargetedCardType, 'enemy', target.id)).not.toBeNull();

        expect(weakPoint('helm')!.damageBonus).toBeGreaterThanOrEqual(50);
    });
});

describe('The starting science deck', () => {
    it('can load every part that a vulnerability can name', async () => {
        const { cardDefinitions } = await import('common-data/features/cards/utils/cardDefinitions');
        const parts = new Set(playerShips.standard.science.cards.flatMap((type) => {
            const card = cardDefinitions[type] as Partial<Record<string, unknown>>;
            return [card.deflectorModifier, card.deflectorSubstance, card.deflectorDelivery];
        }));

        for (const part of ['Phased', 'Coherent', 'Inverted', 'Antiproton', 'Tetryon', 'Chroniton', 'Polaron', 'Beam', 'Pulse', 'Burst']) {
            expect(parts).toContain(part);
        }
    });
});

describe('countMatchingParts', () => {
    it('counts each part by itself', () => {
        const weakness: DeflectorWeakness = { modifier: 'Phased', substance: 'Tetryon', delivery: 'Burst' };
        expect(countMatchingParts(weakness, { modifier: 'Modulated', substance: 'Graviton', delivery: 'Field' })).toBe(0);
        expect(countMatchingParts(weakness, { modifier: 'Coherent', substance: 'Graviton', delivery: 'Burst' })).toBe(1);
        expect(countMatchingParts(weakness, { modifier: 'Phased', substance: 'Tetryon', delivery: 'Beam' })).toBe(2);
        expect(countMatchingParts(weakness, weakness)).toBe(3);
    });
});
