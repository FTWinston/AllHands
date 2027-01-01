import { Cooldown } from 'common-data/types/Cooldown';
import { useEffect, useLayoutEffect, useRef } from 'react';
import { getCooldownFraction } from '../utils/getCooldownFraction';
import { onSharedTick } from '../utils/sharedTicker';
import { useTimeProvider } from './useTimeProvider';

type Options = {
    /** Changes the fraction that's shown, e.g. to have it drain rather than fill. */
    adjust?: (fraction: number) => number;
    /** The smallest change in the fraction that's worth showing. */
    step: number;
};

/**
 * Keeps an element showing how far through a cooldown it is, from 0 to 1, as its `--fraction` CSS property, and as a percentage in its `aria-valuenow`.
 * There can be a lot of these on a screen, so rather than rendering each of them many times a second, it writes to the element itself.
 * The element mustn't be rendered with either of those, or React would put them back to what they were.
 */
export const useCooldownElement = (cooldown: Cooldown | null | undefined, { adjust, step }: Options) => {
    const timeProvider = useTimeProvider();
    const ref = useRef<HTMLDivElement>(null);
    const shown = useRef({ fraction: NaN, percentage: NaN });

    const update = () => {
        if (!ref.current) {
            return;
        }

        // The game's clock is read each time, as it can pause, change speed or be corrected at any moment.
        const fraction = getCooldownFraction(cooldown, timeProvider.getServerTime());

        const adjusted = adjust ? adjust(fraction) : fraction;
        const isTooClose = fraction > 0 && Math.abs(adjusted - shown.current.fraction) < step;
        if (adjusted !== shown.current.fraction && !isTooClose) {
            shown.current.fraction = adjusted;
            ref.current.style.setProperty('--fraction', String(adjusted));
        }

        const percentage = Math.round(fraction * 100);
        if (percentage !== shown.current.percentage) {
            shown.current.percentage = percentage;
            ref.current.setAttribute('aria-valuenow', String(percentage));
        }
    };

    // Whenever it's rendered, show what it was given straight away, before it's painted.
    const latestUpdate = useRef(update);
    useLayoutEffect(() => {
        latestUpdate.current = update;
        update();
    });

    const isRunning = !!cooldown && cooldown.endTime > cooldown.startTime;
    useEffect(
        () => isRunning ? onSharedTick(() => latestUpdate.current()) : undefined,
        [isRunning]
    );

    return ref;
};
