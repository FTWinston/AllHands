// What game.mjs can have a running game do, given the Colyseus matchmaker that its room is in. server.cjs loads this, and so does the packaged app, when smoke.mjs is playing that.
module.exports = (matchMaker) => {
    const getRoom = async () => matchMaker.getLocalRoomById((await matchMaker.query({}))[0].roomId);

    /** An encounter's id, and whether it's the elite form that's wanted, from `id` or `id:elite`. */
    function parseEncounter(encounter) {
        const [id, form] = encounter.split(':');
        return [id, form === 'elite'];
    }

    const crewSystems = ['helm', 'tactical', 'science', 'engineer'];

    async function getCampaign() {
        const { campaign, state } = await getRoom();
        // There's no campaign until the game starts.
        return { campaign, state, ship: [...state.crews.values()][0].ship, isFighting: !!campaign && state.isSimulatingSystems };
    }

    return {
        /** Moves the game on to an encounter, as the dev tools' launcher does. False if the game hasn't started yet, or there's no such encounter. */
        async load(encounterId) {
            return !!(await getRoom()).campaign?.devLoadEncounter(...parseEncounter(encounterId));
        },
        /** Repairs cards in each of the crew's systems, just one unless told otherwise, which called often enough keeps their ship alive, so that every run measures a busy fight. */
        async sustain(cards = 1) {
            const room = await getRoom();
            for (const crew of room.state.crews.values()) {
                for (const name of ['hull', 'reactor', ...crewSystems]) {
                    crew.ship?.getSystem(name)?.adjustHealth(cards);
                }
            }
            return { status: room.state.gameStatus, phase: room.state.phase, objects: room.state.objects?.size, outcome: room.state.encounter?.outcome ?? null };
        },
        /** Moves the campaign on towards its next fight, as its crew would, by one step each time. False until they're in it. */
        async playOn() {
            const { campaign, state, ship, isFighting } = await getCampaign();
            if (isFighting || !campaign) {
                return isFighting;
            }

            switch (state.phase) {
                case 'sectorIntro':
                    campaign.dismissMessage();
                    break;
                case 'map':
                    campaign.selectRoute(ship, state.map.availableNodeIds[0]);
                    break;
                case 'encounter':
                    for (const { role, card } of [...ship.outfitPicks]) {
                        campaign.economy.takeOutfitCard(ship, role, card.id);
                    }
                    campaign.warpAway(ship);
                    break;
            }
            return false;
        },
        /** What fight the crew is in, where on the map, and the cards they have for it. Null if they aren't in one. */
        async fight() {
            const { state, ship, isFighting } = await getCampaign();
            return isFighting
                ? {
                    encounter: state.encounterId,
                    node: state.map.currentNodeId,
                    cards: crewSystems.map((name) => {
                        const { hand, deck } = ship.getSystem(name);
                        return [...hand, ...deck].map(card => card.type).sort().join(' ');
                    }),
                }
                : null;
        },
        /** Destroys the crew's ship, which loses them the game. */
        async lose() {
            const { state, ship } = await getCampaign();
            state.remove(ship);
        },
        /** How many cards each station has in its hand. */
        async hands() {
            const [crew] = (await getRoom()).state.crews.values();
            return Object.fromEntries(crewSystems.map(name => [name, crew.ship?.getSystem(name)?.hand.length ?? 0]));
        },
    };
};
