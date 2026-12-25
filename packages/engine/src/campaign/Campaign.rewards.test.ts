import { bundleVotesNeeded, outfitBundleCount, outfitPickCount } from 'common-data/features/cards/utils/cardRewardCounts';
import { getCardRarity } from 'common-data/features/cards/utils/getCardRarity';
import { crewRoleNames, type CrewRoleName } from 'common-data/features/ships/types/CrewRole';
import { cardSellPrice } from 'common-data/features/ships/utils/antimatter';
import { CardState } from 'src/state/CardState';
import { leaveSectorStart, seededRandom, settleRewards, setupGameRoom, startCampaign } from 'src/testUtils';
import { getHostileShips } from 'src/utils/shipQueries';
import { describe, expect, it } from 'vitest';
import { createOutfitBundles, createSalvage } from './cardRewards';
import { createShopCards } from './stationShop';
import type { Campaign } from './Campaign';
import type { PlayerShip } from 'src/state/PlayerShip';

const rooms = setupGameRoom();

function createCampaign(shipCount = 1, seed = 11) {
    const state = rooms.createState(seededRandom(seed));
    return { state, ...startCampaign(state, shipCount) };
}

function hasWarpCard(ship: PlayerShip) {
    return ship.helmState.hand.some(card => card.type === 'warpAway');
}

/** Loads a skirmish from the map, and destroys every hostile to meet its objective. */
function winSkirmish(campaign: Campaign) {
    const { state } = campaign;
    expect(campaign.devLoadEncounter('skirmish')).toBe(true);
    for (const hostile of getHostileShips(state)) {
        hostile.destroy();
    }
    expect(state.encounter!.outcome).toBe('success');
}

/** Wins a skirmish, then warps away to the map, where the salvage is offered. */
function winSkirmishAndLeave(campaign: Campaign, ship: PlayerShip) {
    winSkirmish(campaign);
    expect(campaign.warpAway(ship)).toBe(true);
    expect(campaign.state.phase).toBe('map');
}

/** Fills a crew member's deck up to its cap with copies of its first card. */
function fillDeck(ship: PlayerShip, role: CrewRoleName = 'tactical') {
    const system = ship.getCrewSystem(role);
    while (system.maxHealth < system.maxDeckSize) {
        system.addDeckCard(new CardState(ship.getCardId(), system.deck[0].type));
    }
    return system;
}

describe('Deck cap', () => {
    it('caps each of the starter ship\'s crew decks at 12 cards', () => {
        const { ships: [ship] } = createCampaign();

        for (const role of crewRoleNames) {
            expect(ship.getCrewSystem(role).maxDeckSize).toBe(12);
        }
    });

    it('puts a gained card in the deck even when it\'s full, leaving the crew member cards to sell', () => {
        const { ships: [ship] } = createCampaign();
        const tactical = fillDeck(ship);
        expect(tactical.deck.length).toBe(12);
        expect(tactical.excessDeckCards).toBe(0);
        expect(ship.hasUnsettledRewards).toBe(false);

        const extra = new CardState(ship.getCardId(), 'laserCannon');
        tactical.addDeckCard(extra);
        tactical.addDeckCard(new CardState(ship.getCardId(), 'laserCannon'));

        expect(tactical.deck.length).toBe(14);
        expect(tactical.deck).toContain(extra);
        expect(tactical.excessDeckCards).toBe(2);
        expect(ship.hasUnsettledRewards).toBe(true);
    });

    it('holds back the route cards until a crew member whose salvage took their deck over its cap sells a card on the map', () => {
        const { state, campaign, ships: [ship] } = createCampaign();
        campaign.dismissMessage();
        winSkirmishAndLeave(campaign, ship);
        for (const role of crewRoleNames) {
            fillDeck(ship, role);
        }

        const { role, card } = ship.salvage[0];
        expect(campaign.economy.takeSalvage(ship, ship.salvageChooser as never, card.id)).toBe(true);
        const recipient = ship.getCrewSystem(role);
        expect(recipient.deck.at(-1)!.type).toBe(card.type);
        expect(recipient.excessDeckCards).toBe(1);
        expect(ship.helmState.nonEncounterCards.length).toBe(0);
        expect(campaign.selectRoute(ship, state.map!.availableNodeIds[0])).toBe(false);

        // Selling is only for a deck that's over its cap, away from a station.
        const other = ship.getCrewSystem(crewRoleNames.find(candidate => candidate !== role)!);
        expect(campaign.economy.sellDeckCard(ship, other, other.deck[0].id)).toBe(false);

        // The new card can be the one that goes.
        const antimatter = ship.antimatter;
        expect(campaign.economy.sellDeckCard(ship, recipient, recipient.deck.at(-1)!.id)).toBe(true);
        expect(recipient.deck.length).toBe(12);
        expect(ship.antimatter).toBe(antimatter + cardSellPrice);
        expect(ship.helmState.nonEncounterCards.length).toBe(state.map!.availableNodeIds.length);
        expect(campaign.economy.sellDeckCard(ship, recipient, recipient.deck[0].id)).toBe(false);
    });

    it('takes back Warp Away when a card bought at a shop takes a deck over its cap, until a card is sold', () => {
        const { campaign, ships: [ship] } = createCampaign();
        campaign.dismissMessage();
        expect(campaign.devLoadEncounter('armsDealer')).toBe(true);
        expect(hasWarpCard(ship)).toBe(true);
        ship.addAntimatter(500);
        const tactical = fillDeck(ship);
        const bought = tactical.shopCards[0];

        expect(campaign.economy.buyShopCard(ship, tactical, bought.id)).toBe(true);
        expect(tactical.deck.at(-1)).toBe(bought);
        expect(hasWarpCard(ship)).toBe(false);
        expect(campaign.warpAway(ship)).toBe(false);

        expect(campaign.economy.sellDeckCard(ship, tactical, tactical.deck[0].id)).toBe(true);
        expect(hasWarpCard(ship)).toBe(true);
    });

    it('doesn\'t let cards be sold during a fight, even from a deck over its cap', () => {
        const { state, campaign, ships: [ship] } = createCampaign();
        campaign.dismissMessage();
        expect(campaign.devLoadEncounter('skirmish')).toBe(true);
        const helm = fillDeck(ship, 'helm');
        helm.addDeckCard(new CardState(ship.getCardId(), 'burn'));

        expect(campaign.economy.sellDeckCard(ship, helm, helm.deck[0].id)).toBe(false);
        expect(helm.excessDeckCards).toBe(1);
        expect(state.phase).toBe('encounter');
    });
});

describe('Salvage', () => {
    it('offers nothing during the fight: Warp Away comes as soon as the objective is met', () => {
        const { campaign, ships: [ship] } = createCampaign();
        campaign.dismissMessage();
        winSkirmish(campaign);

        expect(ship.salvage.length).toBe(0);
        expect(ship.salvageChooser).toBe('');
        expect(hasWarpCard(ship)).toBe(true);
    });

    it('offers a card for each crew member but the chooser on reaching the map, holding back the route cards until it\'s settled', () => {
        const { state, campaign, ships: [ship] } = createCampaign();
        campaign.dismissMessage();
        winSkirmishAndLeave(campaign, ship);

        const chooser = ship.salvageChooser;
        expect(chooser).not.toBe('');
        expect(ship.salvage.map(offer => offer.role).sort()).toEqual(crewRoleNames.filter(role => role !== chooser).sort());

        for (const offer of ship.salvage) {
            const system = ship.getCrewSystem(offer.role);
            expect(offer.deckSize).toBe(system.maxHealth);
            expect(offer.maxDeckSize).toBe(system.maxDeckSize);
            expect(ship.seenCardTypes).toContain(offer.card.type);
        }

        // Science can still see where the ship could go next, to talk it over.
        expect(ship.scienceState.destinations.length).toBeGreaterThan(0);
        expect(ship.helmState.nonEncounterCards.length).toBe(0);
        expect(campaign.selectRoute(ship, state.map!.availableNodeIds[0])).toBe(false);
        expect(state.phase).toBe('map');
    });

    it('lets only the chooser take a card, which goes to its crew member, who chooses the next salvage', () => {
        const { state, campaign, ships: [ship] } = createCampaign();
        campaign.dismissMessage();
        winSkirmishAndLeave(campaign, ship);

        const chooser = ship.salvageChooser;
        const offer = ship.salvage[0];
        const { role, card } = offer;
        const other = crewRoleNames.find(candidate => candidate !== chooser)!;
        const deckSize = ship.getCrewSystem(role).deck.length;

        expect(campaign.economy.takeSalvage(ship, other, card.id)).toBe(false);
        expect(campaign.economy.takeSalvage(ship, chooser as never, 9999)).toBe(false);
        expect(campaign.economy.takeSalvage(ship, chooser as never, card.id)).toBe(true);

        expect(ship.salvage.length).toBe(0);
        expect(ship.salvageChooser).toBe('');
        const system = ship.getCrewSystem(role);
        expect(system.deck.length).toBe(deckSize + 1);
        expect(system.deck.at(-1)!.type).toBe(card.type);
        expect(ship.helmState.nonEncounterCards.length).toBe(state.map!.availableNodeIds.length);

        // The recipient chooses the next salvage, and so can't benefit from it.
        winSkirmishAndLeave(campaign, ship);
        expect(ship.salvageChooser).toBe(role);
        expect(ship.salvage.some(next => next.role === role)).toBe(false);
    });

    it('scraps all of it for the price of one card, and the same crew member chooses next time', () => {
        const { state, campaign, ships: [ship] } = createCampaign();
        campaign.dismissMessage();
        winSkirmishAndLeave(campaign, ship);

        const chooser = ship.salvageChooser as typeof crewRoleNames[number];
        const antimatter = ship.antimatter;
        const other = crewRoleNames.find(candidate => candidate !== chooser)!;

        expect(campaign.economy.scrapSalvage(ship, other)).toBe(false);
        expect(campaign.economy.scrapSalvage(ship, chooser)).toBe(true);
        expect(ship.salvage.length).toBe(0);
        expect(ship.antimatter).toBe(antimatter + cardSellPrice);
        expect(ship.helmState.nonEncounterCards.length).toBe(state.map!.availableNodeIds.length);
        expect(campaign.economy.scrapSalvage(ship, chooser)).toBe(false);

        winSkirmishAndLeave(campaign, ship);
        expect(ship.salvageChooser).toBe(chooser);
    });

    it('lets only the chooser hide the salvage from the viewscreen, until it\'s settled', () => {
        const { campaign, ships: [ship] } = createCampaign();
        campaign.dismissMessage();
        winSkirmishAndLeave(campaign, ship);

        const chooser = ship.salvageChooser as typeof crewRoleNames[number];
        const other = crewRoleNames.find(candidate => candidate !== chooser)!;

        expect(ship.hideSalvage(other, true)).toBe(false);
        expect(ship.salvageHidden).toBe(false);
        expect(ship.hideSalvage(chooser, true)).toBe(true);
        expect(ship.salvageHidden).toBe(true);
        expect(ship.hideSalvage(chooser, false)).toBe(true);
        expect(ship.salvageHidden).toBe(false);

        ship.hideSalvage(chooser, true);
        expect(campaign.economy.scrapSalvage(ship, chooser)).toBe(true);
        expect(ship.salvageHidden).toBe(false);
        expect(ship.hideSalvage(chooser, true)).toBe(false);
    });

    it('offers nothing after failed fights, stations and bosses', () => {
        const { state, campaign, ships: [ship] } = createCampaign();
        campaign.dismissMessage();

        expect(campaign.devLoadEncounter('repairStation')).toBe(true);
        expect(hasWarpCard(ship)).toBe(true);
        expect(campaign.warpAway(ship)).toBe(true);
        expect(ship.salvage.length).toBe(0);

        expect(campaign.devLoadEncounter('bossA')).toBe(true);
        state.getObjectByScenarioId('boss')!.destroy();
        expect(state.encounter!.outcome).toBe('success');
        expect(campaign.warpAway(ship)).toBe(true);
        expect(ship.salvage.length).toBe(0);
    });

    it('withdraws salvage that wasn\'t settled when dev tools load another encounter', () => {
        const { campaign, ships: [ship] } = createCampaign();
        campaign.dismissMessage();
        winSkirmishAndLeave(campaign, ship);
        expect(ship.salvage.length).toBeGreaterThan(0);

        expect(campaign.devLoadEncounter('repairStation')).toBe(true);
        expect(ship.salvage.length).toBe(0);
        expect(ship.salvageChooser).toBe('');
    });
});

describe('Primary cards', () => {
    /** How many of 300 of each kind of offer to helm include Slow & Steady. */
    function countOffers(ship: PlayerShip) {
        const random = seededRandom(5);
        const isPrimary = (card: CardState) => card.type === 'slowAndSteady';
        const count = (getCards: () => CardState[]) => Array.from({ length: 300 }, getCards).filter(cards => cards.some(isPrimary)).length;

        return {
            shop: count(() => createShopCards(random, ship, 'helm')),
            salvage: count(() => createSalvage(random, ship, 'science', false).map(offer => offer.card)),
            bundles: count(() => createOutfitBundles(random, ship).flatMap(bundle => bundle.cards.map(offer => offer.card))),
        };
    }

    it('aren\'t offered by shops, salvage or bundles to a crew member who already has them', () => {
        const { ships: [ship] } = createCampaign();
        expect(ship.helmState.deck.some(card => card.type === 'slowAndSteady')).toBe(true);
        expect(countOffers(ship)).toEqual({ shop: 0, salvage: 0, bundles: 0 });
    });

    it('are offered to a crew member who doesn\'t have them', () => {
        const { ships: [ship] } = createCampaign();
        ship.helmState.removeDeckCard(ship.helmState.deck.find(card => card.type === 'slowAndSteady')!.id);

        const { shop, salvage, bundles } = countOffers(ship);
        expect(shop).toBeGreaterThan(0);
        expect(salvage).toBeGreaterThan(0);
        expect(bundles).toBeGreaterThan(0);
    });
});

describe('Outfitting', () => {
    it('docks at the outfitting station after the first sector intro, where each crew member chooses a card for themselves', () => {
        const { state, campaign, ships: [ship] } = createCampaign();
        campaign.dismissMessage();

        expect(state.encounterKind).toBe('outfitting');
        expect(ship.outfitBundles.length).toBe(0);
        const picksFor = (role: CrewRoleName) => ship.outfitPicks.filter(offer => offer.role === role).map(offer => offer.card);

        for (const role of crewRoleNames) {
            expect(picksFor(role).length).toBe(outfitPickCount);
            expect(new Set(picksFor(role).map(card => card.type)).size).toBe(outfitPickCount);
        }

        // Nobody can leave until everyone has chosen, and nobody can take another crew member's card.
        const [helmCard] = picksFor('helm');
        expect(campaign.economy.takeOutfitCard(ship, 'science', helmCard.id)).toBe(false);

        for (const role of crewRoleNames) {
            expect(hasWarpCard(ship)).toBe(false);
            const system = ship.getCrewSystem(role);
            const [picked] = picksFor(role);
            const deckSize = system.deck.length;

            expect(campaign.economy.takeOutfitCard(ship, role, 9999)).toBe(false);
            expect(campaign.economy.takeOutfitCard(ship, role, picked.id)).toBe(true);
            expect(picksFor(role).length).toBe(0);
            expect(system.deck.length).toBe(deckSize + 1);
            expect(system.deck.at(-1)!.type).toBe(picked.type);
        }

        expect(ship.outfitPicks.length).toBe(0);
        expect(hasWarpCard(ship)).toBe(true);
        expect(campaign.warpAway(ship)).toBe(true);
        expect(state.phase).toBe('map');
    });

    it('only offers cards that a crew member doesn\'t already have at the first sector\'s outfitting station', () => {
        const { state, campaign, ships: [ship] } = createCampaign();
        campaign.dismissMessage();
        expect(state.encounterKind).toBe('outfitting');

        // Offering again replaces the cards on offer.
        for (let i = 0; i < 20; i++) {
            campaign.economy.offerOutfitting(ship);

            for (const role of crewRoleNames) {
                const owned = ship.getCrewSystem(role).deck.map(card => card.type);
                const offered = ship.outfitPicks.filter(offer => offer.role === role).map(offer => offer.card.type);

                expect(owned.length).toBeGreaterThan(0);
                expect(offered.length).toBe(outfitPickCount);
                expect(offered.filter(type => owned.includes(type))).toEqual([]);
            }
        }
    });

    it('doesn\'t let cards be sold at the first sector\'s outfitting station, but they can still be re-ordered, and a deck over its cap sold down', () => {
        const { state, campaign, ships: [ship] } = createCampaign();
        campaign.dismissMessage();
        expect(state.encounterKind).toBe('outfitting');
        const tactical = ship.tacticalState;

        expect(campaign.economy.sellDeckCard(ship, tactical, tactical.deck[0].id)).toBe(false);
        expect(campaign.economy.moveDeckCard(ship, tactical, tactical.deck[0].id, 2)).toBe(true);

        fillDeck(ship);
        tactical.addDeckCard(new CardState(ship.getCardId(), 'laserCannon'));
        expect(campaign.economy.sellDeckCard(ship, tactical, tactical.deck[0].id)).toBe(true);
        expect(tactical.excessDeckCards).toBe(0);
        expect(campaign.economy.sellDeckCard(ship, tactical, tactical.deck[0].id)).toBe(false);
    });

    /** Plays through the first sector with dev auto win, settling every reward, then docks at the second sector's outfitting station. */
    function reachSecondSector() {
        const created = createCampaign();
        const { state, campaign, ships: [ship] } = created;
        state.devAutoWin = true;
        leaveSectorStart(campaign);

        while (state.phase === 'map') {
            campaign.selectRoute(ship, state.map!.availableNodeIds[0]);
            settleRewards(campaign);
            campaign.warpAway(ship);
        }

        expect(state.phase).toBe('sectorOutro');
        campaign.dismissMessage();
        campaign.dismissMessage();
        expect(state.map!.sectorNumber).toBe(2);
        expect(state.encounterKind).toBe('outfitting');
        return created;
    }

    it('offers bundles in later sectors, each with a card for every crew member and a standout for a different one', () => {
        const { ships: [ship] } = reachSecondSector();

        expect(ship.outfitBundles.length).toBe(outfitBundleCount);
        expect(new Set(ship.outfitBundles.map(bundle => bundle.standout)).size).toBe(outfitBundleCount);

        for (const bundle of ship.outfitBundles) {
            expect(bundle.cards.map(offer => offer.role)).toEqual([...crewRoleNames]);

            for (const offer of bundle.cards) {
                const rarity = getCardRarity(offer.card.type);
                if (offer.role === bundle.standout) {
                    expect(rarity).not.toBe('common');
                } else {
                    expect(rarity).toBe('common');
                }
            }
        }

        expect(ship.outfitPicks.length).toBe(0);
        for (const role of crewRoleNames) {
            const offered = ship.outfitBundles.map(bundle => bundle.cards.find(offer => offer.role === role)!.card.type);
            expect(new Set(offered).size).toBe(offered.length);
        }

        expect(hasWarpCard(ship)).toBe(false);
    });

    it('gives each crew member their card from a bundle once enough of them vote for it', () => {
        const { campaign, ships: [ship] } = reachSecondSector();
        const chosen = ship.outfitBundles[1].cards.map(offer => ({ role: offer.role, type: offer.card.type }));
        const cardCount = (role: CrewRoleName) => ship.getCrewSystem(role).deck.length;
        const newestCard = (role: CrewRoleName) => ship.getCrewSystem(role).deck.at(-1);
        const cardCounts = crewRoleNames.map(cardCount);

        expect(campaign.economy.voteBundle(ship, 'helm', 3)).toBe(false);
        expect(campaign.economy.voteBundle(ship, 'helm', -1)).toBe(false);

        // Two votes aren't enough, and changing a vote moves it.
        expect(campaign.economy.voteBundle(ship, 'helm', 1)).toBe(true);
        expect(campaign.economy.voteBundle(ship, 'science', 0)).toBe(true);
        expect(campaign.economy.voteBundle(ship, 'tactical', 1)).toBe(true);
        expect(ship.bundleVotes.get('science')).toBe(0);
        expect(ship.outfitBundles.length).toBe(outfitBundleCount);

        expect(bundleVotesNeeded).toBe(3);
        expect(campaign.economy.voteBundle(ship, 'science', 1)).toBe(true);

        expect(ship.outfitBundles.length).toBe(0);
        expect(ship.bundleVotes.size).toBe(0);
        crewRoleNames.forEach((role, index) => {
            expect(cardCount(role)).toBe(cardCounts[index] + 1);
            expect(newestCard(role)!.type).toBe(chosen.find(offer => offer.role === role)!.type);
        });

        // Unless a deck went over its cap.
        expect(hasWarpCard(ship)).toBe(!ship.hasUnsettledRewards);
        expect(campaign.economy.voteBundle(ship, 'engineer', 1)).toBe(false);
    });

    it('lets cards be sold at later sectors\' outfitting stations', () => {
        const { campaign, ships: [ship] } = reachSecondSector();
        const tactical = ship.tacticalState;
        const antimatter = ship.antimatter;

        expect(campaign.economy.sellDeckCard(ship, tactical, tactical.deck[0].id)).toBe(true);
        expect(ship.antimatter).toBe(antimatter + cardSellPrice);
    });

    it('repairs the ship', () => {
        const { state, campaign, ships: [ship] } = createCampaign();
        ship.helmState.adjustHealth(-3);
        expect(ship.helmState.health).toBeLessThan(ship.helmState.maxHealth);

        campaign.dismissMessage();
        expect(state.encounterKind).toBe('outfitting');
        expect(ship.helmState.health).toBe(ship.helmState.maxHealth);
    });
});
