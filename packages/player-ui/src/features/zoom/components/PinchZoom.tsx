import { Button } from 'common-ui/components/Button';
import { useLayoutEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { focusHand } from 'src/features/cardui/utils/focusHand';
import { alwaysUsable } from 'src/hooks/useInertBehind';
import { setPinchZoom, useHasChosenPinchZoom, usePinchZoom } from '../utils/pinchZoomSetting';
import { useZoomScale } from '../utils/useZoomScale';
import styles from './PinchZoom.module.css';

/** Zoomed in by less than this could just be two fingers touching the screen, or not having quite zoomed all the way back out. */
const noticeableScale = 1.1;

/** As good as not zoomed in at all. */
const unzoomedScale = 1.01;

const preventDefault = (event: Event) => event.preventDefault();

/**
 * Stops pinching from zooming the page in, for anyone who's turned that off in the crew menu.
 * Also tells someone that they can, the first time they zoom in, as these screens already fit the phone, so it may well have been an accident.
 */
export const PinchZoom = () => {
    const isAllowed = usePinchZoom();
    const hasChosen = useHasChosenPinchZoom();
    const scale = useZoomScale();

    const [hasZoomed, setHasZoomed] = useState(false);
    if (scale > noticeableScale && !hasZoomed) {
        setHasZoomed(true);
    }

    // Not until it's been zoomed back out, as a page can't do that for itself, so they'd be stuck.
    const isBlocked = !isAllowed && scale <= unzoomedScale;

    useLayoutEffect(() => {
        if (!isBlocked) {
            return;
        }

        // frame.css stops it, and iPhones, which have ignored pages that try to in the past, also have an event for it.
        document.documentElement.dataset.noPinchZoom = '';
        document.addEventListener('gesturestart', preventDefault, { passive: false });
        return () => {
            delete document.documentElement.dataset.noPinchZoom;
            document.removeEventListener('gesturestart', preventDefault);
        };
    }, [isBlocked]);

    // The setting makes no difference to a computer's touchpad.
    const isTouch = window.matchMedia('(pointer: coarse)').matches;

    // Shown once they've zoomed back out, as it could be off the edge of the screen until then.
    if (!hasZoomed || scale > noticeableScale || hasChosen || !isTouch) {
        return null;
    }

    const choose = (on: boolean) => {
        setPinchZoom(on);
        // These buttons are about to go, so the keyboard carries on from the hand.
        focusHand();
    };

    // In the body so that it's over dialogs too.
    return createPortal(
        <section className={styles.notice} aria-label="Pinch to zoom" {...alwaysUsable}>
            <p role="alert">
                <strong>Didn’t mean to zoom?</strong>
                {' You can turn it off here, or later in the menu.'}
            </p>
            <div className={styles.choices}>
                <Button palette="primary" onClick={() => choose(false)}>Turn off zoom</Button>
                <Button palette="grey" onClick={() => choose(true)}>Keep it</Button>
            </div>
        </section>,
        document.body
    );
};
