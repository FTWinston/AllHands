import { WeaponTrait } from 'common-data/features/cards/types/CardTrait';
import {
    fracturingDamageIncrease, blastDamagePercent, blastRadius, corruptingCardCount, disruptingDrawsSkipped, drainingPowerLoss, ensnaringSlowdown, irradiationDamagePerTick, joltingAccuracyLoss, markingAccuracyIncrease,
    resonatingFeedbackDamage,
} from 'common-data/features/cards/utils/weaponTraitStats';
import { ShipSystem } from 'common-data/features/ships/types/ShipSystem';
import { Damage } from 'common-data/features/space/types/Damage';
import { RelationshipType } from 'common-data/features/space/types/RelationshipType';
import { playerShipSetup } from 'engine/campaign/playerShipSetup';
import { createShipSetup } from 'engine/campaign/shipDesigns';
import { getSystemsFedBy } from 'engine/cards/reactorFeed';
import { AiShip } from 'engine/state/AiShip';
import { CardState } from 'engine/state/CardState';
import { PlayerShip } from 'engine/state/PlayerShip';
import { Ship } from 'engine/state/Ship';
import { setupGameRoom } from 'engine/testUtils';
import { describe, expect, it, vi } from 'vitest';
import { glitchDamage, irradiatedDuration, irradiatedInterval, drainedDuration, hackedDuration, joltedDuration } from './weaponTraits.shared';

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

describe('the draining weapon trait', () => {
    it('takes power from the system hit for a while, and another hit starts that time over without taking more', () => {
        const { target, tile, hit, wait } = createWorld();
        expect(drainingPowerLoss).toBe(1);
        expect(drainedDuration).toBe(8_000);
        const power = target.helmState.powerLevel;

        hit('helm', 'draining');
        expect(tile('helm').getEffectLevel('drained')).toBe(drainingPowerLoss);
        expect(target.helmState.powerLevel).toBe(power - drainingPowerLoss);

        wait(drainedDuration - 1);
        hit('helm', 'draining');
        expect(target.helmState.powerLevel).toBe(power - drainingPowerLoss);

        wait(drainedDuration - 1);
        expect(target.helmState.powerLevel).toBe(power - drainingPowerLoss);

        wait(1);
        expect(tile('helm').hasEffect('drained')).toBe(false);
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

        // The last comes just as it ends.
        wait(irradiatedInterval);
        expect(target.tacticalState.health).toBe(health - 4);
        expect(tile('tactical').hasEffect('irradiated')).toBe(false);

        wait(irradiatedInterval * 2);
        expect(target.tacticalState.health).toBe(health - 4);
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

    it('stops a hacked tactical system\'s cards from charging its weapons', () => {
        const { target, hit, wait } = createWorld();
        const tactical = target.tacticalState;
        const [slot] = tactical.slots;
        tactical.adjustPowerLevel(5);
        tactical.addCard('laserCannon', true);
        const weapon = tactical.hand.find(card => card.type === 'laserCannon')!;
        expect(tactical.playCard(weapon.id, weapon.type, 'weapon-slot', slot.id)).not.toBeNull();
        tactical.addCard('overcharge', true);
        const spare = tactical.hand.find(card => card.type === 'overcharge')!;

        hit('tactical', 'hacking');
        const charge = slot.charge;
        expect(tactical.chargeWeaponSlot(spare.id, slot.id)).toBe(false);
        expect(slot.charge).toBe(charge);

        wait(hackedDuration);
        expect(tactical.chargeWeaponSlot(spare.id, slot.id)).toBe(true);
    });

    it('makes a card that comes back to the hand while it lasts unplayable too, as a primary maneuver does once it has been flown', () => {
        const { state, target, hit, wait } = createWorld();
        const helm = target.helmState;
        const card = new CardState(target.getCardId(), 'slowAndSteady');
        helm.discard(helm.hand.length);
        helm.addCardToHand(card);
        expect(helm.playCard(card.id, card.type, 'location', '5,0')).not.toBeNull();
        expect(helm.hand).not.toContain(card);

        hit('helm', 'hacking');
        helm.activeManeuver!.endTime = state.currentTime;
        helm.update(state.currentTime);

        expect(helm.hand).toContain(card);
        expect(card.hasTrait('unplayable')).toBe(true);

        wait(hackedDuration);
        expect(card.hasTrait('unplayable')).toBe(false);
    });

    it('lasts longer for a hit that says so, which another doesn\'t cut short', () => {
        const { target, tile, hit, wait } = createWorld();
        target.damage({ amount: 0, traits: ['hacking'], targetSystem: 'helm', hackDuration: hackedDuration * 2 });
        hit('helm', 'hacking');

        wait(hackedDuration * 2 - 1);
        expect(tile('helm').hasEffect('hacked')).toBe(true);
        wait(1);
        expect(tile('helm').hasEffect('hacked')).toBe(false);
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

describe('the jolting weapon trait', () => {
    it('makes the ship hit less accurate for a moment, wherever the hit lands, and another hit starts that time over', () => {
        const { target, tile, hit, wait } = createWorld();
        expect(joltingAccuracyLoss).toBe(15);
        expect(joltedDuration).toBe(3_000);
        const accuracy = target.helmState.weaponAccuracyModifier;

        hit('hull', 'jolting');
        expect(tile('tactical').hasEffect('jolted')).toBe(true);
        expect(target.helmState.weaponAccuracyModifier).toBe(accuracy - joltingAccuracyLoss);

        wait(joltedDuration - 1);
        hit('engineer', 'jolting');
        expect(target.helmState.weaponAccuracyModifier).toBe(accuracy - joltingAccuracyLoss);

        wait(joltedDuration);
        expect(tile('tactical').hasEffect('jolted')).toBe(false);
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

    it("leaves science's scan alone if it's scanning something already, but has it identify the system", () => {
        const { target, addShip } = createWorld();
        const shooter = addShip(5);
        shooter.scienceState.subscribeToSystem(target, 'engineer');

        target.damage({ amount: 0, traits: ['telemetry'], targetSystem: 'helm', sourceId: shooter.id });

        expect(shooter.scienceState.getScannedSystemTarget()).toEqual({ ship: target, system: 'engineer' });
        expect(shooter.scienceState.hasRevealed(target, 'helm')).toBe(true);
    });

    it.each(['hull', 'reactor'] as const)("does nothing when the %s is hit, as it can't be scanned", (system) => {
        const { target, addShip } = createWorld();
        const shooter = addShip(5);

        target.damage({ amount: 0, traits: ['telemetry'], targetSystem: system, sourceId: shooter.id });
        expect(shooter.scienceState.scannedShipId).toBeNull();

        // Nor does it disturb a scan that's already under way.
        target.damage({ amount: 0, traits: ['telemetry'], targetSystem: 'engineer', sourceId: shooter.id });
        const { insight } = shooter.scienceState;
        target.damage({ amount: 0, traits: ['telemetry'], targetSystem: system, sourceId: shooter.id });

        expect(shooter.scienceState.getScannedSystemTarget()).toEqual({ ship: target, system: 'engineer' });
        expect(shooter.scienceState.insight).toBe(insight);
    });
});

describe('the scrambling weapon trait', () => {
    it('shuffles the deck of the system hit', () => {
        const { state, target, hit } = createWorld();
        const shuffle = vi.spyOn(state.random, 'shuffle');

        hit('tactical', 'scrambling');

        expect(shuffle).toHaveBeenCalledWith(target.tacticalState.deck);
    });

    it('updates which system draws next, if it\'s the reactor\'s deck', () => {
        const { state, target, tile, hit } = createWorld();
        vi.spyOn(state.random, 'shuffle').mockImplementation(deck => void (deck as unknown[]).reverse());
        const last = getSystemsFedBy(target.reactorState.deck.at(-1)!)[0];

        hit('reactor', 'scrambling');

        expect(target.engineerState.systems.filter(candidate => candidate.generating)).toEqual([tile(last)]);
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

describe('the disrupting weapon trait', () => {
    it('makes the system hit skip its next two scheduled draws, and another hit tops that back up', () => {
        const { target, tile, hit } = createWorld();
        expect(disruptingDrawsSkipped).toBe(2);
        const helm = target.helmState;
        const handSize = () => helm.hand.length;
        helm.discard();
        const before = handSize();

        hit('helm', 'disrupting');
        expect(tile('helm').getEffectLevel('disruptGeneration')).toBe(disruptingDrawsSkipped);

        helm.scheduledDraw.invoke();
        expect(handSize()).toBe(before);
        expect(tile('helm').getEffectLevel('disruptGeneration')).toBe(1);

        hit('helm', 'disrupting');
        expect(tile('helm').getEffectLevel('disruptGeneration')).toBe(disruptingDrawsSkipped);

        helm.scheduledDraw.invoke();
        helm.scheduledDraw.invoke();
        expect(handSize()).toBe(before);
        expect(tile('helm').hasEffect('disruptGeneration')).toBe(false);

        helm.scheduledDraw.invoke();
        expect(handSize()).toBe(before + 1);
    });
});

describe('the resonating weapon trait', () => {
    it('leaves Feedback on the system hit, which damages it each time it draws, until it runs out', () => {
        const { target, tile, hit, wait } = createWorld();
        expect(resonatingFeedbackDamage).toBe(1);
        const science = target.scienceState;
        science.discard();
        const health = science.health;

        hit('science', 'resonating');
        expect(tile('science').getEffectLevel('feedback')).toBe(resonatingFeedbackDamage);
        expect(science.health).toBe(health);

        science.scheduledDraw.invoke();
        expect(science.health).toBe(health - resonatingFeedbackDamage);

        // Another hit starts its time over, without making it worse.
        hit('science', 'resonating');
        expect(tile('science').getEffectLevel('feedback')).toBe(resonatingFeedbackDamage);

        wait(20_000);
        expect(tile('science').hasEffect('feedback')).toBe(false);
        science.scheduledDraw.invoke();
        expect(science.health).toBe(health - resonatingFeedbackDamage);
    });
});

describe('the fracturing weapon trait', () => {
    it('leaves Antiproton Residue on the system hit, so it takes more damage from everything', () => {
        const { target, tile, hit } = createWorld();
        expect(fracturingDamageIncrease).toBe(25);
        const engineer = target.engineerState;

        hit('engineer', 'fracturing');
        expect(tile('engineer').getEffectLevel('antiprotonResidue')).toBe(fracturingDamageIncrease);

        const health = engineer.health;
        engineer.applyDamage.invoke(4);
        expect(engineer.health).toBe(health - 5);
    });

    it('tops a weaker residue up to its own level', () => {
        const { tile, hit } = createWorld();
        tile('helm').addEffect('antiprotonResidue', 10);

        hit('helm', 'fracturing');
        expect(tile('helm').getEffectLevel('antiprotonResidue')).toBe(fracturingDamageIncrease);
    });
});

describe('the marking weapon trait', () => {
    it('leaves Tetryon Saturation on the system hit, so shots aimed at it are more accurate', () => {
        const { target, tile, hit } = createWorld();
        expect(markingAccuracyIncrease).toBe(20);

        hit('tactical', 'marking');
        expect(tile('tactical').getEffectLevel('tetryonSaturation')).toBe(markingAccuracyIncrease);
        expect(target.tacticalState.chanceToHitPercentageModifier).toBe(markingAccuracyIncrease);

        // Another hit doesn't stack.
        hit('tactical', 'marking');
        expect(target.tacticalState.chanceToHitPercentageModifier).toBe(markingAccuracyIncrease);
    });
});

describe('the ensnaring weapon trait', () => {
    it('leaves Graviton Drag on the helm, wherever the hit lands, slowing the ship\'s maneuvers', () => {
        const { target, tile, hit } = createWorld();
        expect(ensnaringSlowdown).toBe(30);
        const speed = target.helmState.maneuverSpeedModifier;

        hit('reactor', 'ensnaring');
        expect(tile('helm').getEffectLevel('gravitonDrag')).toBe(ensnaringSlowdown);
        expect(tile('reactor').hasEffect('gravitonDrag')).toBe(false);
        expect(target.helmState.maneuverSpeedModifier).toBe(speed - ensnaringSlowdown);

        hit('engineer', 'ensnaring');
        expect(target.helmState.maneuverSpeedModifier).toBe(speed - ensnaringSlowdown);
    });
});
