import { EffectAdvice, EffectLevel, EffectSide } from 'common-ui/components/EffectLevelContext';
import { defineUiEffects } from 'common-ui/content/UiContent';
import { default as AmbushIcon } from './ambush.svg?react';
import { default as AntiprotonResidueIcon } from './antiproton-residue.svg?react';
import { default as AntiprotonShieldingIcon } from './antiproton-shielding.svg?react';
import { default as BacklashIcon } from './backlash.svg?react';
import { default as ChronitonAccelerationIcon } from './chroniton-acceleration.svg?react';
import { default as ChronitonEchoIcon } from './chroniton-echo.svg?react';
import { default as ChronitonSaturationIcon } from './chroniton-saturation.svg?react';
import { default as CrossReactionIcon } from './cross-reaction.svg?react';
import { default as GravitonDragIcon } from './graviton-drag.svg?react';
import { default as GravitonLiftIcon } from './graviton-lift.svg?react';
import { default as HalfLifeIcon } from './half-life.svg?react';
import { default as InsightIcon } from './insight.svg?react';
import { default as JammedIcon } from './jammed.svg?react';
import { default as PolaronAccumulationIcon } from './polaron-accumulation.svg?react';
import { default as PolaronBombardmentIcon } from './polaron-bombardment.svg?react';
import { default as PolaronChargeIcon } from './polaron-charge.svg?react';
import { default as PredictiveModelIcon } from './predictive-model.svg?react';
import { default as ReducedCardCostIcon } from './reduced-card-cost.svg?react';
import { ambushDamageIncrease, backlashPowerLoss, effects as sharedEffects } from './scienceEffects.shared';
import { default as TetryonSaturationIcon } from './tetryon-saturation.svg?react';
import { default as TetryonScatteringIcon } from './tetryon-scattering.svg?react';
import { default as WeakPointFormingIcon } from './weak-point-forming.svg?react';
import { default as WeakPointIcon } from './weak-point.svg?react';

export const effects = defineUiEffects(sharedEffects, {
    antiprotonResidue: {
        name: 'Antiproton Residue',
        description: <>
            Hostile sensors have accumulated antiprotons on this system, increasing its damage taken from all sources by
            {' '}
            <EffectLevel />
            %.
        </>,
        image: AntiprotonResidueIcon,
    },
    chronitonSaturation: {
        name: 'Chroniton Saturation',
        description: <>
            Saturated by chroniton particles from another ship's sensors, this system fails every other card draw.
        </>,
        image: ChronitonSaturationIcon,
    },
    polaronBombardment: {
        name: 'Polaron Bombardment',
        description: <>
            Hostile sensors have bombarded this system with polarons, reducing its power by
            {' '}
            <EffectLevel />
            .
        </>,
        image: PolaronBombardmentIcon,
    },
    polaronAccumulation: {
        name: 'Polaron Accumulation',
        description: <>
            Increase this system's power by 1.
        </>,
        image: PolaronAccumulationIcon,
    },
    tetryonSaturation: {
        name: 'Tetryon Saturation',
        description: <>
            Saturated by tetryon particles from another ship's sensors: shots aimed at this system are
            {' '}
            <EffectLevel />
            % more accurate.
        </>,
        image: TetryonSaturationIcon,
    },
    reducedCardCost: {
        name: 'Reduced Card Cost',
        description: <>
            The cost of playing the next card is reduced by 1.
        </>,
        image: ReducedCardCostIcon,
    },
    insight: {
        name: 'Insight',
        description: <>
            Science has learned
            {' '}
            <EffectLevel />
            {' '}
            Insight from its scans, which some of its cards spend. Scanning a system gains 1, and finding a vulnerability gains 2, up to 5.
        </>,
        image: InsightIcon,
    },
    predictiveModel: {
        name: 'Predictive Model',
        description: <>
            Another ship's sensors are predicting this ship's fire: its shots are
            {' '}
            <EffectLevel />
            % less accurate.
        </>,
        image: PredictiveModelIcon,
    },
    jammed: {
        name: 'Jammed',
        description: <>
            This ship is jamming sensors: hostile ships can't see it, until it fires.
        </>,
        image: JammedIcon,
    },
    backlash: {
        name: 'Backlash',
        description: <>
            Any system that shoots or scans one of this ship's ghosts loses
            {' '}
            {backlashPowerLoss}
            {' '}
            power for a while.
        </>,
        image: BacklashIcon,
    },
    ambush: {
        name: 'Ambush',
        description: <>
            This ship's shots do
            {' '}
            {ambushDamageIncrease}
            % more damage to ships that aren't aiming at it.
        </>,
        image: AmbushIcon,
    },
    gravitonDrag: {
        name: 'Graviton Drag',
        description: <>
            Gravitons from another ship's sensors are dragging on this ship: maneuvers it starts are
            {' '}
            <EffectLevel />
            % slower.
        </>,
        image: GravitonDragIcon,
    },
    chronitonEcho: {
        name: 'Chroniton Echo',
        description: <>
            Phased chronitons from another ship's sensors are echoing through this system. When this runs out, the timer of every particle effect on the system restarts.
        </>,
        image: ChronitonEchoIcon,
    },
    halfLife: {
        name: 'Half-life',
        description: <>
            Hostile sensors are holding this system's particles in place: its particle effects don't run out.
        </>,
        image: HalfLifeIcon,
    },
    crossReaction: {
        name: 'Cross-reaction',
        description: <>
            The particles on this system are reacting with each other: it has no power.
        </>,
        image: CrossReactionIcon,
    },
    weakPointForming: {
        name: 'Weak Point Forming',
        description: <>
            Another ship's projector is opening a weak point on the ship's
            {' '}
            <EffectSide />
            . Once it's open, the next shot to hit it from that side does
            {' '}
            <EffectLevel />
            % more damage.
            <EffectAdvice> Purge it, or have helm turn that side away.</EffectAdvice>
        </>,
        image: WeakPointFormingIcon,
    },
    weakPoint: {
        name: 'Weak Point',
        description: <>
            Another ship's projector has opened a weak point on the ship's
            {' '}
            <EffectSide />
            . The next shot to hit it from that side does
            {' '}
            <EffectLevel />
            % more damage.
            <EffectAdvice> Purge it, or have helm turn that side away.</EffectAdvice>
        </>,
        image: WeakPointIcon,
    },
    antiprotonShielding: {
        name: 'Antiproton Shielding',
        description: <>
            A friendly projector has screened this system with antiprotons, reducing its damage taken from all sources by
            {' '}
            <EffectLevel />
            %.
        </>,
        image: AntiprotonShieldingIcon,
    },
    tetryonScattering: {
        name: 'Tetryon Scattering',
        description: <>
            Tetryons from a friendly projector are scattering sensors around this system: shots aimed at it are
            {' '}
            <EffectLevel />
            % less accurate.
        </>,
        image: TetryonScatteringIcon,
    },
    chronitonAcceleration: {
        name: 'Chroniton Acceleration',
        description: <>
            Chronitons from a friendly projector are speeding this system up: every other card it draws brings an extra one.
        </>,
        image: ChronitonAccelerationIcon,
    },
    polaronCharge: {
        name: 'Polaron Charge',
        description: <>
            A friendly projector has charged this system with polarons, increasing its power by
            {' '}
            <EffectLevel />
            .
        </>,
        image: PolaronChargeIcon,
    },
    gravitonLift: {
        name: 'Graviton Lift',
        description: <>
            Gravitons from a friendly projector are lifting this ship: maneuvers it starts are
            {' '}
            <EffectLevel />
            % faster.
        </>,
        image: GravitonLiftIcon,
    },
});
