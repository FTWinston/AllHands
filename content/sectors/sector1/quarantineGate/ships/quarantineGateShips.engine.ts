import { fighterTemplate } from 'content/general/general.engine';
import { system, reactorCards } from 'engine/campaign/shipDesigns';
import { defineDesigns } from 'engine/content/EngineContent';

/** The ship designs that only this encounter uses. */
export const designs = defineDesigns({
    // One of the quarantine gate's pylons: a customs platform in another shape. It turns but never moves, and its shields (90) are fully powered,
    // over 60 bare hull, so hits that get through seldom cost it shield. It has no tuning cards, as the gate sets its tuning.
    // Torpedoes only, so it reaches as far as any crew weapon, and can't be shelled from outside its reach. With cannons as well, it spent
    // most of its time holding one it couldn't fire beyond 10. Its reactor feeds every other system as often as tactical, and science once more, so it fires a little less often than every 45 seconds,
    // which makes up for a photon torpedo now having a point of charge to spare, so that a loaded one waits a minute for its shot rather than half that. It starts with
    // nothing in hand, so a crew in reach has half a minute or more before the first. It never leaves.
    gatePylon: {
        name: 'Gate Pylon',
        ...fighterTemplate,
        appearance: 'outrigger-pod-cruiser',
        hull: system([...Array<'hullBare'>(60).fill('hullBare'), ...Array<'hullShieldEmitter'>(6).fill('hullShieldEmitter')], 0),
        reactor: system(reactorCards(
            2,
            'reactorPowerHull', 'reactorPowerHull', 'reactorPowerHull', 'reactorPowerTactical',
            'reactorPowerHelm', 'reactorPowerScience', 'reactorPowerEngineer', 'reactorPowerHelm', 'reactorPowerScience', 'reactorPowerEngineer', 'reactorPowerScience'
        ), 0),
        helm: system(['pivot', 'pivot', 'pivot']),
        tactical: { ...system(['photonTorpedo', 'photonTorpedo'], 0), numSlots: 1 },
        fleeThreshold: 0,
    },
    // The relay keepers' boat: a clinic ship's hull, with fully powered shields (75) and almost nothing under them, and only Slow and Steady to fly with.
    // Nobody aboard shoots. It never runs.
    keeperBoat: {
        name: 'Keeper Boat',
        ...fighterTemplate,
        appearance: 'trimaran-cutter',
        hull: system(['hullBare', 'hullBare', 'hullShieldEmitter', 'hullShieldEmitter', 'hullShieldEmitter', 'hullShieldEmitter', 'hullShieldEmitter'], 0),
        reactor: system(reactorCards(2, 'reactorPowerHull', 'reactorPowerHull', 'reactorPowerHull'), 0),
        helm: system(['slowAndSteady', 'slowAndSteady', 'slowAndSteady', 'slowAndSteady']),
        tactical: { ...system(['phaserStrip']), numSlots: 1 },
        fleeThreshold: 0,
        priorities: { tactical: 0 },
    },
});
