import { countMatchingParts, type DeflectorWeakness } from 'common-data/features/cards/utils/deflectorWeakness';
import { playerShips } from 'common-data/features/ships/utils/playerShips';
import { RelationshipType } from 'common-data/features/space/types/RelationshipType';
import { weakPointFormingDuration, weakPointOpenDuration } from 'content/systems/science/effects/scienceEffects.shared';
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
    /** A scan card played on a system that's already being scanned, which finds its vulnerability. */
    const find = reveal;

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

    /** Lets time pass for the target's effects, without anyone doing anything meanwhile. */
    const wait = (ms: number) => {
        state.currentTime += ms;
        target.engineerState.update(state.currentTime);
    };
    /** Fires a deflector that opens the system being scanned, and waits for the weak point to open. */
    const open = (parts: DeflectorParts) => {
        fire(parts);
        wait(weakPointFormingDuration);
    };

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
        // No more than the weapon costs, as that would add to its damage.
        (tactical as { powerLevel: number }).powerLevel = slot.getParameter('cost');
        const fired = tactical.playWeapon(slot, type, `${target.id}${aim}`);

        target.hitReceived.removeListener('test');
        slot.clear();
        vi.restoreAllMocks();
        return { fired: fired !== null, amounts: damage.map(({ amount }) => amount), systems: damage.map(({ targetSystem }) => targetSystem) };
    };

    return { state, ship, target, other, science, tactical, reveal, find, weakness, matching, fire, wait, open, weakPoint, shoot };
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

    it('gains no more Insight when it has been found already, and a card with nothing else to do is refused', () => {
        const { science, reveal, find } = createWorld();
        reveal('helm');
        find('helm');
        const { insight } = science;

        expect(find('helm')).toBe(false);
        // Inverted Pulse Scan still draws cards.
        expect(find('helm', 'invertedPulseScan')).toBe(true);

        expect(science.insight).toBe(insight);
    });

    it('can name any part but those that an empty slot gives', () => {
        const { science, target } = createWorld();
        const seen = new Set<string>();
        science.subscribeToSystem(target, 'helm');
        for (let i = 0; i < 1000; i++) {
            science.findVulnerability(target, 'helm');
            seen.add(science.identifiedVulnerability!);
            target.startWeakPoint('helm', 25);
            target.engineerState.getTile('helm').removeEffect('weakPointForming', 'expired');
            target.hitWeakPoint('helm', weaponDamage);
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

    it('finds the same as anyone else who looks, until someone uses it up', () => {
        const { ship, science, other, target, reveal, find, matching, open, shoot } = createWorld();
        // The other ship's science looks at the same system.
        other.updateKnownObjects(0);
        const otherScience = other.scienceState;
        otherScience.subscribeToSystem(target, 'helm');
        reveal('helm');
        find('helm');
        expect(otherScience.canFindVulnerability).toBe(true);
        expect(otherScience.identifiedVulnerability).toBeNull();

        otherScience.findVulnerability(target, 'helm');
        expect(otherScience.identifiedVulnerability).toBe(science.identifiedVulnerability);

        open(matching(3));
        // Everyone's tactical and science can see the weak point, except those of the ship it's on.
        expect(other.tacticalState.subTargetsByTarget.get(target.id)!.subTargets.find(({ id }) => id === 'helm:weakPoint')!.weakPoint).toMatchObject({ damageBonus: 100, isOpen: true });
        expect(otherScience.weakPoint).toMatchObject({ damageBonus: 100, isOpen: true });
        expect(target.tacticalState.subTargetsByTarget.get(target.id)).toBeUndefined();
        expect(ship.getWeakPoint('helm')).toBeNull();

        shoot(':helm:weakPoint');
        for (const each of [science, otherScience]) {
            expect(each.weakPoint).toBeNull();
            expect(each.identifiedVulnerability).toBeNull();
            expect(each.canFindVulnerability).toBe(true);
        }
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
        const { science, reveal, find, matching, open, weakPoint, shoot } = createWorld();
        reveal('helm');
        find('helm');
        const parts = matching(count);
        // Antiproton would raise the damage done by itself, but only as the system takes it, after what's measured here.
        open(parts);

        expect(weakPoint('helm')).toMatchObject({ system: 'helm', weakPoint: { damageBonus: bonus, isOpen: true } });
        expect(science.weakPoint!.damageBonus).toBe(bonus);

        expect(shoot(':helm:weakPoint')).toEqual({ fired: true, amounts: [weaponDamage * (1 + bonus / 100)], systems: ['helm'] });

        // It's used up, and there's another to find.
        expect(weakPoint('helm')).toBeUndefined();
        expect(science.identifiedVulnerability).toBeNull();
        expect(science.weakPoint).toBeNull();
        expect(science.canFindVulnerability).toBe(true);
        expect(shoot(':helm:weakPoint').fired).toBe(false);
        expect(shoot().amounts).toEqual([weaponDamage]);
    });

    it('takes a while to form, when it can be seen but not hit', () => {
        const { state, science, target, reveal, find, matching, fire, wait, weakPoint, shoot } = createWorld();
        const start = state.currentTime;
        reveal('helm');
        find('helm');
        fire(matching(3));

        const effects = () => [...target.engineerState.getTile('helm').effects].map(({ type, level }) => ({ type, level })).filter(({ type }) => type.startsWith('weakPoint'));
        for (const shown of [weakPoint('helm')!.weakPoint, science.weakPoint, target.getWeakPoint('helm')]) {
            expect(shown).toMatchObject({ damageBonus: 100, isOpen: false, progress: { endTime: start + weakPointFormingDuration } });
        }
        expect(effects()).toEqual([{ type: 'weakPointForming', level: 100 }]);
        expect(shoot(':helm:weakPoint').fired).toBe(false);

        wait(weakPointFormingDuration - 1);
        expect(shoot(':helm:weakPoint').fired).toBe(false);

        wait(1);
        for (const shown of [weakPoint('helm')!.weakPoint, science.weakPoint, target.getWeakPoint('helm')]) {
            expect(shown).toMatchObject({ damageBonus: 100, isOpen: true, progress: { endTime: start + weakPointFormingDuration + weakPointOpenDuration } });
        }
        expect(effects()).toEqual([{ type: 'weakPoint', level: 100 }]);
        expect(shoot(':helm:weakPoint').amounts).toEqual([weaponDamage * 2]);
        expect(target.getWeakPoint('helm')).toBeNull();
    });

    it('closes if nothing hits it in time, but can be opened again with what science found', () => {
        const { science, reveal, find, matching, open, wait, weakPoint, shoot } = createWorld();
        reveal('helm');
        find('helm');
        const found = science.identifiedVulnerability;
        open(matching(3));

        wait(weakPointOpenDuration - 1);
        expect(weakPoint('helm')).toBeDefined();
        wait(1);

        expect(weakPoint('helm')).toBeUndefined();
        expect(science.weakPoint).toBeNull();
        expect(shoot(':helm:weakPoint').fired).toBe(false);
        expect(science.identifiedVulnerability).toBe(found);
        expect(science.canFindVulnerability).toBe(false);

        open(matching(1));
        expect(shoot(':helm:weakPoint').amounts).toEqual([weaponDamage * 1.25]);
    });

    it('gives nothing to a shot that arrives once it has closed', () => {
        const { target, reveal, find, matching, open, wait } = createWorld();
        reveal('helm');
        find('helm');
        open(matching(3));
        wait(weakPointOpenDuration);

        expect(target.hitWeakPoint('helm', weaponDamage)).toBe(weaponDamage);
    });

    it('is seen by a ship that only comes across the target once it\'s there', () => {
        const { state, other, target, reveal, find, matching, open } = createWorld();
        reveal('helm');
        find('helm');
        const isShown = () => other.tacticalState.subTargetsByTarget.get(target.id)?.subTargets.some(({ id }) => id === 'helm:weakPoint') ?? false;

        open(matching(3));
        expect(isShown()).toBe(false);
        other.updateKnownObjects(state.currentTime);
        expect(isShown()).toBe(true);
    });

    it('takes at least one matching part', () => {
        const { science, reveal, find, matching, fire, weakPoint } = createWorld();
        reveal('helm');
        find('helm');
        fire(matching(0));

        expect(weakPoint('helm')).toBeUndefined();
        expect(science.weakPoint).toBeNull();
        expect(science.identifiedVulnerability).not.toBeNull();
    });

    it('is raised by a better match, but not lowered by a worse one, or given any longer by either', () => {
        const { state, science, reveal, find, matching, fire, wait, weakPoint } = createWorld();
        const start = state.currentTime;
        reveal('helm');
        find('helm');

        fire(matching(1));
        const { progress } = weakPoint('helm')!.weakPoint!;
        wait(1000);
        fire(matching(2));
        expect(weakPoint('helm')!.weakPoint).toMatchObject({ damageBonus: 50, isOpen: false, progress: { startTime: progress!.startTime, endTime: progress!.endTime } });
        wait(weakPointFormingDuration - 1000);
        fire(matching(1));
        expect(weakPoint('helm')!.weakPoint!.damageBonus).toBe(50);
        fire(matching(3));
        expect(weakPoint('helm')!.weakPoint!.damageBonus).toBe(100);
        expect(science.weakPoint).toMatchObject({ damageBonus: 100, isOpen: true, progress: { endTime: start + weakPointFormingDuration + weakPointOpenDuration } });
    });

    it('is kept by a shot that misses, or that\'s aimed elsewhere', () => {
        const { reveal, find, matching, open, weakPoint, shoot } = createWorld();
        reveal('helm');
        find('helm');
        open(matching(3));

        expect(shoot(':helm:weakPoint', false)).toMatchObject({ fired: true, amounts: [] });
        expect(shoot(':helm').amounts).toEqual([weaponDamage]);
        expect(shoot().amounts).toEqual([weaponDamage]);

        expect(weakPoint('helm')!.weakPoint!.damageBonus).toBe(100);
    });

    it('can only be hit from off its own side', () => {
        const { state, target, reveal, find, matching, open, shoot } = createWorld();
        reveal('helm');
        find('helm');
        open(matching(3));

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

            expect(weakPoint('helm')!.weakPoint!.damageBonus).toBe(100);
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
            expect(weakPoint('helm')!.weakPoint!.damageBonus).toBe(100);
        });

        it('only opens a ship that a Field would have been left around', () => {
            const { target, other, fire, weakPoint } = createInverted('Beam');
            const parts = { modifier: 'Inverted', substance: 'Polaron', delivery: 'Field' } as const;

            fire(parts, other);
            expect(weakPoint('helm')).toBeUndefined();

            fire(parts, target);
            expect(weakPoint('helm')!.weakPoint!.damageBonus).toBe(50);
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

        expect(weakPoint('helm')!.weakPoint!.damageBonus).toBeGreaterThanOrEqual(50);
    });
});

describe('Closing a weak point on the ship it\'s on', () => {
    /** A world where helm has another negative effect on it, then a weak point: still forming, or open. */
    function createWithWeakPoint(isOpen: boolean) {
        const world = createWorld();
        world.reveal('helm');
        world.find('helm');
        const { target, matching, fire, open, weakPoint, science } = world;
        const tile = target.engineerState.getTile('helm');
        tile.addEffect('chronitonSaturation');
        (isOpen ? open : fire)(matching(3));

        const play = (type: CardType) => {
            const card = new CardState(target.getCardId(), type);
            target.engineerState.addCardToHand(card);
            target.engineerState.adjustPowerLevel(5);
            return target.engineerState.playCard(card.id, type, 'system', 'helm') !== null;
        };
        return { ...world, tile, play, isShown: () => weakPoint('helm') !== undefined && science.weakPoint !== null };
    }

    it.each([['forming', false], ['open', true]])('can be done with Purge while it\'s %s, which takes it before any other effect', (_, isOpen) => {
        const { tile, play, isShown, wait, science, target } = createWithWeakPoint(isOpen);
        const found = science.identifiedVulnerability;
        expect(isShown()).toBe(true);

        expect(play('purge')).toBe(true);
        expect(isShown()).toBe(false);
        expect(target.getWeakPoint('helm')).toBeNull();
        expect(tile.hasEffect('chronitonSaturation')).toBe(true);

        // It doesn't open anyway, and what science found still holds.
        wait(weakPointFormingDuration);
        expect(isShown()).toBe(false);
        expect(science.identifiedVulnerability).toBe(found);

        expect(play('purge')).toBe(true);
        expect(tile.hasEffect('chronitonSaturation')).toBe(false);
    });

    it('can\'t be done by moving it to another system', () => {
        const { tile, play, isShown, target } = createWithWeakPoint(true);
        expect(play('groundOut')).toBe(true);

        expect(tile.hasEffect('chronitonSaturation')).toBe(false);
        expect(target.engineerState.getTile('hull').hasEffect('chronitonSaturation')).toBe(true);
        expect(isShown()).toBe(true);
    });

    it('happens as the encounter ends', () => {
        const { target, isShown, wait } = createWithWeakPoint(false);
        target.cleanupAfterEncounter();
        wait(weakPointFormingDuration);

        expect(isShown()).toBe(false);
        expect(target.getWeakPoint('helm')).toBeNull();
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

    it('has a scan that can be played on 1 power, as Quiet Running has science running quiet', async () => {
        const { cardDefinitions } = await import('common-data/features/cards/utils/cardDefinitions');
        const scans = playerShips.standard.science.cards.filter(type => cardDefinitions[type].targetType === 'scan');

        expect(scans.some(type => cardDefinitions[type].parameters.cost === 1)).toBe(true);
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
