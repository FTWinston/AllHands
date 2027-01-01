import { fighterTemplate } from 'content/general/general.engine';
import { system, inertTemplate } from 'engine/campaign/shipDesigns';
import { defineDesigns } from 'engine/content/EngineContent';

/** The ship designs that only this encounter uses. */
export const designs = defineDesigns({
    // A fighter on watch: its shields and decks, but armed only with a cannon and a Graviton Lance, so it has to close to 10 to do much, though the lance reaches 18. Its reactor gives tactical 3, which they need.
    // With the fighter's torpedo and Full Spread, six of them hunting killed the crew in most runs. It never runs.
    picket: {
        name: 'Picket',
        ...fighterTemplate,
        appearance: 'wedge-destroyer',
        // The Graviton Lance slows the ship it hits, so a crew that's been found can't slip away so easily.
        tactical: { ...system(['laserCannon', 'gravitonLance']), numSlots: 1 },
        fleeThreshold: 0,
    },
    // Not a ship: a relay station, with nobody aboard to fly it or fight. 30 bare hull and no shields.
    relay: { name: 'Relay', ...inertTemplate('ring-vessel', Array<'hullBare'>(30).fill('hullBare')) },
});
