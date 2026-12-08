import { defineUiMusic } from 'common-ui/content/UiContent';

/** Toll Collectors has nothing of its own to show, only its music. */
export const tollCollectorsUi = defineUiMusic({
    musicChoices: { encounters: { tollCollectors: 'shakedown' } },
});
