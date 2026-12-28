import { crewRoleNames, type CrewRoleName } from 'common-data/features/ships/types/CrewRole';
import { hostileToPlayer } from 'src/campaign/factions';
import { CardState } from 'src/state/CardState';
import { listenToHails, seededRandom, setupGameRoom, startCampaign } from 'src/testUtils';
import { describe, expect, it } from 'vitest';
import { Encounter } from './Encounter';
import { getDefaultNode } from './EncounterRegistry';
import type { CardType } from 'common-data/features/cards/utils/cardDefinitions';
import type { EncounterOutcome, ObjectiveInfo } from 'common-data/features/sectors/types/ObjectiveInfo';
import type { AiShip } from 'src/state/AiShip';
import type { PlayerShip } from 'src/state/PlayerShip';

const rooms = setupGameRoom();

/** An encounter that exposes the helpers that every encounter has, so each can be tried out on its own. */
class HelpfulEncounter extends Encounter {
    protected override readonly factions = [hostileToPlayer('them')];
    readonly happened: string[] = [];
    readonly removed: string[] = [];
    ticks = 0;
    readonly harriers = this.track<AiShip>();

    protected populate(): void {}

    happenAfter(delayMs: number, what: string) {
        return this.after(delayMs, () => this.happened.push(what));
    }

    happenEvery(intervalMs: number, what: string, firstAfterMs?: number) {
        return this.every(intervalMs, () => this.happened.push(what), firstAfterMs);
    }

    happenAfterOutcome(delayMs: number, what: string) {
        return this.afterOutcome(delayMs, () => this.happened.push(what));
    }

    spawnHarriers(count: number) {
        const harriers = this.spawnShips('them', Array.from({ length: count }, () => ({ design: 'harrier' as const })));
        this.harriers.add(...harriers);
        return harriers;
    }

    keep(role: CrewRoleName, cardType: CardType, options?: { isSpendable?: boolean }) {
        return this.keepInHand(role, cardType, options);
    }

    hint(role: CrewRoleName, text: string, cardType?: CardType) {
        this.coach(role, text, cardType);
    }

    clearHints(role?: CrewRoleName) {
        this.clearCoaching(role);
    }

    release(cards: CardState[]) {
        this.stopKeeping(cards);
    }

    say(text: string) {
        this.hail('Someone', text);
    }

    finish(outcome?: EncounterOutcome) {
        this.complete(outcome);
    }

    finishAfter(delayMs: number) {
        this.after(delayMs, () => this.complete());
    }

    changeObjective(objective: ObjectiveInfo) {
        this.setObjective(objective);
    }

    protected override tick(): void {
        this.ticks++;
    }

    protected override onObjectRemoved(object: { id: string }): void {
        // The groups are already up to date.
        this.removed.push(`${object.id}:${this.harriers.has(object as AiShip) ? 'tracked' : 'gone'}`);
    }
}

function createEncounter() {
    const state = rooms.createState(seededRandom(3));
    const { campaign, ships } = startCampaign(state);
    campaign.devLoadEncounter('skirmish');

    const encounter = new HelpfulEncounter(state, getDefaultNode('skirmish'));
    Object.assign(campaign, { encounter });
    encounter.start();

    /** Moves game time on, and has the encounter catch up. */
    const wait = (ms: number) => {
        state.currentTime += ms;
        campaign.tick(0);
    };

    return { state, campaign, encounter, ship: ships[0], wait };
}

describe('Encounter timers', () => {
    it('run something once, after a while in game time', () => {
        const { encounter, wait } = createEncounter();
        encounter.happenAfter(5000, 'once');

        wait(4999);
        expect(encounter.happened).toEqual([]);

        wait(1);
        expect(encounter.happened).toEqual(['once']);

        wait(5000);
        expect(encounter.happened).toEqual(['once']);
    });

    it('run something every so often, only once however far the game jumps ahead', () => {
        const { encounter, wait } = createEncounter();
        encounter.happenEvery(1000, 'tick');

        wait(999);
        expect(encounter.happened).toEqual([]);

        wait(1);
        wait(1000);
        expect(encounter.happened).toEqual(['tick', 'tick']);

        wait(10_000);
        expect(encounter.happened).toHaveLength(3);
    });

    it('can start a repeating one sooner than its interval', () => {
        const { encounter, wait } = createEncounter();
        encounter.happenEvery(1000, 'tick', 0);

        wait(0);
        expect(encounter.happened).toEqual(['tick']);
    });

    it('can be cancelled', () => {
        const { encounter, wait } = createEncounter();
        encounter.happenAfter(1000, 'once').cancel();
        const repeating = encounter.happenEvery(1000, 'tick');

        wait(1000);
        repeating.cancel();
        wait(1000);

        expect(encounter.happened).toEqual(['tick']);
    });

    it('stop once the encounter is decided', () => {
        const { encounter, wait } = createEncounter();
        encounter.happenAfter(1000, 'once');
        encounter.happenEvery(1000, 'tick');

        encounter.finish();
        encounter.happenAfter(1000, 'too late');
        wait(1000);

        expect(encounter.happened).toEqual([]);
    });
});

describe('Encounter timers for after the outcome', () => {
    for (const outcome of ['success', 'failure'] as const) {
        it(`run something once, a while after a ${outcome}, in game time`, () => {
            const { encounter, wait } = createEncounter();
            encounter.finish(outcome);
            encounter.happenAfterOutcome(5000, 'departs');

            wait(4999);
            expect(encounter.happened).toEqual([]);

            wait(1);
            expect(encounter.happened).toEqual(['departs']);

            wait(5000);
            expect(encounter.happened).toEqual(['departs']);
        });
    }

    it('don\'t start counting until there is an outcome, however long before it they were set', () => {
        const { encounter, wait } = createEncounter();
        encounter.happenAfterOutcome(1000, 'departs');

        wait(60_000);
        expect(encounter.happened).toEqual([]);

        encounter.finish();
        wait(999);
        expect(encounter.happened).toEqual([]);

        wait(1);
        expect(encounter.happened).toEqual(['departs']);
    });

    it('can be cancelled, before or after the outcome', () => {
        const { encounter, wait } = createEncounter();
        encounter.happenAfterOutcome(1000, 'first').cancel();
        const second = encounter.happenAfterOutcome(1000, 'second');

        encounter.finish();
        second.cancel();
        wait(1000);

        expect(encounter.happened).toEqual([]);
    });

    it('don\'t run once the crew has left', () => {
        const { campaign, encounter, wait } = createEncounter();
        encounter.finish();
        encounter.happenAfterOutcome(1000, 'too late');

        campaign.devLoadEncounter('skirmish');
        wait(1000);

        expect(encounter.happened).toEqual([]);
    });
});

describe('Encounter once it is decided', () => {
    it('is no longer ticked, though its last words still get said', () => {
        const { state, encounter, wait } = createEncounter();
        wait(100);
        expect(encounter.ticks).toBe(1);

        encounter.finish();
        encounter.say('We held.');
        encounter.say('Safe travels.');

        expect(listenToHails(state, 30_000).map(({ text }) => text)).toEqual(['Safe travels.']);
        expect(encounter.ticks).toBe(1);
    });

    it('isn\'t ticked again if it was a timer that decided it', () => {
        const { encounter, wait } = createEncounter();
        encounter.finishAfter(1000);

        wait(1000);

        expect(encounter.isComplete).toBe(true);
        expect(encounter.ticks).toBe(0);
    });

    it('doesn\'t hear of objects leaving the game, though they still drop out of their groups', () => {
        const { encounter } = createEncounter();
        const [first, second, third] = encounter.spawnHarriers(3);
        first.destroy();

        encounter.finish();
        second.destroy();

        expect(encounter.harriers.all).toEqual([third]);
        expect(encounter.removed).toEqual([`${first.id}:gone`]);
    });
});

describe('Encounter hails', () => {
    it('are cut off by a failure, along with any still waiting to be said, and what is said after it goes up straight away', () => {
        const { state, encounter } = createEncounter();
        encounter.say('We can hold.');
        encounter.say('We\'re still holding.');

        encounter.finish('failure');
        expect(state.hail).toBeNull();

        encounter.say('We couldn\'t hold.');
        expect(state.hail).toMatchObject({ text: 'We couldn\'t hold.' });
        expect(listenToHails(state, 30_000)).toEqual([]);
    });

    it('carry on after a success, and are all said before what is said after it', () => {
        const { state, encounter } = createEncounter();
        encounter.say('We can hold.');
        encounter.say('We\'re still holding.');

        encounter.finish('success');
        encounter.say('We held.');

        expect(state.hail).toMatchObject({ text: 'We can hold.' });
        expect(listenToHails(state, 30_000).map(({ text }) => text)).toEqual(['We\'re still holding.', 'We held.']);
    });
});

describe('Encounter tracked objects', () => {
    it('drop out of their group as they leave the game, however they go, before the encounter hears of it', () => {
        const { encounter } = createEncounter();
        const [first, second, third] = encounter.spawnHarriers(3);
        expect(encounter.harriers.size).toBe(3);

        first.destroy();
        second.depart();

        expect(encounter.harriers.all).toEqual([third]);
        expect(encounter.removed).toEqual([`${first.id}:gone`, `${second.id}:gone`]);
    });

    it('can be gone through while they leave', () => {
        const { encounter } = createEncounter();
        encounter.spawnHarriers(3);

        for (const harrier of encounter.harriers) {
            harrier.destroy();
        }

        expect(encounter.harriers.size).toBe(0);
    });
});

describe('Encounter cards kept in hand', () => {
    it('are dealt to the crew member, and come back each time they are played', () => {
        const { ship, encounter } = createEncounter();
        const engineer = ship.engineerState;
        const [card] = encounter.keep('engineer', 'extendShields');

        expect(engineer.hand).toContain(card);
        Object.assign(engineer, { powerLevel: 5 });

        for (let i = 0; i < 3; i++) {
            expect(engineer.playCard(card.id, 'extendShields', 'no-target', '')).not.toBeNull();
            expect(engineer.hand.filter(candidate => candidate.type === 'extendShields')).toEqual([card]);
        }

        expect(engineer.deck).not.toContain(card);
    });

    it('can\'t be discarded or spent', () => {
        const { ship, encounter } = createEncounter();
        const tactical = ship.tacticalState;
        const [card] = encounter.keep('tactical', 'powerCell');
        Object.assign(tactical, { powerLevel: 5 });
        tactical.slots[0].insertCard(new CardState(ship.getCardId(), 'laserArray'), 0);

        expect(tactical.discardCard(card.id)).toBe(false);
        tactical.discard(100);
        expect([...tactical.hand]).toEqual([card]);

        expect(tactical.chargeWeaponSlot(card.id, tactical.slots[0].id)).toBe(false);
        expect(tactical.slots[0].charge).toBe(0);
    });

    it('can be spent, coming back each time, if they are spendable, but still not discarded', () => {
        const { ship, encounter } = createEncounter();
        const tactical = ship.tacticalState;
        const [card] = encounter.keep('tactical', 'powerCell', { isSpendable: true });
        Object.assign(tactical, { powerLevel: 5 });
        const [slot] = tactical.slots;
        slot.insertCard(new CardState(ship.getCardId(), 'laserArray'), 0);

        expect(tactical.discardCard(card.id)).toBe(false);
        tactical.discard(100);
        expect([...tactical.hand]).toEqual([card]);

        let charge = 0;
        while (!slot.hasBeenFullyCharged) {
            expect(tactical.chargeWeaponSlot(card.id, slot.id)).toBe(true);
            expect(slot.charge).toBeGreaterThan(charge);
            charge = slot.charge;
            expect([...tactical.hand]).toEqual([card]);
        }

        expect(tactical.deck).not.toContain(card);

        encounter.release([card]);
        expect([...tactical.hand]).toEqual([]);
    });

    it('fill a Laser Array in two uses of one Power Cell: played on it, then spent on charging it', () => {
        const { ship, encounter } = createEncounter();
        const tactical = ship.tacticalState;
        const [array] = encounter.keep('tactical', 'laserArray');
        const [cell] = encounter.keep('tactical', 'powerCell', { isSpendable: true });
        Object.assign(tactical, { powerLevel: 5 });
        const [slot] = tactical.slots;

        expect(tactical.playCard(array.id, 'laserArray', 'weapon-slot', slot.id)).not.toBeNull();
        expect(tactical.playCard(cell.id, 'powerCell', 'weapon', slot.id)).not.toBeNull();
        expect(slot.hasBeenFullyCharged).toBe(false);
        expect(tactical.chargeWeaponSlot(cell.id, slot.id)).toBe(true);
        expect(slot.hasBeenFullyCharged).toBe(true);
    });

    it('add to repairs each time, if they are spendable', () => {
        const { ship, encounter } = createEncounter();
        const engineer = ship.engineerState;
        const [feed] = encounter.keep('engineer', 'priorityFeed', { isSpendable: true });
        Object.assign(engineer, { powerLevel: 5, repairCapacity: 0 });

        for (const capacity of [1, 2, 3]) {
            expect(engineer.playCard(feed.id, 'priorityFeed', 'system', 'repair')).not.toBeNull();
            expect(engineer.repairCapacity).toBe(capacity);
            expect(engineer.hand).toContain(feed);
        }
    });

    it('come back when they are used up from a slot', () => {
        const { ship, encounter } = createEncounter();
        const science = ship.scienceState;
        const [card] = encounter.keep('science', 'tetryonScan');
        Object.assign(science, { powerLevel: 5 });

        expect(science.playCard(card.id, 'tetryonScan', 'scan', 'deflector/substance')).not.toBeNull();
        expect(science.hand).not.toContain(card);

        science.unmountSubstanceCard();

        expect(science.hand).toContain(card);
        expect(science.deck).not.toContain(card);
    });

    it('can\'t be discarded', () => {
        const { ship, encounter } = createEncounter();
        const [card] = encounter.keep('engineer', 'extendShields');

        expect(ship.engineerState.discardCard(card.id)).toBe(false);
        ship.engineerState.discard(10);

        expect(ship.engineerState.hand).toContain(card);
    });

    it('go once they are no longer kept: straight away from the hand, or once used up from a slot', () => {
        const { ship, encounter } = createEncounter();
        const science = ship.scienceState;
        const [inHand] = encounter.keep('science', 'polaronScan');
        const [inSlot] = encounter.keep('science', 'tetryonScan');
        Object.assign(science, { powerLevel: 5 });
        science.playCard(inSlot.id, 'tetryonScan', 'scan', 'deflector/substance');

        encounter.release([inHand, inSlot]);
        expect(science.hand).not.toContain(inHand);

        science.unmountSubstanceCard();
        expect(science.hand).not.toContain(inSlot);
        expect(science.deck).not.toContain(inSlot);
    });

    it('are gone once the encounter is over', () => {
        const { campaign, ship, encounter } = createEncounter();
        const [card] = encounter.keep('engineer', 'extendShields');

        campaign.devLoadEncounter('repairStation');

        expect(ship.engineerState.hand).not.toContain(card);
        expect(ship.engineerState.deck).not.toContain(card);
    });
});

describe('Encounter coaching', () => {
    const getCoaching = (ship: PlayerShip) => crewRoleNames.map(role => ship.getCrewSystem(role).coaching?.text ?? null);

    it('shows a hint to one crew member only, until it\'s replaced', () => {
        const { ship, encounter } = createEncounter();

        encounter.hint('science', 'Drag it', 'passiveScan');
        expect(getCoaching(ship)).toEqual(crewRoleNames.map(role => role === 'science' ? 'Drag it' : null));
        expect(ship.scienceState.coaching).toMatchObject({ text: 'Drag it', cardType: 'passiveScan' });

        encounter.hint('science', 'Look up');
        expect(ship.scienceState.coaching).toMatchObject({ text: 'Look up', cardType: null });
    });

    it('is cleared for one crew member, or for everyone', () => {
        const { ship, encounter } = createEncounter();
        for (const role of crewRoleNames) {
            encounter.hint(role, role);
        }

        encounter.clearHints('helm');
        expect(getCoaching(ship)).toEqual(crewRoleNames.map(role => role === 'helm' ? null : role));

        encounter.clearHints();
        expect(getCoaching(ship)).toEqual([null, null, null, null]);
    });

    it('is gone once the encounter is over', () => {
        const { campaign, ship, encounter } = createEncounter();
        encounter.hint('helm', 'Play it');

        campaign.devLoadEncounter('skirmish');

        expect(getCoaching(ship)).toEqual([null, null, null, null]);
    });
});

describe('Encounter objective', () => {
    it('can be changed: the viewscreen and the summary show the new one, and the node keeps the old', () => {
        const { state, encounter } = createEncounter();
        expect(state.objective?.type).toBe('clear');

        encounter.changeObjective({ type: 'protect', subject: 'the keepers\' boat' });

        expect({ type: state.objective?.type, subject: state.objective?.subject }).toEqual({ type: 'protect', subject: 'the keepers\' boat' });
        expect(state.encounter?.objective).toEqual({ type: 'protect', subject: 'the keepers\' boat' });
        expect(encounter.node.objective).toEqual({ type: 'clear' });
    });

    it('can go through a series of trials', () => {
        const { state, encounter } = createEncounter();

        for (const index of [1, 2]) {
            encounter.changeObjective({ type: 'trial', index, count: 2, text: `Do thing ${index}` });
            expect(state.objective).toMatchObject({ type: 'trial', index, count: 2, text: `Do thing ${index}`, subject: '' });
        }
    });

    it('is the next encounter\'s own once this one is over', () => {
        const { state, campaign, encounter } = createEncounter();
        encounter.changeObjective({ type: 'protect', subject: 'the keepers\' boat' });

        campaign.devLoadEncounter('skirmish');

        expect(state.objective?.type).toBe('clear');
        expect(state.objective?.subject).toBe('');
    });
});
