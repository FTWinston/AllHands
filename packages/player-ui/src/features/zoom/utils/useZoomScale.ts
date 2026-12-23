import { useSyncExternalStore } from 'react';

const subscribe = (listener: () => void) => {
    window.visualViewport?.addEventListener('resize', listener);
    return () => window.visualViewport?.removeEventListener('resize', listener);
};

const getScale = () => window.visualViewport?.scale ?? 1;

/** How far the page has been zoomed in by pinching it: 1 when it hasn't been. */
export const useZoomScale = () => useSyncExternalStore(subscribe, getScale);
