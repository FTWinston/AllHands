import { useEffect } from 'react';
import { keepScreenAwake } from '../utils/keepScreenAwake';

/** Keep the screen from dimming or locking while this is mounted. */
export function useWakeLock() {
    useEffect(keepScreenAwake, []);
}
