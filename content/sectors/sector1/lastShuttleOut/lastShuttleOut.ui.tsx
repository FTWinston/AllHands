import { defineUiContent } from 'common-ui/content/UiContent';
import { cards } from './cards/lastShuttleOutCards.ui';
import { lastShuttleOutShared } from './lastShuttleOut.shared';
import { drawings } from './ships/lastShuttleOutShips.ui';

export const lastShuttleOutUi = defineUiContent({
    shared: lastShuttleOutShared,
    cards,
    drawings,
});
