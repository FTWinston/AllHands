import { WeaponEffect } from 'common-data/features/space/types/WeaponEffect';
import { useEffect, useRef } from 'react';
import type { ClientRoom } from '../types/ClientRoom';

/**
 * Listen for weapon effect messages from the server and maintain a list of active effects.
 * Expired effects are not pruned here: they're pruned in drawWeaponEffects.
 */
export function useWeaponEffects(room: ClientRoom | null) {
    const effectsRef = useRef<WeaponEffect[]>([]);

    useEffect(() => {
        if (!room) {
            return;
        }

        const handler = room.onMessage<WeaponEffect>('weaponEffect', (effect) => {
            effectsRef.current.push(effect);
        });

        return () => {
            handler();
            effectsRef.current = [];
        };
    }, [room]);

    return effectsRef;
}
