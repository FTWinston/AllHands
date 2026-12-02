import { WeaponTrait } from 'common-data/features/cards/types/CardTrait';
import { blastDamagePercent, blastRadius, corruptingCardCount, irradiationDamagePerTick, sappingPowerLoss, suppressingAccuracyLoss } from 'common-data/features/cards/utils/weaponTraitStats';
import { ShipSystem } from 'common-data/features/ships/types/ShipSystem';
import { Damage } from 'common-data/features/space/types/Damage';
import { RelationshipType } from 'common-data/features/space/types/RelationshipType';
import { playerShipSetup } from 'engine/campaign/playerShipSetup';
import { createShipSetup } from 'engine/campaign/shipDesigns';
import { AiShip } from 'engine/state/AiShip';
import { CardState } from 'engine/state/CardState';
import { PlayerShip } from 'engine/state/PlayerShip';
import { Ship } from 'engine/state/Ship';
import { setupGameRoom } from 'engine/testUtils';
import { describe, expect, it, vi } from 'vitest';
import { glitchDamage, irradiatedDuration, irradiatedInterval, sappedDuration, hackedDuration, suppressedDuration } from './weaponTraits.shared';

const rooms = setupGameRoom();

function createWorld() {
    const state = rooms.createState();
    state.initFactions([{ id: 'player' }], 'player');
    state.factionRegistry.setEncounterFactions([{ id: 'raiders', relations: { player: RelationshipType.Hostile } }]);

    const target = new PlayerShip(state, playerShipSetup);
    state.add(target);
    target.startEncounter();

    const addShip = (x: number) => {
        const other = new AiShip(state, createShipSetup('waterModule', 'raiders', { x, y: 0, angle: 0 }));
        state.add(other);
        return other;
    };

    const tile = (system: ShipSystem) => target.engineerState.systems.find(candidate => candidate.system === system)!;

    /** A hit that does no damage of its own, so only its traits do anything. */
    const hit = (system: ShipSystem, ...traits: WeaponTrait[]) => target.damage({ amount: 0, traits, targetSystem: system });

    /** Moves the game clock on, and lets effects run out or tick. */
    const wait = (time: number) => {
        state.currentTime += time;
        state.tick(0);
    };

    return { state, target, addShip, tile, hit, wait };
}

describe('the sapping weapon trait', () => {
    it('takes power from the system hit for a while, and another hit starts that time over without taking more', () => {
        const { target, tile, hit, wait } = createWorld();
        expect(sappingPowerLoss).toBe(1);
        expect(sappedDuration).toBe(8_000);
        const power = target.helmState.powerLevel;

        hit('helm', 'sapping');
        expect(tile('helm').getEffectLevel('sapped')).toBe(sappingPowerLoss);
        expect(target.helmState.powerLevel).toBe(power - sappingPowerLoss);

        wait(sappedDuration - 1);
        hit('helm', 'sapping');
        expect(target.helmState.powerLevel).toBe(power - sappingPowerLoss);

        wait(sappedDuration - 1);
        expect(target.helmState.powerLevel).toBe(power - sappingPowerLoss);

        wait(1);
        expect(tile('helm').hasEffect('sapped')).toBe(false);
        expect(target.helmState.powerLevel).toBe(power);
    });
});

describe('the irradiating weapon trait', () => {
    it('damages the system hit every 2 seconds for 8 seconds', () => {
        const { target, tile, hit, wait } = createWorld();
        expect(irradiationDamagePerTick).toBe(1);
        expect(irradiatedInterval).toBe(2_000);
        expect(irradiatedDuration).toBe(8_000);
        const health = target.tacticalState.health;

        hit('tactical', 'irradiating');
        expect(tile('tactical').getEffectLevel('irradiated')).toBe(irradiationDamagePerTick);
        expect(target.tacticalState.health).toBe(health);

        wait(irradiatedInterval);
        expect(target.tacticalState.health).toBe(health - 1);

        wait(irradiatedInterval);
        wait(irradiatedInterval);
        expect(target.tacticalState.health).toBe(health - 3);

        wait(irradiatedInterval);
        expect(tile('tactical').hasEffect('irradiated')).toBe(false);

        const healthAfter = target.tacticalState.health;
        wait(irradiatedInterval * 2);
        expect(target.tacticalState.health).toBe(healthAfter);
    });
});

describe('the hacking weapon trait', () => {
    it('makes every card in the crew system\'s hand unplayable, and any it draws, for a while', () => {
        const { target, tile, hit, wait } = createWorld();
        expect(hackedDuration).toBe(4_000);
        const helm = target.helmState;
        expect(helm.hand.length).toBeGreaterThan(0);

        hit('helm', 'hacking');
        expect(tile('helm').hasEffect('hacked')).toBe(true);
        expect(helm.hand.every(card => card.hasTrait('unplayable'))).toBe(true);

        const [card] = helm.hand;
        expect(helm.playCard(card.id, card.type, 'location', '')).toBeNull();

        helm.drawFromTop();
        expect(helm.hand.every(card => card.hasTrait('unplayable'))).toBe(true);

        wait(hackedDuration);
        expect(tile('helm').hasEffect('hacked')).toBe(false);
        expect(helm.hand.some(card => card.hasTrait('unplayable'))).toBe(false);
    });

    it('does nothing to a system that doesn\'t play cards by choice', () => {
        const { tile, hit } = createWorld();

        hit('hull', 'hacking');
        expect(tile('hull').hasEffect('hacked')).toBe(false);
    });
});

describe('the glitching weapon trait', () => {
    it('puts a Glitch card in the crew system\'s hand, which damages that system when played, and is used up', () => {
        const { target, hit } = createWorld();
        expect(glitchDamage).toBe(2);
        const engineer = target.engineerState;

        hit('engineer', 'glitching');
        const glitch = engineer.hand.find(card => card.type === 'glitchEngineer')!;
        expect(glitch).toBeDefined();
        expect(glitch.hasTrait('priority')).toBe(true);
        expect(engineer.discardCard(glitch.id)).toBe(false);

        const health = engineer.health;
        expect(engineer.playCard(glitch.id, 'glitchEngineer', 'no-target', '')).not.toBeNull();
        expect(engineer.health).toBe(health - glitchDamage);
        expect(engineer.hand).not.toContain(glitch);
        expect(engineer.deck).not.toContain(glitch);
    });

    it('makes room for it in a full hand', () => {
        const { target, hit } = createWorld();
        const science = target.scienceState;
        while (science.hand.length < science.maxHandSize) {
            science.addCardToHand(new CardState(target.getCardId(), 'jam'));
        }

        hit('science', 'glitching');
        expect(science.hand.length).toBe(science.maxHandSize);
        expect(science.hand.some(card => card.type === 'glitchScience')).toBe(true);
    });

    it('does nothing to a system without a hand of its own', () => {
        const { target, hit } = createWorld();

        hit('hull', 'glitching');
        expect(target.hullState.hand.some(card => card.type.startsWith('glitch'))).toBe(false);
    });
});

describe('the blast weapon trait', () => {
    it('hits every other ship close to the one hit, apart from the ship that fired, with half the damage', () => {
        const { target, addShip } = createWorld();
        expect(blastRadius).toBe(4);
        expect(blastDamagePercent).toBe(50);

        const shooter = addShip(2);
        const near = addShip(blastRadius - 1);
        const far = addShip(blastRadius + 1);

        const hitsOn = (ship: Ship) => {
            const hits: Damage[] = [];
            ship.hitReceived.addListener('test', ({ damage }) => hits.push({ ...damage }));
            return hits;
        };
        const shooterHits = hitsOn(shooter);
        const nearHits = hitsOn(near);
        const farHits = hitsOn(far);

        target.damage({ amount: 40, traits: ['torpedoWeapon', 'blast'], targetSystem: 'helm', sourceId: shooter.id });

        // Shields tuned against torpedoes still reduce the blast, but it doesn't spread again.
        expect(nearHits).toEqual([expect.objectContaining({ amount: 20, traits: ['torpedoWeapon'], sourceId: shooter.id })]);
        expect(farHits).toEqual([]);
        expect(shooterHits).toEqual([]);
    });
});

describe('the phasing and overloading weapon traits', () => {
    it('let more of a hit past the shields, and drain them more, as the hit is taken', () => {
        const { state } = createWorld();

        // Each hit is on a ship of its own, with full shields.
        const passedThrough = (...traits: WeaponTrait[]) => {
            const target = new PlayerShip(state, playerShipSetup);
            state.add(target);
            target.startEncounter();
            const shield = target.hullState.shield;
            const damage = target.hullState.damageShields({ amount: 40, traits, targetSystem: 'hull' });
            return { damage, drain: shield - target.hullState.shield };
        };

        const plain = passedThrough();
        expect(plain.drain).toBeGreaterThan(0);
        expect(passedThrough('phasing').damage).toBeGreaterThan(plain.damage);
        expect(passedThrough('overloading').drain).toBeGreaterThan(plain.drain);
    });
});

describe('the suppressing weapon trait', () => {
    it('makes the ship hit less accurate for a moment, wherever the hit lands, and another hit starts that time over', () => {
        const { target, tile, hit, wait } = createWorld();
        expect(suppressingAccuracyLoss).toBe(15);
        expect(suppressedDuration).toBe(3_000);
        const accuracy = target.helmState.weaponAccuracyModifier;

        hit('hull', 'suppressing');
        expect(tile('tactical').hasEffect('suppressed')).toBe(true);
        expect(target.helmState.weaponAccuracyModifier).toBe(accuracy - suppressingAccuracyLoss);

        wait(suppressedDuration - 1);
        hit('engineer', 'suppressing');
        expect(target.helmState.weaponAccuracyModifier).toBe(accuracy - suppressingAccuracyLoss);

        wait(suppressedDuration);
        expect(tile('tactical').hasEffect('suppressed')).toBe(false);
        expect(target.helmState.weaponAccuracyModifier).toBe(accuracy);
    });
});

describe('the telemetry weapon trait', () => {
    it('shows the system hit to the science of the ship that fired, as a scan would', () => {
        const { target, addShip } = createWorld();
        const shooter = addShip(5);

        target.damage({ amount: 0, traits: ['telemetry'], targetSystem: 'helm', sourceId: shooter.id });

        expect(shooter.scienceState.getScannedSystemTarget()).toEqual({ ship: target, system: 'helm' });
    });

    it("leaves science alone if it's scanning something already", () => {
        const { target, addShip } = createWorld();
        const shooter = addShip(5);
        shooter.scienceState.subscribeToSystem(target, 'engineer');

        target.damage({ amount: 0, traits: ['telemetry'], targetSystem: 'helm', sourceId: shooter.id });

        expect(shooter.scienceState.getScannedSystemTarget()).toEqual({ ship: target, system: 'engineer' });
    });
});

describe('the scrambling weapon trait', () => {
    it('shuffles the deck of the system hit', () => {
        const { state, target, hit } = createWorld();
        const shuffle = vi.spyOn(state.random, 'shuffle');

        hit('tactical', 'scrambling');

        expect(shuffle).toHaveBeenCalledWith(target.tacticalState.deck);
    });
});

describe('the corrupting weapon trait', () => {
    it('makes the next cards the system hit would draw unstable, so they shuffle back into its deck once played', () => {
        const { target, hit } = createWorld();
        expect(corruptingCardCount).toBe(2);
        const deck = [...target.helmState.deck];
        expect(deck.length).toBeGreaterThan(corruptingCardCount);

        hit('helm', 'corrupting');

        expect(deck.map(card => card.hasTrait('unstable'))).toEqual(deck.map((_card, index) => index < corruptingCardCount));
    });
});
