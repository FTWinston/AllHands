import { RelationshipType } from 'common-data/features/space/types/RelationshipType';
import { hostileToPlayer, playerFactionId } from 'src/campaign/factions';
import { MotionKeyframe } from 'src/state/MotionKeyframe';
import { ObjectiveState } from 'src/state/ObjectiveState';
import { seededRandom, setupGameRoom, startCampaign } from 'src/testUtils';
import { getHostileShips } from 'src/utils/shipQueries';
import { describe, expect, it } from 'vitest';
import { Encounter } from './Encounter';
import { createEncounter as createEncounterFromNode, getDefaultNode } from './EncounterRegistry';
import { defaultExpectedDurationMs } from './ObjectiveProgress';
import type { ObjectiveInfo } from 'common-data/features/sectors/types/ObjectiveInfo';
import type { ShipDesign } from 'src/campaign/shipDesigns';
import type { GameObject } from 'src/state/GameObject';

const rooms = setupGameRoom();

/** An encounter that starts empty, and lets each test spawn what it needs, name the objective's subject and set the music's progress. */
class MusicalEncounter extends Encounter {
    protected override readonly factions = [hostileToPlayer('them')];

    protected populate(): void {}

    spawn(count: number, design: ShipDesign = 'harrier') {
        return this.spawnShips('them', Array.from({ length: count }, () => ({ design })));
    }

    spawnAt(x: number, y: number, design: ShipDesign = 'harrier') {
        return this.spawnShips('them', [{ design, position: { x, y, angle: 0 } }])[0];
    }

    name(subject: GameObject) {
        this.setObjectiveSubject(subject);
    }

    setProgress(progress: number) {
        this.setMusicProgress(progress);
    }

    changeObjective(objective: ObjectiveInfo) {
        this.setObjective(objective);
    }

    finish() {
        this.complete();
    }
}

function createEncounter(objective: ObjectiveInfo, expectedDurationMs?: number) {
    const state = rooms.createState(seededRandom(3));
    const { campaign, ships: [ship] } = startCampaign(state);
    campaign.devLoadEncounter('skirmish');

    const encounter = new MusicalEncounter(state, { ...getDefaultNode('skirmish'), objective });
    if (expectedDurationMs !== undefined) {
        encounter.expectedDurationMs = expectedDurationMs;
    }
    Object.assign(campaign, { encounter });

    // Clear away the skirmish's own ships, so each test starts with nothing but the player ship.
    for (const hostile of getHostileShips(state)) {
        hostile.destroy();
    }

    state.objective = new ObjectiveState(objective);
    encounter.start();

    /** Moves game time on, and has the encounter catch up. */
    const wait = (ms = 0) => {
        state.currentTime += ms;
        campaign.tick(0);
    };

    return { state, campaign, encounter, ship, wait };
}

describe('Encounter music progress', () => {
    it('starts at 0', () => {
        const { state, wait } = createEncounter({ type: 'clear' });
        wait();

        expect(state.musicProgress).toBe(0);
    });

    it('goes by the time held out, for survive', () => {
        const { state, wait } = createEncounter({ type: 'survive', durationMs: 60_000 });

        wait(15_000);
        expect(state.musicProgress).toBe(0.25);

        wait(45_000);
        expect(state.musicProgress).toBe(1);
    });

    it('is in whole hundredths', () => {
        const { state, wait } = createEncounter({ type: 'survive', durationMs: 60_000 });

        wait(20_000);

        expect(state.musicProgress).toBe(0.33);
    });

    it('goes by the share of hostile ships gone, for clear, counting every one seen during the encounter', () => {
        const { state, encounter, wait } = createEncounter({ type: 'clear' });
        const [first, second] = encounter.spawn(4);
        wait();
        expect(state.musicProgress).toBe(0);

        first.destroy();
        wait();
        expect(state.musicProgress).toBe(0.25);

        second.depart();
        wait();
        expect(state.musicProgress).toBe(0.5);

        // Reinforcements make it 2 gone of 6, but it never goes back.
        encounter.spawn(2);
        wait();
        expect(state.musicProgress).toBe(0.5);

        getHostileShips(state)[0].destroy();
        getHostileShips(state)[0].destroy();
        wait();
        expect(state.musicProgress).toBe(0.66);
    });

    it('counts hostile ships that stop being hostile as gone, for clear', () => {
        const { state, encounter, wait } = createEncounter({ type: 'clear' });
        encounter.spawn(2);
        wait();

        state.factionRegistry.setRelationship('them', playerFactionId, RelationshipType.Neutral);
        wait();

        expect(state.musicProgress).toBe(1);
    });

    it('goes by how much hull the boss has lost, for boss, and is complete once it\'s gone', () => {
        const { state, encounter, wait } = createEncounter({ type: 'boss' });
        const [boss] = encounter.spawn(1, 'flagship');
        encounter.spawn(2);
        encounter.name(boss);
        wait();
        expect(state.musicProgress).toBe(0);

        const hull = boss.hullState;
        hull.adjustHealth(-hull.maxHealth / 2);
        wait();
        expect(state.musicProgress).toBeCloseTo(1 - hull.health / hull.maxHealth, 1);
        expect(state.musicProgress).toBeGreaterThan(0.4);

        boss.destroy();
        wait();
        expect(state.musicProgress).toBe(1);
    });

    it('counts as clear for boss, until the boss is named', () => {
        const { state, encounter, wait } = createEncounter({ type: 'boss' });
        const [escort] = encounter.spawn(2);
        wait();

        escort.destroy();
        wait();

        expect(state.musicProgress).toBe(0.5);
    });

    it('goes by how much health the subject\'s crew systems have lost, for disable', () => {
        const { state, encounter, wait } = createEncounter({ type: 'disable', subject: 'Them' });
        const [subject] = encounter.spawn(1);
        encounter.name(subject);
        wait();
        expect(state.musicProgress).toBe(0);

        // One crew system out of four is out.
        subject.helmState.adjustHealth(-subject.helmState.maxHealth);
        wait();
        expect(state.musicProgress).toBe(0.25);

        // The hull doesn't count.
        subject.hullState.adjustHealth(-subject.hullState.maxHealth / 2);
        wait();
        expect(state.musicProgress).toBe(0.25);

        // Nor does the reroute put it back.
        subject.helmState.adjustHealth(subject.helmState.maxHealth);
        wait();
        expect(state.musicProgress).toBe(0.25);
    });

    it('goes by the share of the distance to the subject covered, for reach, and moving away doesn\'t take it back', () => {
        const { state, encounter, ship, wait } = createEncounter({ type: 'reach', subject: 'The relay' });
        const start = ship.getPosition(state.currentTime);
        const relay = encounter.spawnAt(start.x + 100, start.y);
        encounter.name(relay);
        wait();
        expect(state.musicProgress).toBe(0);

        ship.setMotion(new MotionKeyframe(state.currentTime, start.x + 40, start.y, 0));
        wait();
        expect(state.musicProgress).toBe(0.4);

        ship.setMotion(new MotionKeyframe(state.currentTime, start.x - 50, start.y, 0));
        wait();
        expect(state.musicProgress).toBe(0.4);

        ship.setMotion(new MotionKeyframe(state.currentTime, start.x + 100, start.y, 0));
        wait();
        expect(state.musicProgress).toBe(1);
    });

    for (const objective of [{ type: 'protect', subject: 'Them' }, { type: 'recover', subject: 'It' }] as const) {
        it(`goes by the time spent out of the encounter's expected duration, for ${objective.type}`, () => {
            const { state, wait } = createEncounter(objective, 100_000);

            wait(25_000);
            expect(state.musicProgress).toBe(0.25);

            wait(100_000);
            expect(state.musicProgress).toBe(1);
        });
    }

    it('goes by the share of the trials passed, however long the current one takes', () => {
        const { state, wait } = createEncounter({ type: 'trial', index: 3, count: 8, text: 'Try something' }, 100_000);

        wait(50_000);

        expect(state.musicProgress).toBe(0.25);
    });

    it('goes by time for disable and reach, until the subject is named', () => {
        for (const objective of [{ type: 'disable', subject: 'Them' }, { type: 'reach', subject: 'There' }] as const) {
            const { state, wait } = createEncounter(objective, 100_000);

            wait(50_000);

            expect(state.musicProgress).toBe(0.5);
        }
    });

    it('expects an encounter to last the default duration, unless it says otherwise', () => {
        const { state, wait } = createEncounter({ type: 'protect', subject: 'Them' });

        wait(defaultExpectedDurationMs / 2);

        expect(state.musicProgress).toBe(0.5);
    });

    it('follows the objective when it changes, without going back', () => {
        const { state, encounter, wait } = createEncounter({ type: 'protect', subject: 'Them' }, 100_000);
        wait(50_000);

        encounter.changeObjective({ type: 'clear' });
        const [first] = encounter.spawn(4);
        wait();
        expect(state.musicProgress).toBe(0.5);

        first.destroy();
        getHostileShips(state)[0].destroy();
        getHostileShips(state)[0].destroy();
        wait();
        expect(state.musicProgress).toBe(0.75);
    });

    it('stops once the encounter is decided', () => {
        const { state, encounter, wait } = createEncounter({ type: 'survive', durationMs: 60_000 });
        wait(30_000);

        encounter.finish();
        wait(15_000);

        expect(state.musicProgress).toBe(0.5);
    });

    it('is 0 at a station, which has no objective', () => {
        const state = rooms.createState(seededRandom(3));
        const { campaign } = startCampaign(state);
        campaign.devLoadEncounter('repairStation');

        state.currentTime += 100_000;
        campaign.tick(0);

        expect(state.musicProgress).toBe(0);
    });
});

describe('Encounter setting its own music progress', () => {
    it('takes over from progress towards the objective, back as well as forwards', () => {
        const { state, encounter, wait } = createEncounter({ type: 'survive', durationMs: 60_000 });
        wait(30_000);

        encounter.setProgress(0.8);
        expect(state.musicProgress).toBe(0.8);

        encounter.setProgress(0.25);
        wait(20_000);
        expect(state.musicProgress).toBe(0.25);
    });

    it('is between 0 and 1, in hundredths', () => {
        const { state, encounter } = createEncounter({ type: 'clear' });

        encounter.setProgress(0.456);
        expect(state.musicProgress).toBe(0.45);

        encounter.setProgress(-1);
        expect(state.musicProgress).toBe(0);

        encounter.setProgress(2);
        expect(state.musicProgress).toBe(1);
    });

    it('is reset when the encounter ends, and the next one follows its own objective again', () => {
        const { state, campaign, encounter, wait } = createEncounter({ type: 'survive', durationMs: 60_000 });
        encounter.setProgress(0.75);
        wait(30_000);

        // Loading another encounter tears this one down first.
        campaign.devLoadEncounter('skirmish');
        expect(state.musicProgress).toBe(0);

        state.musicProgress = 0.5;
        const next = new MusicalEncounter(state, getDefaultNode('skirmish'));
        Object.assign(campaign, { encounter: next });
        next.start();
        expect(state.musicProgress).toBe(0);

        const [first] = next.spawn(2);
        campaign.tick(0);
        first.destroy();
        campaign.tick(0);
        expect(state.musicProgress).toBe(0.5);
    });
});

describe('Encounter expected duration', () => {
    it('comes from the definition, or is the default', () => {
        const state = rooms.createState(seededRandom(3));
        startCampaign(state);

        expect(createEncounterFromNode(state, getDefaultNode('lastShuttleOut')).expectedDurationMs).toBe(240_000);
        expect(createEncounterFromNode(state, getDefaultNode('slowBoat')).expectedDurationMs).toBe(defaultExpectedDurationMs);
    });
});

describe('Boss encounter music progress', () => {
    it('follows the boss\'s hull', () => {
        const state = rooms.createState(seededRandom(3));
        const { campaign } = startCampaign(state);
        campaign.devLoadEncounter('bossB');

        const boss = getHostileShips(state).find(ship => ship.name === 'Boss B')!;
        boss.hullState.adjustHealth(-boss.hullState.maxHealth / 2);
        campaign.tick(0);

        expect(state.musicProgress).toBeGreaterThan(0.4);
        expect(state.musicProgress).toBeLessThan(0.6);
    });
});
