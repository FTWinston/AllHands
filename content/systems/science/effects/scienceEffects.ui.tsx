import { EffectLevel, EffectSide } from 'common-ui/components/EffectLevelContext';
import { defineUiEffects } from 'common-ui/content/UiContent';
import { default as ExampleIcon } from 'common-ui/icons/exampleIcon.svg?react';
import { effects as sharedEffects } from './scienceEffects.shared';

export const effects = defineUiEffects(sharedEffects, {
    antiprotonResidue: {
        name: 'Antiproton Residue',
        description: <>
            Hostile sensors have accumulated antiprotons on this system, increasing its damage taken from all sources by
            {' '}
            <EffectLevel />
            %.
        </>,
        image: ExampleIcon,
    },
    chronitonSaturation: {
        name: 'Chroniton Saturation',
        description: <>
            Saturated by chroniton particles from hostile sensors, this system fails every other card draw.
        </>,
        image: ExampleIcon,
    },
    polaronBombardment: {
        name: 'Polaron Bombardment',
        description: <>
            Hostile sensors have bombarded this system with polarons, reducing its power by
            {' '}
            <EffectLevel />
            .
        </>,
        image: ExampleIcon,
    },
    polaronAccumulation: {
        name: 'Polaron Accumulation',
        description: <>
            Increase this system's power by 1.
        </>,
        image: ExampleIcon,
    },
    tetryonSaturation: {
        name: 'Tetryon Saturation',
        description: <>
            Saturated by tetryon particles from hostile sensors: shots aimed at this system are
            {' '}
            <EffectLevel />
            % more accurate.
        </>,
        image: ExampleIcon,
    },
    reducedCardCost: {
        name: 'Reduced Card Cost',
        description: <>
            The cost of playing the next card is reduced by 1.
        </>,
        image: ExampleIcon,
    },
    insight: {
        name: 'Insight',
        description: <>
            Science has learned
            {' '}
            <EffectLevel />
            {' '}
            Insight from its scans, which some of its cards spend. Scanning a system or reading a hand gains 1, and finding a vulnerability gains 2, up to 5.
        </>,
        image: ExampleIcon,
    },
    predictiveModel: {
        name: 'Predictive Model',
        description: <>
            Hostile sensors are predicting this ship's fire: its shots are
            {' '}
            <EffectLevel />
            % less accurate.
        </>,
        image: ExampleIcon,
    },
    jammed: {
        name: 'Jammed',
        description: <>
            This ship is jamming sensors: scans of it by other ships fail.
        </>,
        image: ExampleIcon,
    },
    gravitonDrag: {
        name: 'Graviton Drag',
        description: <>
            Gravitons from hostile sensors are dragging on this ship: maneuvers it starts are
            {' '}
            <EffectLevel />
            % slower.
        </>,
        image: ExampleIcon,
    },
    chronitonEcho: {
        name: 'Chroniton Echo',
        description: <>
            Phased chronitons from hostile sensors are echoing through this system. When this runs out, the timer of every particle effect on the system restarts.
        </>,
        image: ExampleIcon,
    },
    halfLife: {
        name: 'Half-life',
        description: <>
            Hostile sensors are holding this system's particles in place: its particle effects don't run out.
        </>,
        image: ExampleIcon,
    },
    crossReaction: {
        name: 'Cross-reaction',
        description: <>
            The particles on this system are reacting with each other: it has no power.
        </>,
        image: ExampleIcon,
    },
    weakPointForming: {
        name: 'Weak Point Forming',
        description: <>
            A hostile deflector is opening a weak point on the ship's
            {' '}
            <EffectSide />
            . Once it's open, the next shot to hit it from that side does
            {' '}
            <EffectLevel />
            % more damage. Purge it, or have helm turn that side away.
        </>,
        image: ExampleIcon,
    },
    weakPoint: {
        name: 'Weak Point',
        description: <>
            A hostile deflector has opened a weak point on the ship's
            {' '}
            <EffectSide />
            . The next shot to hit it from that side does
            {' '}
            <EffectLevel />
            % more damage. Purge it, or have helm turn that side away.
        </>,
        image: ExampleIcon,
    },
    antiprotonShielding: {
        name: 'Antiproton Shielding',
        description: <>
            A friendly deflector has screened this system with antiprotons, reducing its damage taken from all sources by
            {' '}
            <EffectLevel />
            %.
        </>,
        image: ExampleIcon,
    },
    tetryonScattering: {
        name: 'Tetryon Scattering',
        description: <>
            Tetryons from a friendly deflector are scattering sensors around this system: shots aimed at it are
            {' '}
            <EffectLevel />
            % less accurate.
        </>,
        image: ExampleIcon,
    },
    chronitonAcceleration: {
        name: 'Chroniton Acceleration',
        description: <>
            Chronitons from a friendly deflector are speeding this system up: every other card it draws brings an extra one.
        </>,
        image: ExampleIcon,
    },
    polaronCharge: {
        name: 'Polaron Charge',
        description: <>
            A friendly deflector has charged this system with polarons, increasing its power by
            {' '}
            <EffectLevel />
            .
        </>,
        image: ExampleIcon,
    },
    gravitonLift: {
        name: 'Graviton Lift',
        description: <>
            Gravitons from a friendly deflector are lifting this ship: maneuvers it starts are
            {' '}
            <EffectLevel />
            % faster.
        </>,
        image: ExampleIcon,
    },
});
