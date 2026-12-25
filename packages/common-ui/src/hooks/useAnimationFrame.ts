import { useEffect, useState } from 'react';

/** Continually re-render the current component, via repeated calls to requestAnimationFrame, for as long as `enabled` is true. */
export const useAnimationFrame = (enabled = true) => {
    const [_, setTicker] = useState(false);

    useEffect(() => {
        if (!enabled) {
            return;
        }

        let frameId: number;
        const loop = () => {
            setTicker(t => !t);
            frameId = requestAnimationFrame(loop);
        };
        frameId = requestAnimationFrame(loop);
        return () => cancelAnimationFrame(frameId);
    }, [enabled]);
};
