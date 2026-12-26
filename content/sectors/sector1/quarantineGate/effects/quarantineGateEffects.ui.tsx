import { defineUiEffects } from 'common-ui/content/UiContent';
import { default as GatePulseIcon } from './gate-pulse.svg?react';
import { default as KeyPowerIcon } from './key-power.svg?react';
import { default as KeyTurnedIcon } from './key-turned.svg?react';
import { effects as sharedEffects } from './quarantineGateEffects.shared';

export const effects = defineUiEffects(sharedEffects, {
    keyPower: {
        name: 'Key Power',
        description: <>This system is running 2 power higher for a while, enough to turn its Shutdown Key.</>,
        image: KeyPowerIcon,
    },
    gatePulse: {
        name: 'Gate Pulse',
        description: <>A pulse from the quarantine gate has passed through this system. It does no harm.</>,
        image: GatePulseIcon,
    },
    keyTurned: {
        name: 'Key Turned',
        description: <>This system's Shutdown Key is turned. It turns back on its own.</>,
        image: KeyTurnedIcon,
    },
});
