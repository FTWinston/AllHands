import { defineAppearances } from 'common-data/content/SharedContent';

/** The drawings of this encounter's own ship designs. */
export const appearances = defineAppearances({
    'wedge-destroyer': { size: 'capital', twinEngines: { x: -0.84, y: 0.33 } },
    'ring-vessel': { size: 'unusual' },
});
