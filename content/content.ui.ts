import { uiContent as demoUiContent } from './demo.ui';
import { appearancesUi } from './general/appearances/appearances.ui';
import { sector2UiContent } from './sectors/sector2/sector.ui';
import { sector3UiContent } from './sectors/sector3/sector.ui';

/**
 * Everything content gives the clients: what each card and status effect is called, and how it's described and drawn.
 * That's what the demo has, and what only the full game does.
 * Each client registers all of it when it starts (see `registerUiContent`).
 */
export const uiContent = [
    ...demoUiContent,
    appearancesUi,
    ...sector2UiContent,
    ...sector3UiContent,
] as const;
