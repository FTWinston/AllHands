import { createStoredToggle } from 'common-ui/utils/storedToggle';

/** On until it's turned off, as someone who needs to zoom in might not be able to read the menu well enough to turn it on. */
const pinchZoom = createStoredToggle('allhands.pinchZoom', true);

/** Whether someone has already chosen whether to keep pinch zoom, so needn't be told that they can turn it off. */
const hasChosen = createStoredToggle('allhands.pinchZoomChosen', false);

/** Whether pinching zooms the page in. Remembered between sessions. */
export const usePinchZoom = pinchZoom.useValue;

export const useHasChosenPinchZoom = hasChosen.useValue;

export const setPinchZoom = (on: boolean) => {
    pinchZoom.set(on);
    hasChosen.set(true);
};

/** Goes back to how it is for someone who hasn't chosen yet. */
export const resetPinchZoom = () => {
    pinchZoom.set(true);
    hasChosen.set(false);
};
