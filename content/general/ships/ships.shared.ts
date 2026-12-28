import { defineAppearances, defineSharedContent } from 'common-data/content/SharedContent';

/** The drawings of the ship designs that more than one encounter uses. */
export const appearances = defineAppearances({
    'dart-fighter': { size: 'small', twinEngines: { x: -0.52, y: 0.11 } },
    'swallowtail-interceptor': { size: 'small' },
    'hammerhead-cruiser': { size: 'capital', twinEngines: { x: -0.83, y: 0.12 } },
    'manta-command-ship': { size: 'capital' },
    'mantis-drone': { size: 'small' },
});

export const shipsShared = defineSharedContent({ appearances });
