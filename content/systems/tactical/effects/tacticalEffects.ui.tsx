import { defineUiEffects } from 'common-ui/content/UiContent';
import { default as CalledShotIcon } from './called-shot.svg?react';
import { default as FlareBurningIcon } from './flare-burning.svg?react';
import { default as HeldByTractorBeamIcon } from './held-by-tractor-beam.svg?react';
import { default as HoldingFireIcon } from './holding-fire.svg?react';
import { default as LockIcon } from './lock.svg?react';
import { default as PaintingTargetIcon } from './painting-target.svg?react';
import { default as SustainedFireIcon } from './sustained-fire.svg?react';
import { effects as sharedEffects, sustainedFireAccuracy, sustainedFireDuration } from './tacticalEffects.shared';
import { default as TractorBeamEngagedIcon } from './tractor-beam-engaged.svg?react';

export const effects = defineUiEffects(sharedEffects, {
    flareBurning: {
        name: 'Flare Burning',
        description: <>A flare launched from this ship is burning, dazzling sensors nearby.</>,
        image: FlareBurningIcon,
    },
    holdingFire: {
        name: 'Holding Fire',
        description: <>Weapons can't fire, and Lock doesn't fade. When this ends, Lock is gained on the ship that was tactical's target when it began.</>,
        image: HoldingFireIcon,
    },
    calledShot: {
        name: 'Called Shot',
        description: <>Every crew system of the locked ship can be aimed at, from any side of it, until the next shot at it.</>,
        image: CalledShotIcon,
    },
    paintingTarget: {
        name: 'Painting Target',
        description: <>Lock on the painted ship goes up a level every few seconds, as long as it's in a weapon's arc and range.</>,
        image: PaintingTargetIcon,
    },
    sustainedFire: {
        name: 'Sustained Fire',
        description: <>{`Every weapon is ${sustainedFireAccuracy}% more accurate, until ${sustainedFireDuration / 1000} seconds pass without a shot.`}</>,
        image: SustainedFireIcon,
    },
    lock: {
        name: 'Lock',
        description: <>Weapons are locked onto one ship. Each level makes every shot at it more accurate. Lock fades by a level each time a while passes without any being gained.</>,
        image: LockIcon,
    },
    heldByTractorBeam: {
        name: 'Held by Tractor Beam',
        description: <>Another ship has this one in its tractor beam, heavily slowing every maneuver started. The beam breaks if the ships get too far apart, or if this ship starts a maneuver with more power at its helm, plus its Momentum, than the holder has at its tactical.</>,
        image: HeldByTractorBeamIcon,
    },
    tractorBeamEngaged: {
        name: 'Tractor Beam Engaged',
        description: <>This ship is holding another in its tractor beam, slowing every maneuver it starts as it tows. The beam breaks if the ships get too far apart.</>,
        image: TractorBeamEngagedIcon,
    },
});
