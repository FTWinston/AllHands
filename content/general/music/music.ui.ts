import { defineUiMusic } from 'common-ui/content/UiContent';
import { bridgeBand } from './bands/bridgeBand.ui';
import { convoyEscort } from './songs/convoyEscort.ui';
import { ionStorm } from './songs/ionStorm.ui';
import { shakedown } from './songs/shakedown.ui';

/**
 * The bands, and the pool of songs that encounters pick from, by id.
 * An encounter that has a song of its own adds it in its own `.ui.tsx` instead.
 */
export const musicUi = defineUiMusic({
    bands: {
        bridge: bridgeBand,
    },
    songs: {
        shakedown,
        ionStorm,
        convoyEscort,
    },
});
