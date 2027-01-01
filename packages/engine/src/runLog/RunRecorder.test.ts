import { ExtraTraitType } from 'common-data/features/cards/types/ExtraTraitType';
import { crewRoleNames, type CrewRoleName } from 'common-data/features/ships/types/CrewRole';
import { Campaign } from 'src/campaign/Campaign';
import { playerFactionId } from 'src/campaign/factions';
import { playerShipSetup } from 'src/campaign/playerShipSetup';
import { crewCommands, type CrewCommand } from 'src/commands/crewCommands';
import { CardState } from 'src/state/CardState';
import { PlayerShip } from 'src/state/PlayerShip';
import { leaveSectorStart, seededRandom, settleRewards, setupGameRoom } from 'src/testUtils';
import { describe, expect, it, vi } from 'vitest';
import { createMemoryRunLog, type RunLogEntry } from './RunLog';
import { RunRecorder } from './RunRecorder';
import type { EncounterOutcome } from 'common-data/features/sectors/types/ObjectiveInfo';
import type { EncounterId } from 'common-data/features/sectors/types/SectorNodeInfo';
import type { GameClient } from 'src/types/GameClient';

const rooms = setupGameRoom();

type EntryOf<T extends RunLogEntry['type']> = Extract<RunLogEntry, { type: T }>;

/** A campaign that's being recorded from the start, as `GameRoom` does. */
function createRecordedCampaign(openingEncounterId?: EncounterId) {
    const state = rooms.createState(seededRandom(11));
    state.initFactions([{ id: playerFactionId }], playerFactionId);
    const ship = new PlayerShip(state, playerShipSetup);
    state.add(ship);

    const campaign = new Campaign(state);
    const log = createMemoryRunLog();
    const recorder = new RunRecorder(log, campaign, { runId: 'abc', source: 'test', seed: 11 });
    campaign.start(openingEncounterId);

    const entries = <T extends RunLogEntry['type']>(type: T) => log.entries.filter((entry): entry is EntryOf<T> => entry.type === type);

    /** Carries out a crew command, recording it, as `GameRoom` does. */
    const send = (role: CrewRoleName, type: keyof typeof crewCommands, message: unknown) => {
        const noteResult = recorder.commandSent(ship, role, type, message);
        const accepted = (crewCommands[type] as CrewCommand<unknown>).run({ state, campaign, client: {} as GameClient, ship, role, system: ship.getCrewSystem(role) }, message);
        noteResult(accepted);
        return accepted;
    };

    const complete = (outcome: EncounterOutcome, score?: number) => {
        (campaign.activeEncounter as unknown as { complete(outcome: EncounterOutcome, score?: number): void }).complete(outcome, score);
    };

    return { state, campaign, ship, log, recorder, entries, send, complete };
}

/** As above, in the middle of a fight, where nobody draws or loses cards by themselves. */
function createRecordedFight() {
    const recorded = createRecordedCampaign();
    recorded.campaign.devLoadEncounter('survive');
    // Nothing but the test happens to the crew's hands.
    recorded.state.tick(0);
    return recorded;
}

describe('RunRecorder', () => {
    it('starts with what is needed to tell runs apart, and nothing about who is playing', () => {
        const { log } = createRecordedCampaign();

        expect(log.entries[0]).toMatchObject({ type: 'runStarted', version: 1, runId: 'abc', source: 'test', seed: 11, timeScale: 1, t: 0 });
        const [{ decks }] = (log.entries[0] as EntryOf<'runStarted'>).ships;
        expect(decks.helm).toEqual([...playerShipSetup.helm.cards].sort());
        expect(log.entries[1]).toMatchObject({ type: 'sectorEntered', sector: 1 });
    });

    it('records an encounter that the run opens with as in sector 0, but not as one that dev tools started', () => {
        const { campaign, ship, complete, entries, log } = createRecordedCampaign('skirmish');
        complete('success');
        campaign.warpAway(ship);

        expect(entries('encounterStarted')).toMatchObject([{ sector: 0, encounterId: 'skirmish', standalone: false }]);
        expect(entries('encounterDecided')).toMatchObject([{ sector: 0, outcome: 'success' }]);
        const types = log.entries.map(entry => entry.type);
        expect(types.indexOf('encounterLeft')).toBeLessThan(types.indexOf('sectorEntered'));
        expect(entries('sectorEntered')).toMatchObject([{ sector: 1 }]);
    });

    it('records everything offered at the first station, and what was taken from it', () => {
        const { campaign, ship, entries } = createRecordedCampaign();
        campaign.dismissMessage();

        const offers = entries('offered');
        expect(offers.map(offer => offer.chooser)).toEqual([...crewRoleNames]);
        expect(offers.every(offer => offer.kind === 'outfitting' && offer.options.length === 3)).toBe(true);

        const pick = ship.outfitPicks.find(offer => offer.role === 'science')!;
        const type = pick.card.type;
        campaign.economy.takeOutfitCard(ship, 'science', pick.card.id);

        const scienceOffer = offers.find(offer => offer.chooser === 'science')!;
        expect(entries('taken')).toMatchObject([{ offerId: scienceOffer.offerId, kind: 'outfitting', cards: [{ role: 'science', type }] }]);
        expect(scienceOffer.options).toContainEqual([{ role: 'science', type }]);
        // A station has no objective.
        expect(entries('encounterDecided')).toEqual([]);
    });

    it('follows the route from the map, through an encounter, to its salvage', () => {
        const { state, campaign, ship, entries, complete } = createRecordedCampaign();
        leaveSectorStart(campaign);

        const [{ routes }] = entries('routesOffered');
        expect(routes.map(route => route.nodeId)).toEqual([...state.map!.availableNodeIds]);

        const fight = routes.find(route => route.kind === 'combat')!;
        campaign.selectRoute(ship, fight.nodeId);
        expect(entries('routeChosen')).toMatchObject([{ route: fight }]);
        expect(entries('encounterStarted').at(-1)).toMatchObject({ encounterId: fight.encounterId, sector: 1, standalone: false });

        state.tick(1000);
        complete('success', 0.5);
        const [decided] = entries('encounterDecided');
        expect(decided).toMatchObject({ outcome: 'success', score: 0.5, gameMs: 1000 });
        // Including what it was just paid.
        expect(decided.ships[0].antimatter).toBe(ship.antimatter);
        expect(ship.antimatter).toBeGreaterThan(0);

        campaign.warpAway(ship);
        expect(entries('encounterLeft').at(-1)).toMatchObject({ encounterId: fight.encounterId, exit: 'warpedAway' });

        const salvage = entries('offered').at(-1)!;
        expect(salvage).toMatchObject({ kind: 'salvage', chooser: ship.salvageChooser });
        campaign.economy.scrapSalvage(ship, ship.salvageChooser as CrewRoleName);
        expect(entries('taken').at(-1)).toMatchObject({ offerId: salvage.offerId, cards: [], antimatter: ship.antimatter });
    });

    it('records shops', () => {
        const { campaign, ship, entries } = createRecordedCampaign();
        leaveSectorStart(campaign);
        campaign.devLoadEncounter('armsDealer');

        const shop = entries('offered').at(-1)!;
        expect(shop).toMatchObject({ kind: 'shop', chooser: 'tactical' });
        expect(shop.options).toEqual(ship.tacticalState.shopCards.map(card => [{ role: 'tactical', type: card.type }]));

        ship.addAntimatter(1000);
        const { id, type } = ship.tacticalState.shopCards[0];
        campaign.economy.buyShopCard(ship, ship.tacticalState, id);
        expect(entries('taken').at(-1)).toMatchObject({ offerId: shop.offerId, kind: 'shop', cards: [{ role: 'tactical', type }] });
    });

    it('records an encounter that the ship was lost in, though its objective was never settled', () => {
        const { state, ship, entries, log } = createRecordedFight();
        state.tick(500);
        ship.hullState.adjustHealth(-ship.hullState.health);

        expect(entries('encounterDecided')).toMatchObject([{ encounterId: 'survive', outcome: 'lost', score: 0, gameMs: 500 }]);
        expect(entries('encounterDecided')[0].ships[0].health.hull).toBe(0);
        expect(log.entries.slice(-2)).toMatchObject([{ type: 'encounterLeft', exit: 'lost' }, { type: 'runEnded', outcome: 'defeat' }]);
    });

    it('settles an encounter only once, if the ship is lost after its objective was', () => {
        const { ship, entries, complete } = createRecordedFight();
        complete('failure');
        ship.hullState.adjustHealth(-ship.hullState.health);

        expect(entries('encounterDecided')).toMatchObject([{ outcome: 'failure', score: 0 }]);
        expect(entries('encounterLeft').at(-1)).toMatchObject({ exit: 'lost' });
    });

    it('records an encounter as abandoned if the game is closed during it, and nothing after that', () => {
        const { state, recorder, log, entries } = createRecordedFight();
        recorder.close();
        const { length } = log.entries;

        expect(entries('encounterDecided')).toMatchObject([{ outcome: 'abandoned' }]);
        expect(log.entries.at(-1)).toMatchObject({ type: 'closed' });

        state.tick(100);
        recorder.paused();
        expect(log.entries).toHaveLength(length);
    });

    it('marks encounters that dev tools started', () => {
        const { entries } = createRecordedFight();
        expect(entries('encounterStarted').at(-1)).toMatchObject({ encounterId: 'survive', standalone: true });
    });

    it('records commands with the card they name, whether or not they were accepted', () => {
        const { ship, send, entries } = createRecordedFight();
        const card = ship.helmState.hand[0];
        const message = { cardId: card.id, cardType: card.type, targetType: 'any', targetId: 'discard' };

        expect(send('helm', 'playCard', message)).toBe(true);
        expect(send('helm', 'playCard', message)).toBe(false);
        expect(entries('command')).toMatchObject([
            { role: 'helm', command: 'playCard', message, card: card.type, from: 'hand', accepted: true },
            // It's back in the deck.
            { role: 'helm', command: 'playCard', card: card.type, from: 'deck', accepted: false },
        ]);
    });

    it('marks the command that settled an encounter, and no others', () => {
        const { ship, recorder, entries, complete } = createRecordedFight();
        const send = (settles: boolean) => {
            const noteResult = recorder.commandSent(ship, 'tactical', 'playCard', { cardId: 1 });
            if (settles) {
                complete('success');
            }
            noteResult(true);
        };

        send(false);
        send(true);
        send(false);
        expect(entries('command').map(command => command.decisive)).toEqual([undefined, true, undefined]);
    });

    it('leaves out a message that is far too long to be a real one', () => {
        const { send, entries } = createRecordedFight();
        send('tactical', 'selectTarget', { targetId: 'x'.repeat(10_000) });
        expect(entries('command')).toHaveLength(1);
        expect(entries('command')[0].message).toBeUndefined();
    });

    it('stops recording if something goes wrong, without spoiling the game', () => {
        const { state, campaign, ship, log, entries } = createRecordedCampaign();
        const error = vi.spyOn(console, 'error').mockImplementation(() => {});
        const broken = vi.spyOn(ship, 'getSystem').mockImplementationOnce(() => {
            throw new Error('oh no');
        });

        campaign.dismissMessage();
        broken.mockRestore();

        expect(state.phase).toBe('encounter');
        expect(entries('recordingFailed')).toMatchObject([{ error: 'Error: oh no' }]);
        expect(error).toHaveBeenCalledOnce();
        error.mockRestore();

        settleRewards(campaign);
        expect(log.entries.at(-1)!.type).toBe('recordingFailed');
    });

    it('notes a change of time scale', () => {
        const { state, entries } = createRecordedFight();
        state.timeScale = 1.4;
        state.tick(50);
        state.tick(50);
        expect(entries('timeScaleChanged')).toMatchObject([{ timeScale: 1.4 }]);
    });
});

describe('RunRecorder following hands', () => {
    it('says how long a card was held, and that it was discarded', () => {
        const { state, ship, send, entries } = createRecordedFight();
        const { id, type } = ship.helmState.hand[0];

        state.tick(300);
        send('helm', 'playCard', { cardId: id, cardType: type, targetType: 'any', targetId: 'discard' });
        state.tick(50);

        expect(entries('handCard').filter(entry => entry.role === 'helm')).toMatchObject([{ card: type, cardId: id, drawn: true, fate: 'discarded', heldMs: 300 }]);
    });

    it('counts a card as spent when it goes on repairs', () => {
        const { state, ship, send, entries } = createRecordedFight();
        const card = new CardState(ship.getCardId(), 'juryRig');
        ship.engineerState.addCardToHand(card);
        ship.engineerState.adjustPowerLevel(5);
        ship.engineerState.repairCapacity = 0;
        state.tick(50);

        expect(send('engineer', 'playCard', { cardId: card.id, cardType: 'juryRig', targetType: 'system', targetId: 'repair' })).toBe(true);
        state.tick(50);

        expect(entries('handCard')).toMatchObject([{ cardId: card.id, fate: 'spent' }]);
    });

    it('does not count a use that the game turned down', () => {
        const { state, ship, send, entries, complete } = createRecordedFight();
        const { id, type } = ship.helmState.hand[0];

        expect(send('helm', 'playCard', { cardId: id, cardType: type, targetType: 'no-target', targetId: '' })).toBe(false);
        state.tick(50);
        complete('success');

        expect(entries('handCard').filter(entry => entry.cardId === id && entry.role === 'helm')).toMatchObject([{ fate: 'held', heldMs: 50 }]);
    });

    it('counts a card that was taken away as lost', () => {
        const { state, ship, entries } = createRecordedFight();
        const { id } = ship.scienceState.hand[0];
        ship.scienceState.removeCard(id);
        state.tick(50);

        expect(entries('handCard').filter(entry => entry.role === 'science')).toMatchObject([{ cardId: id, fate: 'lost' }]);
    });

    it('counts each play of a primary card, though it never leaves the hand', () => {
        const { state, ship, recorder, entries } = createRecordedFight();
        const card = new CardState(ship.getCardId(), 'burn');
        card.addTrait('primary', ExtraTraitType.Normal);
        ship.helmState.addCardToHand(card);
        state.tick(50);

        for (let i = 0; i < 2; i++) {
            recorder.commandSent(ship, 'helm', 'playCard', { cardId: card.id, targetType: 'location', targetId: '1,0' })(true);
            state.tick(50);
        }

        expect(entries('handCard').filter(entry => entry.cardId === card.id)).toMatchObject([{ fate: 'played', drawn: true }, { fate: 'played', drawn: false }]);
    });

    it('does not count a card as drawn when it comes back to the hand from somewhere else, such as a weapon slot', () => {
        const { state, ship, entries } = createRecordedFight();
        const card = ship.tacticalState.hand[0];
        card.addTrait('primary', ExtraTraitType.Normal);

        ship.tacticalState.removeCard(card.id);
        state.tick(50);
        // As its slot does once it's used up.
        (ship.tacticalState as unknown as { putCardAway(card: CardState, cardIndex: number, playedIntoSlot: boolean): void }).putCardAway(card, -1, false);
        state.tick(50);
        ship.tacticalState.removeCard(card.id);
        state.tick(50);

        expect(entries('handCard').filter(entry => entry.cardId === card.id && entry.role === 'tactical')).toMatchObject([{ drawn: true }, { drawn: false }]);
    });

    it('says how long cards could not be played for, and why', () => {
        const { state, ship, entries, complete } = createRecordedFight();
        const { hand } = ship.helmState;
        const [card] = hand;
        ship.helmState.adjustPowerLevel(5);
        card.modifyParameter('cost', 50);
        state.tick(200);
        card.modifyParameter('cost', -50);
        card.addTrait('damaged', ExtraTraitType.Normal);
        state.tick(100);
        card.removeTrait('damaged');
        state.tick(50);
        complete('success');

        expect(entries('handCard').filter(entry => entry.role === 'helm')).toMatchObject([{ heldMs: 350, unaffordableMs: 200, damagedMs: 100 }]);
        expect(entries('encounterDecided')[0].stations.find(station => station.role === 'helm')).toMatchObject({ nothingReadyMs: 300, emptyHandMs: 0, fullHandMs: 0 });
    });

    it('stops once the encounter is decided', () => {
        const { state, ship, entries, complete } = createRecordedFight();
        complete('success');
        const { length } = entries('handCard');
        expect(length).toBe(crewRoleNames.reduce((total, role) => total + (role === 'helm' ? ship.helmState.hand.length - 1 : ship.getCrewSystem(role).hand.length), 0));

        state.tick(5000);
        expect(entries('handCard')).toHaveLength(length);
    });
});
