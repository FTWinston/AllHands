import { defineAppearances } from 'common-data/content/SharedContent';

/** The drawings of this encounter's own ship designs. */
export const appearances = defineAppearances({
    'tug-and-tow': { size: 'unusual' },
    'mining-barge': { size: 'unusual', twinEngines: { x: -0.88, y: 0.11 } },
});
