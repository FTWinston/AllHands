import { cardDefinitions, type CardType } from 'common-data/features/cards/utils/cardDefinitions';
import { getShopCardTypes } from 'common-data/features/cards/utils/getShopCardTypes';
import { type CrewRoleName, crewRoleNames } from 'common-data/features/ships/types/CrewRole';
import { RelationshipType } from 'common-data/features/space/types/RelationshipType';
import { getCardDefinition } from 'engine/cards/getEngineCardDefinition';
import { AiShip } from 'engine/state/AiShip';
import { CardState } from 'engine/state/CardState';
import { SensorGhost } from 'engine/state/SensorGhost';
import { setupGameRoom, shipSetup } from 'engine/testUtils';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cards } from './cards/scienceCards.shared';
import { effects } from './effects/scienceEffects.shared';
import type { SystemEffectType } from 'common-data/features/ships/utils/systemEffectDefinitions';
import type { EngineWeaponSlotCardDefinition } from 'engine/cards/EngineCardDefinition';

const rooms = setupGameRoom();

function createWorld() {
    const state = rooms.createState();
    state.initFactions([
        { id: 'player' },
        { id: 'raiders', relations: { player: RelationshipType.Hostile } },
    ], 'player');

    const scannerSetup = { ...shipSetup('player'), goal: { type: 'search-and-destroy' as const }, skill: 1 };
    scannerSetup.science = { ...scannerSetup.science, cards: ['passiveScan', 'passiveScan'], initialHandSize: 0 };
    const scanner = new AiShip(state, scannerSetup);
    state.add(scanner);

    const targetSetup = { ...shipSetup('raiders', 5, 0), goal: { type: 'search-and-destroy' as const }, skill: 1 };
    targetSetup.helm = { ...targetSetup.helm, cards: ['slowAndSteady', 'zigZag', 'strafe', 'backAway'], initialHandSize: 2 };
    const target = new AiShip(state, targetSetup);
    state.add(target);

    scanner.updateKnownObjects(0);
    const science = scanner.scienceState;
    science.adjustPowerLevel(5);

    /** Plays a new card of the given type from science's hand, and says whether it was played. */
    const play = (type: CardType, targetType: 'scan' | 'no-target' = 'no-target', targetId = '') => {
        const card = new CardState(scanner.getCardId(), type);
        science.addCardToHand(card);
        const played = science.playCard(card.id, type, targetType, targetId) !== null;
        science.discardCard(card.id);
        return played;
    };

    /** Plays a scan card on one of the target's systems, which science goes on scanning. If it was already, this finds its vulnerability, if there's one left to find. */
    const reveal = (system: CrewRoleName, type: CardType = 'passiveScan') => play(type, 'scan', `target/${target.id}/${target.getCrewSystem(system).scannedSystemIndex}`);

    const tile = (ship: AiShip, system: CrewRoleName) => ship.engineerState.systems.find(candidate => candidate.system === system)!;

    /** How long an effect on one of the target's systems has left. */
    const timeLeft = (system: CrewRoleName, effect: SystemEffectType) => tile(target, system).effects.find(candidate => candidate.type === effect)!.progress!.endTime - state.currentTime;

    /** Moves the game clock on, and lets both ships' effects run out or tick. Nothing else is updated, so neither ship acts. */
    const wait = (time: number, step = 250) => {
        for (let elapsed = 0; elapsed < time; elapsed += step) {
            state.currentTime += step;
            scanner.engineerState.update(state.currentTime);
            target.engineerState.update(state.currentTime);
        }
    };

    return { state, scanner, target, science, play, reveal, tile, timeLeft, wait };
}

describe('Insight', () => {
    it('is gained by scanning a system and finding a vulnerability, whichever card does it', () => {
        const { science, reveal } = createWorld();
        expect(science.insight).toBe(0);

        reveal('helm');
        expect(science.insight).toBe(1);

        reveal('helm', 'chronitonScan');
        expect(science.insight).toBe(3);
    });

    it('isn\'t gained by playing more cards on a system once its vulnerability has been found, though they still do what they do', () => {
        const { science, target, reveal } = createWorld();
        reveal('helm', 'coherentBeamScan');
        const insight = science.insight;

        expect(reveal('helm', 'antiprotonScan')).toBe(true);
        expect(reveal('helm', 'antiprotonScan')).toBe(true);

        expect(science.insight).toBe(insight);
        expect(target.helmState.hasEffect('antiprotonResidue')).toBe(true);
    });

    it.each(['hull', 'reactor'])('isn\'t gained by aiming at the %s, which has nothing to scan', (system) => {
        const { science, target, play } = createWorld();

        expect(play('chronitonScan', 'scan', `target/${target.id}/${system}`)).toBe(false);

        expect(science.insight).toBe(0);
    });

    it('is gained for each thing a single card does', () => {
        const { science, reveal } = createWorld();

        // A Coherent Beam Scan finds a vulnerability as it reveals a system.
        reveal('helm', 'coherentBeamScan');

        expect(science.insight).toBe(3);
    });

    it('isn\'t gained by a card that can\'t be played', () => {
        const { science, play } = createWorld();

        expect(play('passiveScan', 'scan', 'target/nobody/0')).toBe(false);

        expect(science.insight).toBe(0);
    });

    it('stops at 5, and is kept until it\'s spent', () => {
        const { science, reveal, wait } = createWorld();

        for (let i = 0; i < 7; i++) {
            reveal(i % 2 ? 'helm' : 'tactical');
        }
        expect(science.insight).toBe(5);
        expect(effects.insight.maxLevel).toBe(5);

        wait(600_000, 10_000);
        expect(science.insight).toBe(5);

        expect(science.spendInsight(2)).toBe(true);
        expect(science.insight).toBe(3);
    });

    it('can\'t be spent when there isn\'t enough', () => {
        const { science } = createWorld();
        science.gainInsight(2);

        expect(science.spendInsight(3)).toBe(false);
        expect(science.insight).toBe(2);

        expect(science.spendInsight(2)).toBe(true);
        expect(science.insight).toBe(0);
        expect(science.hasEffect('insight')).toBe(false);
    });

    it('is synced to science\'s own client in step with the effect, as it\'s gained, spent and cleared after an encounter', () => {
        const { science, scanner, reveal, tile } = createWorld();
        const effectLevel = () => tile(scanner, 'science').getEffectLevel('insight');

        reveal('helm', 'coherentBeamScan');
        expect(science.insight).toBe(3);
        expect(effectLevel()).toBe(3);

        science.gainInsight(4);
        expect(science.insight).toBe(5);
        expect(effectLevel()).toBe(5);

        expect(science.spendInsight(4)).toBe(true);
        expect(science.insight).toBe(1);
        expect(effectLevel()).toBe(1);

        science.gainInsight(1);
        science.cleanupAfterEncounter();
        expect(science.hasEffect('insight')).toBe(false);
        expect(science.insight).toBe(0);
    });

    it('can\'t be put on any system but science', () => {
        const { scanner } = createWorld();

        scanner.helmState.adjustEffectLevel('insight', 2);

        expect(scanner.helmState.hasEffect('insight')).toBe(false);
        expect(scanner.scienceState.insight).toBe(0);
    });
});

describe('Scanning a system again', () => {
    it.each(['antiprotonScan', 'tetryonScan', 'polaronScan', 'chronitonScan', 'phasedChronitonScan', 'coherentTetryonScan'] as const)('has %s do what it does as it finds the vulnerability', (type) => {
        const { science, target, reveal } = createWorld();
        reveal('helm');
        const effects = () => target.engineerState.getTile('helm').effects.length;
        expect(effects()).toBe(0);

        expect(reveal('helm', type)).toBe(true);

        expect(science.identifiedVulnerability).not.toBeNull();
        expect(effects()).toBe(1);
    });

    // The player's screen won't offer these either: see `cardsOnlyForFinding` in ScanBase.
    it.each(['passiveScan', 'coherentBeamScan', 'coherentChronitonScan', 'invertedChronitonScan'] as const)('refuses %s once the vulnerability has been found, as it would do nothing', (type) => {
        const { reveal } = createWorld();
        reveal('helm', 'coherentBeamScan');

        expect(reveal('helm', type)).toBe(false);
    });
});

describe('Deep Scan', () => {
    it('gains an extra Insight for each harmful effect on the system', () => {
        const { science, target, reveal } = createWorld();
        target.helmState.addEffect('chronitonSaturation');
        target.helmState.adjustEffectLevel('antiprotonResidue', 25);
        target.tacticalState.addEffect('chronitonSaturation');

        expect(reveal('helm', 'deepScan')).toBe(true);

        expect(science.insight).toBe(3);
    });

    it('gains no extra for helpful effects, or for none', () => {
        const { science, target, reveal } = createWorld();
        target.helmState.addEffect('auxPower');

        reveal('helm', 'deepScan');

        expect(science.insight).toBe(1);
    });
});

describe('Tetryon Scan', () => {
    it('scrambles the ship\'s shields, and makes shots aimed at the scanned system more accurate', () => {
        const { target, reveal, tile } = createWorld();

        expect(reveal('helm', 'tetryonScan')).toBe(true);

        expect(target.hullState.getEffectLevel('shieldScrambled')).toBe(3);
        expect(tile(target, 'helm').getEffectLevel('tetryonSaturation')).toBe(15);
        expect(target.helmState.chanceToHitPercentageModifier).toBe(15);
    });

    it('leaves each effect where it can be cleared without the other', () => {
        const { target, reveal } = createWorld();
        reveal('helm', 'tetryonScan');

        target.helmState.removeEffect('tetryonSaturation', 'early');

        expect(target.hullState.hasEffect('shieldScrambled')).toBe(true);
    });

    it('leaves a particle effect, which Catalyse can use', () => {
        const { target, reveal, play } = createWorld();
        reveal('helm', 'tetryonScan');

        expect(play('catalyse')).toBe(true);

        expect(target.helmState.hasEffect('tetryonSaturation')).toBe(false);
        expect(target.helmState.health).toBe(3);
    });
});

describe('Coherent Tetryon Scan', () => {
    it('makes shots aimed at the system it reveals as much more accurate as its card says', () => {
        const { target, reveal } = createWorld();

        expect(reveal('helm', 'coherentTetryonScan')).toBe(true);

        expect(cards.coherentTetryonScan.parameters.accuracyIncrease).toBe(30);
        expect(target.helmState.chanceToHitPercentageModifier).toBe(30);
    });
});

describe('Eureka', () => {
    it('spends 3 Insight to start a weak point on the system being scanned, whatever is known of its vulnerability', () => {
        const { science, target, reveal, play } = createWorld();
        reveal('helm');
        science.gainInsight(3);
        expect(science.insight).toBe(4);

        expect(play('eureka')).toBe(true);

        expect(target.getWeakPoint('helm')).toMatchObject({ damageBonus: 50, isOpen: false });
        expect(science.weakPoint).toMatchObject({ damageBonus: 50 });
        expect(science.identifiedVulnerability).toBeNull();
        expect(science.insight).toBe(1);
        expect(cards.eureka.parameters.insightCost).toBe(3);
    });

    it('raises the bonus of a worse weak point', () => {
        const { science, target, reveal, play } = createWorld();
        reveal('helm');
        science.gainInsight(3);
        target.startWeakPoint('helm', 25);

        expect(play('eureka')).toBe(true);

        expect(target.getWeakPoint('helm')!.damageBonus).toBe(50);
    });

    it('can\'t be played when there\'s as good a weak point already, or there can\'t be one, and keeps its Insight', () => {
        const { science, target, reveal, play } = createWorld();
        reveal('helm');
        science.gainInsight(5);
        target.startWeakPoint('helm', 50);
        expect(play('eureka')).toBe(false);

        reveal('tactical');
        target.hasVulnerabilities = false;
        expect(play('eureka')).toBe(false);

        expect(target.getWeakPoint('tactical')).toBeNull();
        expect(science.insight).toBe(5);
    });

    it('can\'t be played without enough Insight', () => {
        const { science, target, reveal, play } = createWorld();
        reveal('helm');
        science.gainInsight(1);

        expect(play('eureka')).toBe(false);

        expect(target.getWeakPoint('helm')).toBeNull();
        expect(science.insight).toBe(2);
    });

    it('can\'t be played when no system is being scanned, and keeps its Insight', () => {
        const { science, reveal, play } = createWorld();
        science.gainInsight(5);
        expect(play('eureka')).toBe(false);

        reveal('helm');
        science.closeScan();
        expect(play('eureka')).toBe(false);

        expect(science.insight).toBe(5);
    });
});

describe('Predictive Model', () => {
    it('spends 2 Insight to make the scanned ship\'s shots less accurate for 12 seconds', () => {
        const { science, target, reveal, play, tile, wait } = createWorld();
        reveal('tactical');
        science.gainInsight(2);

        expect(play('predictiveModel')).toBe(true);

        expect(science.insight).toBe(1);
        expect(tile(target, 'helm').getEffectLevel('predictiveModel')).toBe(50);
        expect(target.helmState.weaponAccuracyModifier).toBe(-50);

        wait(11_750);
        expect(target.helmState.weaponAccuracyModifier).toBe(-50);

        wait(250);
        expect(target.helmState.weaponAccuracyModifier).toBe(0);
        expect(target.helmState.hasEffect('predictiveModel')).toBe(false);
    });

    it('starts its time over when played again, without adding up', () => {
        const { science, target, reveal, play, timeLeft, wait } = createWorld();
        reveal('tactical');
        science.gainInsight(4);
        play('predictiveModel');
        wait(5_000);

        expect(play('predictiveModel')).toBe(true);

        expect(target.helmState.weaponAccuracyModifier).toBe(-50);
        expect(timeLeft('helm', 'predictiveModel')).toBe(12_000);
    });

    it('still works on the scanned ship once the scan of its system is closed', () => {
        const { science, target, reveal, play } = createWorld();
        reveal('tactical');
        science.gainInsight(2);
        science.closeScan();

        expect(play('predictiveModel')).toBe(true);
        expect(target.helmState.weaponAccuracyModifier).toBe(-50);
    });

    it('can\'t be played without enough Insight, or with no ship scanned', () => {
        const { science, target, reveal, play } = createWorld();
        science.gainInsight(5);
        expect(play('predictiveModel')).toBe(false);
        expect(science.insight).toBe(5);

        science.spendInsight(5);
        reveal('tactical');
        expect(play('predictiveModel')).toBe(false);
        expect(target.helmState.weaponAccuracyModifier).toBe(0);
    });
});

describe('Phased Burst Scan', () => {
    /** A world in which science holds two cards that cost 3, for the scan to make cheaper. */
    function createWorldWithCards() {
        const world = createWorld();
        const { scanner, science } = world;
        const cards = (['coherentBeamScan', 'phasedPolaronScan'] as const).map(type => new CardState(scanner.getCardId(), type));
        for (const card of cards) {
            science.addCardToHand(card);
        }

        const costs = () => cards.map(card => card.getParameter('cost'));
        const slotCard = (card: CardState, slot: 'modifier' | 'substance' | 'delivery') => science.playCard(card.id, card.type, 'scan', `deflector/${slot}`) !== null;
        return { ...world, cards, costs, slotCard };
    }

    it('makes the next card played cost 1 less when it reveals a system, and only that one', () => {
        const { science, reveal, costs } = createWorldWithCards();
        expect(costs()).toEqual([3, 3]);

        expect(reveal('helm', 'phasedBurstScan')).toBe(true);
        expect(costs()).toEqual([2, 2]);
        expect(science.deflectorCard.getParameter('cost')).toBe(getCardDefinition(science.deflectorCard.type).parameters.cost! - 1);

        expect(reveal('helm')).toBe(true);
        expect(costs()).toEqual([3, 3]);
        expect(science.hasEffect('reducedCardCost')).toBe(false);
    });

    it('makes the card after that cheaper too when it\'s played again, but not by any more', () => {
        const { reveal, costs } = createWorldWithCards();

        reveal('helm', 'phasedBurstScan');
        reveal('tactical', 'phasedBurstScan');
        expect(costs()).toEqual([2, 2]);

        reveal('helm');
        expect(costs()).toEqual([3, 3]);
    });

    it('isn\'t used up by taking a card out of the deflector, but is by using the deflector', () => {
        const { science, target, reveal, cards, costs, slotCard } = createWorldWithCards();
        slotCard(cards[0], 'modifier');
        reveal('helm', 'phasedBurstScan');

        science.unmountModifierCard();
        expect(science.modifierSlotCard).toBeNull();
        expect(costs()).toEqual([2, 2]);

        expect(science.playCard(science.deflectorCard.id, science.deflectorCard.type, 'enemy', target.id)).not.toBeNull();
        expect(costs()).toEqual([3, 3]);
    });

    it('leaves a card that was in the deflector all along costing what it did', () => {
        const { science, reveal, cards, costs, slotCard } = createWorldWithCards();
        slotCard(cards[0], 'modifier');
        reveal('helm', 'phasedBurstScan');

        // This uses up the reduction, and puts the first card back in the hand.
        expect(slotCard(cards[1], 'modifier')).toBe(true);

        expect(science.hand).toContain(cards[0]);
        expect(costs()).toEqual([3, 3]);
    });

    it('leaves copies of a card that are made with it costing what the card does', () => {
        const { science, reveal } = createWorldWithCards();
        reveal('helm', 'phasedBurstScan');

        expect(reveal('helm', 'coherentChronitonScan')).toBe(true);

        const copies = science.hand.filter(card => card.hasTrait('expendable'));
        expect(copies.length).toBeGreaterThan(0);
        for (const copy of copies) {
            expect(copy.getParameter('cost')).toBe(getCardDefinition(copy.type).parameters.cost);
        }
    });
});

describe('Phased Polaron Scan', () => {
    it('gives science 1 more power for 10 seconds when it reveals a system, and the scanned ship none', () => {
        const { science, target, reveal, wait } = createWorld();
        // Low enough that there's room for more.
        science.adjustPowerLevel(-5);
        const power = science.powerLevel;
        const targetPower = target.helmState.powerLevel;

        expect(reveal('helm', 'phasedPolaronScan')).toBe(true);

        expect(science.powerLevel).toBe(power + 1);
        expect(target.helmState.powerLevel).toBe(targetPower);

        wait(10_000);
        expect(science.powerLevel).toBe(power);
    });
});

describe('Phased Chroniton Scan', () => {
    it('starts the time over on the particle effects of the system it reveals, 5 seconds later', () => {
        const { target, reveal, timeLeft, wait } = createWorld();
        target.tacticalState.adjustEffectLevel('tetryonSaturation', 30);
        target.helmState.adjustEffectLevel('tetryonSaturation', 30);
        wait(6_000);

        expect(reveal('tactical', 'phasedChronitonScan')).toBe(true);
        expect(timeLeft('tactical', 'chronitonEcho')).toBe(5_000);

        wait(4_750);
        expect(timeLeft('tactical', 'tetryonSaturation')).toBe(1_250);

        wait(250);
        expect(target.tacticalState.hasEffect('chronitonEcho')).toBe(false);
        expect(timeLeft('tactical', 'tetryonSaturation')).toBe(effects.tetryonSaturation.duration);

        // Other systems' particle effects are left to run down.
        wait(1_000);
        expect(target.helmState.hasEffect('tetryonSaturation')).toBe(false);
        expect(timeLeft('tactical', 'tetryonSaturation')).toBe(effects.tetryonSaturation.duration - 1_000);
    });

    it('gives each particle effect as long as it had to begin with, and leaves effects that aren\'t particle effects alone', () => {
        const { target, reveal, timeLeft, wait } = createWorld();
        const tactical = target.tacticalState;
        tactical.adjustEffectLevel('antiprotonResidue', 25);
        tactical.addEffect('polaronAccumulation');
        reveal('tactical', 'phasedChronitonScan');

        wait(5_000);

        expect(timeLeft('tactical', 'antiprotonResidue')).toBe(effects.antiprotonResidue.duration);
        expect(timeLeft('tactical', 'polaronAccumulation')).toBe(effects.polaronAccumulation.duration - 5_000);
    });

    it('does nothing when cut short', () => {
        const { target, reveal, timeLeft, wait } = createWorld();
        target.tacticalState.adjustEffectLevel('antiprotonResidue', 25);
        reveal('tactical', 'phasedChronitonScan');
        wait(2_000);

        target.tacticalState.removeEffect('chronitonEcho', 'early');
        wait(3_000);

        expect(timeLeft('tactical', 'antiprotonResidue')).toBe(effects.antiprotonResidue.duration - 5_000);
    });

    it('is a particle effect itself, so counts towards Cross-reaction', () => {
        const { target, reveal, play } = createWorld();
        target.tacticalState.adjustEffectLevel('antiprotonResidue', 25);
        reveal('tactical', 'phasedChronitonScan');

        expect(play('crossReaction')).toBe(true);
    });

    it('starts its own time over when it reveals the system again', () => {
        const { reveal, timeLeft, wait } = createWorld();
        reveal('tactical', 'phasedChronitonScan');
        wait(3_000);

        reveal('tactical', 'phasedChronitonScan');

        expect(timeLeft('tactical', 'chronitonEcho')).toBe(5_000);
    });
});

describe('Catalyse', () => {
    it('removes every particle effect from the system being scanned, which takes 1 damage for each', () => {
        const { target, reveal, play } = createWorld();
        const helm = target.helmState;
        reveal('helm');
        helm.adjustEffectLevel('tetryonSaturation', 30);
        helm.addEffect('chronitonSaturation');
        // An effect that isn't a particle effect is left alone.
        helm.addEffect('reducedCardCost');
        expect(helm.health).toBe(4);

        expect(play('catalyse')).toBe(true);

        expect(helm.hasEffect('tetryonSaturation')).toBe(false);
        expect(helm.hasEffect('chronitonSaturation')).toBe(false);
        expect(helm.hasEffect('reducedCardCost')).toBe(true);
        expect(helm.health).toBe(2);
        expect(helm.chanceToHitPercentageModifier).toBe(0);
    });

    it('does more damage to a system with Antiproton Residue, which it then removes', () => {
        const { target, reveal, play } = createWorld();
        const helm = target.helmState;
        reveal('helm');
        helm.adjustEffectLevel('antiprotonResidue', 50);
        helm.addEffect('chronitonSaturation');

        expect(play('catalyse')).toBe(true);

        // 2 damage for the two effects, half as much again for the residue.
        expect(helm.health).toBe(1);
        expect(helm.hasEffect('antiprotonResidue')).toBe(false);
    });

    it('can\'t be played when the system being scanned has no particle effects, or no system is being scanned', () => {
        const { science, target, reveal, play } = createWorld();
        target.helmState.addEffect('chronitonSaturation');
        expect(play('catalyse')).toBe(false);

        reveal('tactical');
        expect(play('catalyse')).toBe(false);

        reveal('helm');
        science.closeScan();
        expect(play('catalyse')).toBe(false);

        expect(target.helmState.hasEffect('chronitonSaturation')).toBe(true);
        expect(target.helmState.health).toBe(4);
    });
});

describe('Half-life', () => {
    it('stops particle effects on the system being scanned running down for 30 seconds', () => {
        const { target, reveal, play, timeLeft, wait } = createWorld();
        const helm = target.helmState;
        reveal('helm');
        helm.adjustEffectLevel('tetryonSaturation', 30);
        wait(2_000);
        expect(timeLeft('helm', 'tetryonSaturation')).toBe(10_000);

        expect(play('halfLife')).toBe(true);

        wait(29_750);
        expect(timeLeft('helm', 'tetryonSaturation')).toBe(10_000);

        // Once it ends, the effect runs down from where it was.
        wait(250);
        expect(helm.hasEffect('halfLife')).toBe(false);
        expect(timeLeft('helm', 'tetryonSaturation')).toBe(10_000);

        wait(9_750);
        expect(helm.hasEffect('tetryonSaturation')).toBe(true);
        wait(250);
        expect(helm.hasEffect('tetryonSaturation')).toBe(false);
    });

    it('shows the scanning ship that the particle effects have as long left as they did', () => {
        const { science, target, reveal, play, tile, wait } = createWorld();
        reveal('helm');
        target.helmState.adjustEffectLevel('tetryonSaturation', 30);

        play('halfLife');
        wait(5_000);

        const shown = science.scannedHelm!.effects.find(effect => effect.type === 'tetryonSaturation');
        const actual = tile(target, 'helm').effects.find(effect => effect.type === 'tetryonSaturation');
        expect(shown!.progress!.endTime).toBe(actual!.progress!.endTime);
    });

    it('holds a particle effect that arrives while it lasts, from when it arrives', () => {
        const { target, reveal, play, timeLeft, wait } = createWorld();
        reveal('helm');
        play('halfLife');
        wait(5_000);

        target.helmState.adjustEffectLevel('antiprotonResidue', 25);
        wait(5_000);

        expect(timeLeft('helm', 'antiprotonResidue')).toBe(effects.antiprotonResidue.duration);
    });

    it('lets effects that aren\'t particle effects, and those on other systems, run down', () => {
        const { target, reveal, play, timeLeft, wait } = createWorld();
        reveal('helm');
        target.helmState.addEffect('polaronAccumulation');
        target.tacticalState.adjustEffectLevel('tetryonSaturation', 30);

        play('halfLife');
        wait(3_000);

        expect(timeLeft('helm', 'polaronAccumulation')).toBe(effects.polaronAccumulation.duration - 3_000);
        expect(timeLeft('tactical', 'tetryonSaturation')).toBe(effects.tetryonSaturation.duration - 3_000);
    });

    it('can\'t be played when no system is being scanned', () => {
        const { play } = createWorld();

        expect(play('halfLife')).toBe(false);
    });
});

describe('Cross-reaction', () => {
    it('takes all the power from a scanned system with two different particle effects, for 8 seconds', () => {
        const { target, reveal, play, wait } = createWorld();
        const helm = target.helmState;
        helm.adjustPowerLevel(2 - helm.powerLevel);
        reveal('helm');
        helm.adjustEffectLevel('tetryonSaturation', 30);
        helm.addEffect('chronitonSaturation');

        expect(play('crossReaction')).toBe(true);
        expect(helm.powerLevel).toBe(0);

        // The particle effects are left where they are.
        expect(helm.hasEffect('tetryonSaturation')).toBe(true);
        expect(helm.hasEffect('chronitonSaturation')).toBe(true);

        wait(7_750);
        expect(helm.powerLevel).toBe(0);

        wait(250);
        expect(helm.powerLevel).toBe(2);
    });

    it('can\'t be played on a system with fewer than two particle effects, or when no system is being scanned', () => {
        const { science, target, reveal, play } = createWorld();
        const helm = target.helmState;
        const power = helm.powerLevel;
        reveal('helm');
        helm.adjustEffectLevel('tetryonSaturation', 60);
        expect(play('crossReaction')).toBe(false);

        helm.addEffect('chronitonSaturation');
        science.closeScan();
        expect(play('crossReaction')).toBe(false);

        expect(helm.powerLevel).toBe(power);
    });
});

describe('Saturate', () => {
    it('doubles the level of every particle effect on the system being scanned', () => {
        const { target, reveal, play, tile } = createWorld();
        const helm = target.helmState;
        reveal('helm');
        helm.adjustEffectLevel('antiprotonResidue', 25);
        helm.adjustEffectLevel('tetryonSaturation', 30);

        expect(play('saturate')).toBe(true);

        expect(tile(target, 'helm').getEffectLevel('tetryonSaturation')).toBe(60);
        expect(helm.chanceToHitPercentageModifier).toBe(60);
        expect(tile(target, 'helm').getEffectLevel('antiprotonResidue')).toBe(50);
    });

    it('doesn\'t change how long the effect has left', () => {
        const { target, reveal, play, timeLeft, wait } = createWorld();
        reveal('helm');
        target.helmState.adjustEffectLevel('polaronBombardment', 1);
        wait(4_000);

        play('saturate');

        expect(timeLeft('helm', 'polaronBombardment')).toBe(effects.polaronBombardment.duration - 4_000);
    });

    it('can\'t be played when the system being scanned has no particle effect with a level', () => {
        const { target, reveal, play } = createWorld();
        expect(play('saturate')).toBe(false);

        reveal('helm');
        target.helmState.addEffect('chronitonSaturation');
        expect(play('saturate')).toBe(false);
    });
});

describe('Cross-reference', () => {
    it('gains 2 extra Insight for revealing a system that has been revealed before, and none for one that hasn\'t', () => {
        const { science, reveal } = createWorld();
        expect(cards.crossReference.parameters.extraInsight).toBe(2);

        reveal('helm', 'crossReference');
        expect(science.insight).toBe(1);

        // This finds its vulnerability too, for another 2.
        reveal('helm', 'crossReference');
        expect(science.insight).toBe(5);

        science.spendInsight(5);
        reveal('tactical', 'crossReference');
        expect(science.insight).toBe(1);
    });

    it('counts a system that was revealed by any card, and still remembers it after science scans another system', () => {
        const { science, reveal } = createWorld();
        reveal('helm');
        reveal('tactical');
        expect(science.insight).toBe(2);

        reveal('helm', 'crossReference');

        expect(science.insight).toBe(5);
    });

    it('doesn\'t count systems revealed on another ship', () => {
        const { state, scanner, science, reveal, play } = createWorld();
        const other = new AiShip(state, { ...shipSetup('raiders', 6, 0), goal: { type: 'search-and-destroy' }, skill: 1 });
        state.add(other);
        scanner.updateKnownObjects(0);
        reveal('helm');
        expect(science.insight).toBe(1);

        expect(play('crossReference', 'scan', `target/${other.id}/${other.helmState.scannedSystemIndex}`)).toBe(true);

        expect(science.insight).toBe(2);
    });
});

describe('Firing Solution', () => {
    /** The world, with a laser cannon in the scanner's tactical, a point short of fully charged, which is made less accurate so that the bonus shows. */
    function createGunnery() {
        const world = createWorld();
        const { state, scanner, target } = world;
        const tactical = scanner.tacticalState;
        (tactical as { powerLevel: number }).powerLevel = 5;

        const slot = tactical.slots[0];
        const weapon = new CardState(scanner.getCardId(), 'laserCannon');
        tactical.addCardToHand(weapon);
        tactical.playCard(weapon.id, 'laserCannon', 'weapon-slot', slot.id);
        slot.addCharge(slot.getParameter('totalCharge') - 1, state.currentTime);
        slot.adjustParameter('accuracy', -50);

        const fire = vi.spyOn(getCardDefinition('laserCannon') as EngineWeaponSlotCardDefinition, 'fire').mockReturnValue(true);
        const shoot = () => tactical.playWeapon(slot, 'laserCannon', target.id) !== null;
        const shotCards = () => tactical.hand.filter(card => card.type === 'firingSolutionShot');
        /** Plays the card that tactical was given on a weapon, and says whether it was played. */
        const playShot = () => tactical.playCard(shotCards()[0].id, 'firingSolutionShot', 'weapon', slot.id) !== null;

        return { ...world, tactical, slot, fire, shoot, shotCards, playShot };
    }

    afterEach(() => {
        vi.restoreAllMocks();
    });

    it('spends 2 Insight to give tactical an expendable card that\'s played on a weapon', () => {
        const { science, play, shotCards } = createGunnery();
        science.gainInsight(3);

        expect(play('firingSolution')).toBe(true);

        expect(science.insight).toBe(1);
        expect(shotCards().length).toBe(1);
        expect(cardDefinitions.firingSolution).toMatchObject({ rarity: 'uncommon', parameters: { cost: 1, insightCost: 2 } });
        expect(cardDefinitions.firingSolutionShot).toMatchObject({ targetType: 'weapon', system: 'science', traits: ['expendable'], parameters: { cost: 0, chargeValue: 2, accuracyIncrease: 60 } });
    });

    it('can\'t be played without 2 Insight, and gives tactical nothing', () => {
        const { science, play, shotCards } = createGunnery();
        science.gainInsight(1);

        expect(play('firingSolution')).toBe(false);

        expect(science.insight).toBe(1);
        expect(shotCards().length).toBe(0);
    });

    it('makes room in a full tactical hand', () => {
        const { scanner, science, tactical, play, shotCards } = createGunnery();
        science.gainInsight(2);
        while (tactical.hand.length < tactical.maxHandSize) {
            tactical.addCardToHand(new CardState(scanner.getCardId(), 'laserCannon'));
        }

        expect(play('firingSolution')).toBe(true);

        expect(tactical.hand.length).toBe(tactical.maxHandSize);
        expect(shotCards().length).toBe(1);
    });

    it('makes the weapon\'s next shot 60 points more accurate, and only that shot, without charging it', () => {
        const { science, slot, fire, shoot, play, playShot, shotCards } = createGunnery();
        science.gainInsight(2);
        play('firingSolution');
        // Like any modifier, it goes on a weapon before it's charged.
        slot.charge = 0;

        expect(playShot()).toBe(true);
        expect(slot.charge).toBe(0);
        expect(slot.getParameter('accuracy')).toBe(10);
        expect(shotCards().length).toBe(0);

        slot.addCharge(slot.getParameter('totalCharge'), 0);
        expect(shoot()).toBe(true);
        expect(shoot()).toBe(true);

        expect(fire.mock.calls.map(call => call[4])).toEqual([100, 50]);
        expect(slot.getParameter('accuracy')).toBe(-50);
    });

    it('is the weapon\'s modifier, even once its shot has been fired', () => {
        const { scanner, science, tactical, slot, shoot, play, playShot } = createGunnery();
        science.gainInsight(2);
        play('firingSolution');
        slot.charge = 0;
        expect(playShot()).toBe(true);
        expect(slot.modifierCard).toBe('firingSolutionShot');

        slot.addCharge(slot.getParameter('totalCharge'), 0);
        expect(shoot()).toBe(true);
        const modifier = new CardState(scanner.getCardId(), 'precisionFocus');
        tactical.addCardToHand(modifier);
        expect(tactical.playCard(modifier.id, 'precisionFocus', 'weapon', slot.id)).toBeNull();
    });

    it('can be spent as 2 charge instead, though it\'s free, which is all it then does', () => {
        const { science, tactical, slot, play, shotCards } = createGunnery();
        science.gainInsight(2);
        play('firingSolution');

        expect(tactical.chargeWeaponSlot(shotCards()[0].id, slot.id)).toBe(true);

        expect(slot.charge).toBe(slot.getParameter('totalCharge'));
        expect(slot.modified).toBe(false);
        expect(slot.getParameter('accuracy')).toBe(-50);
        expect(shotCards().length).toBe(0);
    });

    it('is refused by a slot with no weapon in it, and kept', () => {
        const { science, tactical, play, shotCards, playShot } = createGunnery();
        science.gainInsight(2);
        play('firingSolution');
        tactical.ejectWeapon(tactical.slots[0].id);

        expect(playShot()).toBe(false);

        expect(shotCards().length).toBe(1);
    });

    it('is never sold at a shop, or kept in a deck or hand after an encounter', () => {
        const { scanner, science, tactical, play } = createGunnery();
        for (const role of ['helm', 'science', 'tactical', 'engineer'] as const) {
            expect(getShopCardTypes(role)).not.toContain('firingSolutionShot');
        }
        expect(getShopCardTypes('science')).toContain('firingSolution');

        science.gainInsight(2);
        play('firingSolution');
        scanner.cleanupAfterEncounter();

        expect(tactical.hand.some(card => card.type === 'firingSolutionShot')).toBe(false);
        expect(tactical.deck.some(card => card.type === 'firingSolutionShot')).toBe(false);
    });
});

describe('Plotted Course', () => {
    it('spends 2 Insight, with a ship scanned, to give helm an expendable, high-evasion maneuver', () => {
        const { scanner, science, reveal, play } = createWorld();
        reveal('helm');
        science.gainInsight(2);
        expect(science.insight).toBe(3);

        expect(play('plottedCourse')).toBe(true);

        expect(science.insight).toBe(1);
        expect(scanner.helmState.hand.filter(card => card.type === 'plottedCourseManeuver').length).toBe(1);
        expect(cardDefinitions.plottedCourseManeuver).toMatchObject({ targetType: 'location', system: 'science', traits: ['expendable'], parameters: { cost: 0, evasion: 40 } });
        expect(cardDefinitions.plottedCourse).toMatchObject({ rarity: 'uncommon', parameters: { cost: 1, insightCost: 2 } });
    });

    it('can\'t be played without enough Insight, or without a scanned ship', () => {
        const { scanner, science, reveal, play } = createWorld();
        science.gainInsight(4);
        expect(play('plottedCourse')).toBe(false);
        expect(science.insight).toBe(4);

        reveal('helm');
        science.spendInsight(science.insight - 1);
        expect(play('plottedCourse')).toBe(false);

        expect(scanner.helmState.hand.some(card => card.type === 'plottedCourseManeuver')).toBe(false);
    });

    it('is played from helm\'s hand onto a location: the ship sets off, and is harder to hit while it flies', () => {
        const { state, scanner, science, reveal, play } = createWorld();
        reveal('helm');
        science.gainInsight(1);
        play('plottedCourse');
        const helm = scanner.helmState;
        const card = helm.hand.find(candidate => candidate.type === 'plottedCourseManeuver')!;

        expect(helm.playCard(card.id, 'plottedCourseManeuver', 'location', '0,10')).not.toBeNull();

        expect(helm.evasion).toBe(40);
        expect(helm.activeManeuver!.card).toBe(card);
        const end = scanner.getPosition(state.currentTime + 60_000);
        expect(end.x).toBeCloseTo(0);
        expect(end.y).toBeCloseTo(10);
        // Used up, not put back in the deck.
        expect(helm.hand.some(candidate => candidate.id === card.id)).toBe(false);
        expect(helm.deck.some(candidate => candidate.id === card.id)).toBe(false);
    });

    it('is never sold at a shop, or kept in a deck or hand after an encounter', () => {
        const { scanner, science, reveal, play } = createWorld();
        for (const role of ['helm', 'science', 'tactical', 'engineer'] as const) {
            expect(getShopCardTypes(role)).not.toContain('plottedCourseManeuver');
        }
        expect(getShopCardTypes('science')).toContain('plottedCourse');

        reveal('helm');
        science.gainInsight(1);
        play('plottedCourse');
        scanner.cleanupAfterEncounter();

        expect(scanner.helmState.hand.some(card => card.type === 'plottedCourseManeuver')).toBe(false);
        expect(scanner.helmState.deck.some(card => card.type === 'plottedCourseManeuver')).toBe(false);
    });
});

describe('Active Ping', () => {
    function createPing() {
        const world = createWorld();
        const { state, scanner } = world;
        const addShip = (faction: string, x: number) => {
            const ship = new AiShip(state, { ...shipSetup(faction, x, 0), goal: { type: 'search-and-destroy' }, skill: 1 });
            state.add(ship);
            ship.updateKnownObjects(state.currentTime);
            return ship;
        };
        return { ...world, addShip, ping: () => world.reveal('helm', 'activePing'), scannerKnownTo: (ship: AiShip) => ship.knownObjects.has(scanner.id) };
    }

    it('identifies every crew system of the target, but scans only the one it was played on, for 1 Insight in all', () => {
        const { science, target, reveal } = createPing();

        expect(reveal('tactical', 'activePing')).toBe(true);

        expect(crewRoleNames.every(system => science.hasRevealed(target, system))).toBe(true);
        expect(science.getScannedSystemTarget()).toEqual({ ship: target, system: 'tactical' });
        expect(science.scannedTactical).not.toBeNull();
        expect(science.scannedHelm).toBeNull();
        expect(science.scannedScience).toBeNull();
        expect(science.scannedEngineer).toBeNull();
        expect(science.insight).toBe(1);
    });

    it('lets tactical aim at every system it identified', () => {
        const { scanner, target, reveal } = createPing();
        const setSubTargets = vi.spyOn(scanner.tacticalState, 'setSystemSubTargets');

        reveal('tactical', 'activePing');

        const [targetId, systems] = setSubTargets.mock.lastCall!;
        expect(targetId).toBe(target.id);
        expect([...systems].sort()).toEqual([...crewRoleNames].sort());
    });

    it('lets every hostile ship within range know where this ship is, for 10 seconds', () => {
        const { state, addShip, ping, scannerKnownTo } = createPing();
        const near = addShip('raiders', 150);
        const far = addShip('raiders', 400);
        const friend = addShip('player', 150);
        expect([near, far, friend].some(scannerKnownTo)).toBe(false);
        expect(cardDefinitions.activePing.parameters).toMatchObject({ cost: 3, range: 200, duration: 10 });

        ping();

        expect(scannerKnownTo(near)).toBe(true);
        expect(scannerKnownTo(far)).toBe(false);
        expect(scannerKnownTo(friend)).toBe(false);

        state.currentTime += 9_000;
        near.updateKnownObjects(state.currentTime);
        expect(scannerKnownTo(near)).toBe(true);

        state.currentTime += 1_500;
        near.updateKnownObjects(state.currentTime);
        expect(scannerKnownTo(near)).toBe(false);
    });

    it('does nothing, and warns no one, if the scan is refused', () => {
        const { target, science, addShip, ping, scannerKnownTo } = createPing();
        const near = addShip('raiders', 150);
        target.scienceState.jam();

        expect(ping()).toBe(false);

        expect(scannerKnownTo(near)).toBe(false);
        expect(science.scannedHelm).toBeNull();
    });
});

/** The world, with the target knowing where the scanner is and aiming at it, and ways to leave ghosts for it to find. */
function createHunt() {
    const world = createWorld();
    const { state, scanner, target, play } = world;
    const look = () => target.updateKnownObjects(state.currentTime);
    look();
    target.tacticalState.selectTarget(scanner.id);

    const ghosts = () => [...state.objects.values()].filter((object): object is SensorGhost => object instanceof SensorGhost);

    /** The target scans one of the scanner's ghosts. */
    const scanGhost = () => {
        look();
        const card = new CardState(target.getCardId(), 'passiveScan');
        target.scienceState.adjustPowerLevel(3);
        target.scienceState.addCardToHand(card);
        target.scienceState.playCard(card.id, 'passiveScan', 'scan', `target/${ghosts()[0].id}/0`);
    };

    return { ...world, look, ghosts, scanGhost, isSeen: () => target.knownObjects.has(scanner.id), isJamming: () => scanner.scienceState.isJamming, jam: () => play('jam') };
}

describe('Jam', () => {
    it('hides the ship from hostile ships for 8 seconds, which lose their target', () => {
        const { target, scanner, look, isSeen, jam, wait } = createHunt();
        expect(cardDefinitions.jam.parameters).toMatchObject({ cost: 2, duration: 8 });
        expect(isSeen()).toBe(true);
        expect(target.tacticalState.selectedTargetId).toBe(scanner.id);

        expect(jam()).toBe(true);

        expect(isSeen()).toBe(false);
        target.tacticalState.update(0);
        expect(target.tacticalState.selectedTargetId).toBe('');

        wait(7_750);
        look();
        expect(isSeen()).toBe(false);

        wait(500);
        expect(isSeen()).toBe(true);
    });

    it('doesn\'t hide the ship from its friends', () => {
        const { state, scanner, jam } = createHunt();
        const friend = new AiShip(state, { ...shipSetup('player', 3, 0), goal: { type: 'search-and-destroy' }, skill: 1 });
        state.add(friend);
        friend.updateKnownObjects(state.currentTime);

        jam();

        expect(friend.knownObjects.has(scanner.id)).toBe(true);
    });

    it('starts over if played again', () => {
        const { state, scanner, jam, wait, tile } = createHunt();
        const left = () => tile(scanner, 'science').effects.find(effect => effect.type === 'jammed')!.progress!.endTime - state.currentTime;
        jam();
        wait(4_000);
        expect(left()).toBe(4_000);

        expect(jam()).toBe(true);

        expect(left()).toBe(8_000);
    });

    it('ends as soon as the ship fires', () => {
        const { state, scanner, target, isSeen, jam } = createHunt();
        const tactical = scanner.tacticalState;
        tactical.adjustPowerLevel(5);
        const slot = tactical.slots[0];
        const weapon = new CardState(scanner.getCardId(), 'laserCannon');
        tactical.addCardToHand(weapon);
        tactical.playCard(weapon.id, 'laserCannon', 'weapon-slot', slot.id);
        slot.addCharge(slot.getParameter('totalCharge'), state.currentTime);
        // The shot would destroy the target.
        vi.spyOn(target, 'damage').mockReturnValue(0);
        jam();

        expect(tactical.playWeapon(slot, 'laserCannon', target.id)).not.toBeNull();

        expect(scanner.scienceState.isJamming).toBe(false);
        expect(isSeen()).toBe(true);
    });

    it('tells tactical how long the ship will be hidden for, until it ends', () => {
        const { state, scanner, reveal, jam, wait } = createHunt();
        const tactical = scanner.tacticalState;
        const hiddenFor = () => {
            tactical.update(state.currentTime);
            return tactical.hiddenUntil && tactical.hiddenUntil - state.currentTime;
        };
        expect(hiddenFor()).toBe(0);

        jam();
        expect(hiddenFor()).toBe(8_000);

        wait(3_000);
        reveal('helm', 'passiveListen');
        expect(hiddenFor()).toBe(9_000);

        scanner.scienceState.endJam();
        expect(hiddenFor()).toBe(0);

        jam();
        wait(8_250);
        expect(hiddenFor()).toBe(0);
    });

    it('doesn\'t stop the ship scanning others, or give it away when it does', () => {
        const { reveal, isSeen, jam } = createHunt();
        jam();

        expect(reveal('helm')).toBe(true);

        expect(isSeen()).toBe(false);
    });
});

describe('Passive Listen', () => {
    it('scans, and makes Jam last 4 seconds longer', () => {
        const { state, scanner, science, reveal, jam, tile, wait } = createHunt();
        const left = () => tile(scanner, 'science').effects.find(effect => effect.type === 'jammed')!.progress!.endTime - state.currentTime;
        jam();
        wait(3_000);

        expect(reveal('helm', 'passiveListen')).toBe(true);

        expect(science.scannedHelm).not.toBeNull();
        expect(left()).toBe(9_000);
        expect(cardDefinitions.passiveListen.parameters).toMatchObject({ jamExtension: 4 });
    });

    it('only scans if the ship isn\'t jamming', () => {
        const { science, reveal, isJamming } = createHunt();

        expect(reveal('helm', 'passiveListen')).toBe(true);

        expect(science.scannedHelm).not.toBeNull();
        expect(isJamming()).toBe(false);
    });
});

describe('Active Ping from a ship that\'s hiding', () => {
    it('gives the ship away if it has no ghosts', () => {
        const { reveal, isSeen, isJamming, jam } = createHunt();
        jam();

        reveal('helm', 'activePing');

        expect(isJamming()).toBe(false);
        expect(isSeen()).toBe(true);
    });

    it('gives away its ghosts instead, leaving it hidden', () => {
        const { state, play, reveal, isSeen, ghosts, jam } = createHunt();
        const far = new AiShip(state, { ...shipSetup('raiders', 150, 0), goal: { type: 'search-and-destroy' }, skill: 1 });
        state.add(far);
        jam();
        play('sensorGhost');

        reveal('helm', 'activePing');

        expect(isSeen()).toBe(false);
        expect(far.knownObjects.has(ghosts()[0].id)).toBe(true);
        expect([...far.knownObjects]).not.toContain(ghosts()[0].ownerId);
    });
});

describe('Ghost Fleet', () => {
    it('leaves two ghosts that fly off to either side, even from a ship that\'s still', () => {
        const { state, scanner, play, ghosts } = createHunt();

        expect(play('ghostFleet')).toBe(true);

        const now = state.currentTime;
        const start = scanner.getPosition(now);
        const [left, right] = ghosts().map(ghost => ghost.getPosition(now + 15_000));
        expect(ghosts()).toHaveLength(2);
        // Fifteen seconds at 2 units a second, 60 degrees either side of where the ship is facing.
        for (const at of [left, right]) {
            expect(Math.hypot(at.x - start.x, at.y - start.y)).toBeCloseTo(30, 1);
        }
        expect(Math.hypot(left.x - right.x, left.y - right.y)).toBeCloseTo(30 * Math.sqrt(3), 1);
        expect(cardDefinitions.ghostFleet).toMatchObject({ rarity: 'rare', parameters: { cost: 3, duration: 15 } });
    });
});

describe('Backlash', () => {
    it('takes 2 power from a system that scans a ghost, for 10 seconds', () => {
        const { target, play, scanGhost, ghosts, tile, wait } = createHunt();
        expect(play('backlash')).toBe(true);
        play('sensorGhost');
        scanGhost();

        expect(ghosts()).toHaveLength(0);
        expect(tile(target, 'science').getEffectLevel('polaronBombardment')).toBe(2);
        expect(cardDefinitions.backlash.parameters).toMatchObject({ cost: 1, duration: 15, powerLoss: 2, powerLossDuration: 10 });

        wait(10_250);
        expect(tile(target, 'science').hasEffect('polaronBombardment')).toBe(false);
    });

    it('does nothing once it\'s over, or to a ghost whose time runs out', () => {
        const { state, target, play, scanGhost, ghosts, tile, wait } = createHunt();
        play('backlash');
        play('sensorGhost');
        state.currentTime += 15_100;
        ghosts()[0].tick(0, state.currentTime);
        expect(ghosts()).toHaveLength(0);
        wait(250);

        play('sensorGhost');
        scanGhost();

        expect(ghosts()).toHaveLength(0);
        expect(tile(target, 'science').hasEffect('polaronBombardment')).toBe(false);
    });
});

describe('Ambush', () => {
    /** Fires a laser cannon at the target, and gives the damage that the shot would do. */
    function createAmbush() {
        const hunt = createHunt();
        const { state, scanner, target } = hunt;
        const tactical = scanner.tacticalState;
        tactical.adjustPowerLevel(5);
        const slot = tactical.slots[0];
        const weapon = new CardState(scanner.getCardId(), 'laserCannon');
        tactical.addCardToHand(weapon);
        tactical.playCard(weapon.id, 'laserCannon', 'weapon-slot', slot.id);

        const fire = vi.spyOn(getCardDefinition('laserCannon') as EngineWeaponSlotCardDefinition, 'fire').mockReturnValue(true);
        const shoot = () => {
            slot.addCharge(slot.getParameter('totalCharge'), state.currentTime);
            expect(tactical.playWeapon(slot, 'laserCannon', target.id)).not.toBeNull();
            return fire.mock.lastCall![3].damage!;
        };
        return { ...hunt, slot, shoot };
    }

    afterEach(() => {
        vi.restoreAllMocks();
    });

    it('adds 50% to the damage of shots at a ship that isn\'t aiming at this one, for 6 seconds', () => {
        const { target, slot, shoot, play, wait } = createAmbush();
        target.tacticalState.selectTarget('');
        const usual = shoot();

        expect(play('ambush')).toBe(true);

        const bonus = Math.round(slot.getParameter('damage') / 2);
        expect(shoot()).toBe(usual + bonus);
        expect(cardDefinitions.ambush.parameters).toMatchObject({ cost: 2, duration: 6, damageIncrease: 50 });

        wait(6_250);
        expect(shoot()).toBe(usual);
    });

    it('adds nothing against a ship that\'s aiming at this one', () => {
        const { shoot, play } = createAmbush();
        const usual = shoot();

        play('ambush');

        expect(shoot()).toBe(usual);
    });
});
