import { defineAppearances } from 'common-data/content/SharedContent';

/** The drawings of this encounter's own ship designs. */
export const appearances = defineAppearances({
    'outrigger-pod-cruiser': { size: 'capital', twinEngines: { x: -0.32, y: 0.69 } },
    'trimaran-cutter': { size: 'small', twinEngines: { x: -0.45, y: 0.44 } },
});
