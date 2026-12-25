import { useEffect } from 'react';
import { keepScreenAwake } from '../utils/keepScreenAwake';

/** Keep the screen from dimming or locking while this is mounted, and active. */
export function useWakeLock(active = true) {
    useEffect(() => active ? keepScreenAwake() : undefined, [active]);
}
