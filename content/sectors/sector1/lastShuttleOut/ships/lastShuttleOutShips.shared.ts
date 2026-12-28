import { defineAppearances } from 'common-data/content/SharedContent';

/** The drawings of this encounter's own ship designs. */
export const appearances = defineAppearances({
    'drydock-tender': { size: 'capital', twinEngines: { x: -0.84, y: 0.2 } },
    'ring-courier': { size: 'small' },
    'sentry-drone': { size: 'unusual' },
});
