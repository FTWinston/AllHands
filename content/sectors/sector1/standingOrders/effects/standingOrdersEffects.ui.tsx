import { defineUiEffects } from 'common-ui/content/UiContent';
import { default as CoherentPingIcon } from './coherent-ping.svg?react';
import { default as InvertedPingIcon } from './inverted-ping.svg?react';
import { default as PhasedPingIcon } from './phased-ping.svg?react';
import { effects as sharedEffects } from './standingOrdersEffects.shared';

export const effects = defineUiEffects(sharedEffects, {
    phasedPing: {
        name: 'Phased Ping',
        description: <>Something has pinged this system with a phased signal. It does no harm.</>,
        image: PhasedPingIcon,
    },
    coherentPing: {
        name: 'Coherent Ping',
        description: <>Something has pinged this system with a coherent signal. It does no harm.</>,
        image: CoherentPingIcon,
    },
    invertedPing: {
        name: 'Inverted Ping',
        description: <>Something has pinged this system with an inverted signal. It does no harm.</>,
        image: InvertedPingIcon,
    },
});
