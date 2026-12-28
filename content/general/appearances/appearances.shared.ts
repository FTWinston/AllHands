import { defineAppearances, defineSharedContent } from 'common-data/content/SharedContent';

/** Ship drawings that no design uses yet. When one does, its drawing moves to the folder of that design. */
export const appearances = defineAppearances({
    // The crew's own ship, in full: the same hull as its chevron on the map. It's for when other crews can see and target it.
    'player-ship': { size: 'capital', twinEngines: { x: -0.84, y: 0.36 } },
    'box-wing-patrol': { size: 'small' },
    'chevron-patrol': { size: 'small' },
    'crab-gunboat': { size: 'small', twinEngines: { x: -0.27, y: 0.5 } },
    'hammerhead-patrol': { size: 'small' },
    'hornet-bomber': { size: 'small', twinEngines: { x: -0.41, y: 0.56 } },
    'kite-scout': { size: 'small' },
    'lance-interceptor': { size: 'small' },
    'quad-nacelle-courier': { size: 'small', twinEngines: { x: -0.69, y: 0.59 } },
    'trident-raider': { size: 'small' },
    'arrowhead-battlecruiser': { size: 'capital' },
    'brick-battleship': { size: 'capital', twinEngines: { x: -0.84, y: 0.26 } },
    'crescent-battlecruiser': { size: 'capital', twinEngines: { x: -0.87, y: 0.12 } },
    'drop-bay-troopship': { size: 'capital' },
    'flight-deck-carrier': { size: 'capital', twinEngines: { x: -0.79, y: 0.23 } },
    'segmented-battleship': { size: 'capital' },
    'spinal-gun-dreadnought': { size: 'capital', twinEngines: { x: -0.84, y: 0.16 } },
    'trimaran-frigate': { size: 'capital', twinEngines: { x: -0.55, y: 0.41 } },
    'twin-hangar-carrier': { size: 'capital' },
    'cobbled-pirate': { size: 'unusual' },
    'crescent-lancer': { size: 'unusual' },
    'net-sweeper': { size: 'unusual' },
    'ramscoop-collector': { size: 'unusual' },
    'salvage-hauler': { size: 'unusual' },
    'seed-pod-alien': { size: 'unusual' },
    'segmented-crawler': { size: 'unusual' },
    'smuggler-runner': { size: 'unusual', twinEngines: { x: -0.88, y: 0.31 } },
    'spiked-mine': { size: 'unusual' },
    'tri-radial-alien': { size: 'unusual' },
});

export const appearancesShared = defineSharedContent({ appearances });
