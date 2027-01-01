import { defineUiCards } from 'common-ui/content/UiContent';
import { CardImage } from 'common-ui/features/cards/components/CardImage';
import { Distance } from 'common-ui/features/cards/components/Distance';
import { Keyword } from 'common-ui/features/cards/components/Keyword';
import { Parameter } from 'common-ui/features/cards/components/Parameter';
import { Trait } from 'common-ui/features/cards/components/Trait';
import { WarpAwayIcon } from 'common-ui/icons/cards/WarpAway';
import { default as ExampleIcon } from 'common-ui/icons/exampleIcon.svg?react';
import { cards as sharedCards } from './helmCards.shared';
import broadsideImage from './images/broadside.webp';
import burnImage from './images/burn.webp';
import lockOnImage from './images/lock-on.webp';
import pivotImage from './images/pivot.webp';
import slowAndSteadyImage from './images/slow-and-steady.webp';
import strafeImage from './images/strafe.webp';
import sweepImage from './images/sweep.webp';
import zigZagImage from './images/zig-zag.webp';

/** What each Work the Angle option says, for the side it keeps off. */
const workTheAngleDescription = (side: string) => (
    <>
        For
        {' '}
        <Parameter name="duration" />
        {' '}
        seconds, hold position off the target's
        {' '}
        {side}
        , facing it, for
        {' '}
        <Parameter name="accuracy" />
        % better accuracy against systems on that side.
    </>
);

export const cards = defineUiCards(sharedCards, {
    warpAway: {
        name: 'Warp Away',
        description: <>
            <Trait trait="priority" />
            {' '}
            Leave the area and return to the sector map.
        </>,
        image: <WarpAwayIcon />,
    },
    slowAndSteady: {
        name: 'Slow & Steady',
        description: <>
            <Trait trait="primary" />
            {' '}
            Fly to a point, slowly turning towards it as you go.
        </>,
        image: <CardImage src={slowAndSteadyImage} />,
    },
    backAway: {
        name: 'Back Away',
        description: 'Turn away from a point, then reverse slowly towards it.',
        image: <ExampleIcon />,
    },
    zigZag: {
        name: 'Zig-zag',
        description: 'Weave from side to side towards a point, facing it all the way.',
        image: <CardImage src={zigZagImage} />,
    },
    sharpTurn: {
        name: 'Sharp Turn',
        description: 'Carry straight on, then turn hard and fly to a point.',
        image: <ExampleIcon />,
    },
    strafe: {
        name: 'Strafe',
        description: 'Slide slowly to a nearby point, without turning.',
        image: <CardImage src={strafeImage} />,
    },
    sweep: {
        name: 'Sweep',
        description: 'Curve left or right to a point, ending up facing the closest hostile ship.',
        image: <CardImage src={sweepImage} />,
    },
    sweepLeft: {
        name: 'Sweep Left',
        description: 'Curve left to a point, ending up facing the closest hostile ship.',
        image: <CardImage src={sweepImage} mirrored />,
    },
    sweepRight: {
        name: 'Sweep Right',
        description: 'Curve right to a point, ending up facing the closest hostile ship.',
        image: <CardImage src={sweepImage} />,
    },
    pivot: {
        name: 'Pivot',
        description: 'Turn quickly on the spot to face a point.',
        image: <CardImage src={pivotImage} />,
    },
    burn: {
        name: 'Burn',
        description: <>
            Turn towards a point, then race to it. Gain
            {' '}
            <Parameter name="momentum" />
            {' '}
            <Keyword effect="momentum" />
            .
        </>,
        image: <CardImage src={burnImage} />,
    },
    thrusterKick: {
        name: 'Thruster Kick',
        description: <>
            Hop quickly to a point ahead or off to one side, turning on the way. Gain
            {' '}
            <Parameter name="momentum" />
            {' '}
            <Keyword effect="momentum" />
            .
        </>,
        image: <ExampleIcon />,
    },
    punchIt: {
        name: 'Punch It',
        description: <>
            Race to a point ahead. Spend all
            {' '}
            <Keyword effect="momentum" />
            : each level adds
            {' '}
            <Parameter name="speedPerMomentum" />
            % speed and
            {' '}
            <Parameter name="evasionPerMomentum" />
            % evasion, and draws a card.
        </>,
        image: <ExampleIcon />,
    },
    overdrive: {
        name: 'Overdrive',
        description: <>
            For
            {' '}
            <Parameter name="duration" />
            {' '}
            seconds, each maneuver you start gains
            {' '}
            <Parameter name="momentum" />
            {' '}
            extra
            {' '}
            <Keyword effect="momentum" />
            , and puts
            {' '}
            <Parameter name="flux" />
            {' '}
            Flux on helm.
        </>,
        image: <ExampleIcon />,
    },
    juke: {
        name: 'Juke',
        description: <>
            Spend
            {' '}
            <Parameter name="momentumCost" />
            {' '}
            <Keyword effect="momentum" />
            : sidestep away from the closest hostile ship. Ships aiming at you lose their aim and
            {' '}
            <Keyword effect="lock" />
            . Draw a card.
        </>,
        image: <ExampleIcon />,
    },
    snapRoll: {
        name: 'Snap Roll',
        description: <>
            Only during a maneuver. Cut it short, flipping round to face the way you came as you slide on. Gain
            {' '}
            <Parameter name="momentum" />
            {' '}
            <Keyword effect="momentum" />
            .
        </>,
        image: <ExampleIcon />,
    },
    drift: {
        name: 'Drift',
        description: <>
            Spend all
            {' '}
            <Keyword effect="momentum" />
            : slide onwards, turning to face a point. Each level adds
            {' '}
            <Distance name="distancePerMomentum" />
            {' '}
            and
            {' '}
            <Parameter name="evasionPerMomentum" />
            % evasion. Draw a card.
        </>,
        image: <ExampleIcon />,
    },
    evasiveManeuvers: {
        name: 'Evasive Maneuvers',
        description: <>
            For
            {' '}
            <Parameter name="duration" />
            {' '}
            seconds, fly a set pattern of turns. Your weapons are
            {' '}
            <Parameter name="accuracyLoss" />
            % less accurate.
        </>,
        image: <ExampleIcon />,
    },
    patternAlpha: {
        name: 'Pattern Alpha',
        description: <>
            Loop right, ending up further ahead, facing the same way. Your weapons are
            {' '}
            <Parameter name="accuracyLoss" />
            % less accurate.
        </>,
        image: <ExampleIcon />,
    },
    patternBeta: {
        name: 'Pattern Beta',
        description: <>
            Break right and loop back, ending up near where you started, facing right. Your weapons are
            {' '}
            <Parameter name="accuracyLoss" />
            % less accurate.
        </>,
        image: <ExampleIcon />,
    },
    patternGamma: {
        name: 'Pattern Gamma',
        description: <>
            Hook left and loop back, ending up off to the right, facing back. Your weapons are
            {' '}
            <Parameter name="accuracyLoss" />
            % less accurate.
        </>,
        image: <ExampleIcon />,
    },
    broadside: {
        name: 'Broadside',
        description: 'Fly to a point, turning side-on to the closest hostile ship half way there.',
        image: <CardImage src={broadsideImage} />,
    },
    slingshot: {
        name: 'Slingshot',
        description: <>
            Swing round the far side of the closest hostile ship, then out to a point. Gain
            {' '}
            <Parameter name="momentum" />
            {' '}
            <Keyword effect="momentum" />
            .
        </>,
        image: <ExampleIcon />,
    },
    lockOn: {
        name: 'Lock On',
        description: <>
            For
            {' '}
            <Parameter name="duration" />
            {' '}
            seconds, stop and keep facing the target. Your weapons are
            {' '}
            <Parameter name="accuracy" />
            % more accurate.
        </>,
        image: <CardImage src={lockOnImage} />,
    },
    standOff: {
        name: 'Stand Off',
        description: <>
            For
            {' '}
            <Parameter name="duration" />
            {' '}
            seconds, keep facing the target, backing away if it closes in. Stay at least
            {' '}
            <Distance name="range" />
            {' '}
            from it.
        </>,
        image: <ExampleIcon />,
    },
    holdFast: {
        name: 'Hold Fast',
        description: <>
            Add
            {' '}
            <Parameter name="duration" />
            {' '}
            seconds and
            {' '}
            <Parameter name="accuracy" />
            % weapon accuracy to your current Pivot, Strafe, Broadside, Lock On, Stand Off or Whip Round.
        </>,
        image: <ExampleIcon />,
    },
    whipRound: {
        name: 'Whip Round',
        description: <>
            Spend all
            {' '}
            <Keyword effect="momentum" />
            : snap to face the target for
            {' '}
            <Parameter name="baseDuration" />
            {' '}
            seconds. Each level adds
            {' '}
            <Parameter name="durationPerMomentum" />
            {' '}
            second and
            {' '}
            <Parameter name="accuracyPerMomentum" />
            % weapon accuracy. Draw a card.
        </>,
        image: <ExampleIcon />,
    },
    orbit: {
        name: 'Orbit',
        description: <>
            For
            {' '}
            <Parameter name="duration" />
            {' '}
            seconds, circle
            {' '}
            <Distance name="radius" />
            {' '}
            from the target, side-on to it. Gain
            {' '}
            <Parameter name="momentum" />
            {' '}
            <Keyword effect="momentum" />
            {' '}
            every
            {' '}
            <Parameter name="momentumInterval" />
            {' '}
            seconds.
        </>,
        image: <ExampleIcon />,
    },
    circleStrafe: {
        name: 'Circle Strafe',
        description: <>
            For
            {' '}
            <Parameter name="duration" />
            {' '}
            seconds, circle
            {' '}
            <Distance name="radius" />
            {' '}
            from the target, always facing it.
        </>,
        image: <ExampleIcon />,
    },
    interpose: {
        name: 'Interpose',
        description: <>
            For
            {' '}
            <Parameter name="duration" />
            {' '}
            seconds, stay between the target and the hostile ship closest to it, blocking shots at the target with your ship.
        </>,
        image: <ExampleIcon />,
    },
    shadow: {
        name: 'Shadow',
        description: <>
            For
            {' '}
            <Parameter name="duration" />
            {' '}
            seconds, stay close behind the target, facing it. While you're behind it, your weapons ignore its evasion.
        </>,
        image: <ExampleIcon />,
    },
    workTheAngle: {
        name: 'Work the Angle',
        description: 'Hold position off the target\'s bow, port or starboard, for better accuracy against systems on that side.',
        image: <ExampleIcon />,
    },
    workTheAngleBow: {
        name: 'Work the Bow',
        description: workTheAngleDescription('bow'),
        image: <ExampleIcon />,
    },
    workTheAnglePort: {
        name: 'Work the Port Side',
        description: workTheAngleDescription('port'),
        image: <ExampleIcon />,
    },
    workTheAngleStarboard: {
        name: 'Work the Starboard Side',
        description: workTheAngleDescription('starboard'),
        image: <ExampleIcon />,
    },
    pirouette: {
        name: 'Pirouette',
        description: <>
            Spend
            {' '}
            <Parameter name="momentumCost" />
            {' '}
            <Keyword effect="momentum" />
            : dart to
            {' '}
            <Distance name="radius" />
            {' '}
            from the target and swing round to its far side, always facing it. Draw a card.
        </>,
        image: <ExampleIcon />,
    },
    attackRun: {
        name: 'Attack Run',
        description: <>
            For
            {' '}
            <Parameter name="duration" />
            {' '}
            seconds, fly in alongside the target, then round behind it, always facing it. Tactical has
            {' '}
            <Parameter name="power" />
            {' '}
            more power.
        </>,
        image: <ExampleIcon />,
    },
});
