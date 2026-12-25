// What game.mjs can have a running game do, given the Colyseus matchmaker that its room is in. server.cjs loads this, and so does the packaged app, when smoke.mjs is playing that.
module.exports = (matchMaker) => {
    const getRoom = async () => matchMaker.getLocalRoomById((await matchMaker.query({}))[0].roomId);

    /** An encounter's id, and whether it's the elite form that's wanted, from `id` or `id:elite`. */
    function parseEncounter(encounter) {
        const [id, form] = encounter.split(':');
        return [id, form === 'elite'];
    }

    const crewSystems = ['helm', 'tactical', 'science', 'engineer'];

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
        /** How many cards each station has in its hand. */
        async hands() {
            const [crew] = (await getRoom()).state.crews.values();
            return Object.fromEntries(crewSystems.map(name => [name, crew.ship?.getSystem(name)?.hand.length ?? 0]));
        },
    };
};
