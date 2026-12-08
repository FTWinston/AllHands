import { defineUiMusic } from 'common-ui/content/UiContent';
import { orchestraBand } from './bands/orchestraBand.ui';
import { convoyEscort } from './songs/convoyEscort.ui';
import { ionStorm } from './songs/ionStorm.ui';
import { shakedown } from './songs/shakedown.ui';
import { station } from './songs/station.ui';
import { sunward } from './songs/sunward.ui';

/**
 * The band, the pool of songs that encounters pick from, and the stations' song, by id.
 * An encounter names its song in its own `.ui.tsx` (`musicChoices.encounters`), and adds it there too if it has one of its own.
 */
export const musicUi = defineUiMusic({
    bands: {
        orchestra: orchestraBand,
    },
    songs: {
        shakedown,
        ionStorm,
        convoyEscort,
        sunward,
        station,
    },
    musicChoices: {
        band: 'orchestra',
        // The calmest pool song, ramping up slowly while the crew gathers.
        menu: 'convoyEscort',
        station: 'station',
    },
});
