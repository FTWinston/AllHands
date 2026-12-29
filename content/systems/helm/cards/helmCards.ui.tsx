import { defineUiCards } from 'common-ui/content/UiContent';
import { CardImage } from 'common-ui/features/cards/components/CardImage';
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
        seconds, keep off the target ship&apos;s
        {' '}
        {side}
        , facing it. While the ship is there, its weapons are
        {' '}
        <Parameter name="accuracy" />
        % more accurate against the systems on that side.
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
            Get under way slowly, coming round towards a point as the ship picks up speed, then fly straight to it at a steady pace.
        </>,
        image: <CardImage src={slowAndSteadyImage} />,
    },
    backAway: {
        name: 'Back Away',
        description: 'Turn away from a point then reverse slowly towards it.',
        image: <ExampleIcon />,
    },
    zigZag: {
        name: 'Zig-zag',
        description: 'Weave gently from side to side while advancing towards a point, facing it the whole time. Longer moves zig and zag more.',
        image: <CardImage src={zigZagImage} />,
    },
    sharpTurn: {
        name: 'Sharp Turn',
        description: 'Carry straight on the way the ship is facing for a while, without turning first, then turn hard towards a point and fly straight to it.',
        image: <ExampleIcon />,
    },
    strafe: {
        name: 'Strafe',
        description: 'Slowly move a short distance without rotating at all.',
        image: <CardImage src={strafeImage} />,
    },
    sweep: {
        name: 'Sweep',
        description: 'Curve towards a point, swinging round to finish facing the closest hostile ship.',
        image: <CardImage src={sweepImage} />,
    },
    sweepLeft: {
        name: 'Sweep Left',
        description: 'Curve left towards a point, swinging round to finish facing the closest hostile ship.',
        image: <CardImage src={sweepImage} mirrored />,
    },
    sweepRight: {
        name: 'Sweep Right',
        description: 'Curve right towards a point, swinging round to finish facing the closest hostile ship.',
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
            Turn towards a point then race straight to it. Gain
            {' '}
            <Parameter name="momentum" />
            {' '}
            Momentum.
        </>,
        image: <CardImage src={burnImage} />,
    },
    thrusterKick: {
        name: 'Thruster Kick',
        description: <>
            A quick hop to a point ahead of the ship, or well off to one side, turning as it goes. Gain
            {' '}
            <Parameter name="momentum" />
            {' '}
            Momentum.
        </>,
        image: <ExampleIcon />,
    },
    punchIt: {
        name: 'Punch It',
        description: <>
            Race to a point ahead of the ship, turning as it goes. For each level of Momentum, it's
            {' '}
            <Parameter name="speedPerMomentum" />
            % faster and has
            {' '}
            <Parameter name="evasionPerMomentum" />
            % more evasion. Spends it all, and draws a card for each level spent.
        </>,
        image: <ExampleIcon />,
    },
    overdrive: {
        name: 'Overdrive',
        description: <>
            Push the engines past their limit for
            {' '}
            <Parameter name="duration" />
            {' '}
            seconds. Each maneuver started meanwhile gains
            {' '}
            <Parameter name="momentum" />
            {' '}
            more Momentum, and puts
            {' '}
            <Parameter name="flux" />
            {' '}
            Flux on the helm system.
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
            Momentum to sidestep
            {' '}
            <Parameter name="distance" />
            {' '}
            units, away from the closest hostile ship, and draw a card. Every ship aiming at this one loses its aim: Lock on it is dropped, and weapons that hold aim start over.
        </>,
        image: <ExampleIcon />,
    },
    snapRoll: {
        name: 'Snap Roll',
        description: <>
            Only during another maneuver. Cut it short by flipping round to face back the way the ship is going, sliding on as it does. Counts as finishing that maneuver, so it gains
            {' '}
            <Parameter name="momentum" />
            {' '}
            Momentum, and the next maneuver can follow on.
        </>,
        image: <ExampleIcon />,
    },
    drift: {
        name: 'Drift',
        description: <>
            Cut the engines and slide on the way the ship is going, turning to face a point.
            Needs Momentum, which it all spends: it slides
            {' '}
            <Parameter name="distancePerMomentum" />
            {' '}
            units, and has
            {' '}
            <Parameter name="evasionPerMomentum" />
            % more evasion, for each level. Draws a card.
        </>,
        image: <ExampleIcon />,
    },
    evasiveManeuvers: {
        name: 'Evasive Maneuvers',
        description: <>
            Fly a fixed pattern of turns for
            {' '}
            <Parameter name="duration" />
            {' '}
            seconds. The ship has high evasion, but its weapons are
            {' '}
            <Parameter name="accuracyLoss" />
            % less accurate.
        </>,
        image: <ExampleIcon />,
    },
    patternAlpha: {
        name: 'Pattern Alpha',
        description: <>
            Loop round to the right through a whole circle, crossing its own path, and carry on. Ends about 12 units ahead, facing the way it started. The ship has high evasion, but its weapons are
            {' '}
            <Parameter name="accuracyLoss" />
            % less accurate.
        </>,
        image: <ExampleIcon />,
    },
    patternBeta: {
        name: 'Pattern Beta',
        description: <>
            Break hard right, round through three quarters of a circle, then cut back across its own path. Ends beside where it started, facing right. The ship has high evasion, but its weapons are
            {' '}
            <Parameter name="accuracyLoss" />
            % less accurate.
        </>,
        image: <ExampleIcon />,
    },
    patternGamma: {
        name: 'Pattern Gamma',
        description: <>
            Hook hard left, round across its own path, and back the way it came. Ends about 9 units to the right, facing back. The ship has high evasion, but its weapons are
            {' '}
            <Parameter name="accuracyLoss" />
            % less accurate.
        </>,
        image: <ExampleIcon />,
    },
    broadside: {
        name: 'Broadside',
        description: 'Turn towards a point and move briskly to it, turning side-on towards the closest hostile ship half way there, then straightening up again.',
        image: <CardImage src={broadsideImage} />,
    },
    slingshot: {
        name: 'Slingshot',
        description: <>
            Fly at the closest hostile ship, swing round its far side, and out to a point. Gain
            {' '}
            <Parameter name="momentum" />
            {' '}
            Momentum.
        </>,
        image: <ExampleIcon />,
    },
    lockOn: {
        name: 'Lock On',
        description: <>
            Stop the ship, then keep turning to face the target ship for
            {' '}
            <Parameter name="duration" />
            {' '}
            seconds. The ship's weapons are
            {' '}
            <Parameter name="accuracy" />
            % more accurate while it does.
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
            seconds, keep facing the target ship, backing away to keep at least
            {' '}
            <Parameter name="range" />
            {' '}
            units from it (or the range it started at, if further) as it closes in.
        </>,
        image: <ExampleIcon />,
    },
    holdFast: {
        name: 'Hold Fast',
        description: <>
            Only while flying Pivot, Strafe, Broadside, Lock On, Stand Off or Whip Round. Make it last
            {' '}
            <Parameter name="duration" />
            {' '}
            seconds longer, holding still where it ends, and the ship's weapons
            {' '}
            <Parameter name="accuracy" />
            % more accurate until it ends.
        </>,
        image: <ExampleIcon />,
    },
    whipRound: {
        name: 'Whip Round',
        description: <>
            Spend all Momentum to snap round onto the target ship and keep facing it for
            {' '}
            <Parameter name="baseDuration" />
            {' '}
            seconds, plus
            {' '}
            <Parameter name="durationPerMomentum" />
            {' '}
            for each level spent. The ship's weapons are
            {' '}
            <Parameter name="accuracyPerMomentum" />
            % more accurate for each level. Draws a card.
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
            seconds, close to
            {' '}
            <Parameter name="radius" />
            {' '}
            units from the target ship and circle it at a steady pace, keeping one side to it. Gain
            {' '}
            <Parameter name="momentum" />
            {' '}
            Momentum for every
            {' '}
            <Parameter name="momentumInterval" />
            {' '}
            seconds spent circling.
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
            seconds, close to
            {' '}
            <Parameter name="radius" />
            {' '}
            units from the target ship and circle it at a steady pace, always facing it.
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
            seconds, hold the point between the target ship and the hostile ship closest to it, blocking shots at the target ship that pass through.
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
            seconds, keep close behind the target ship, in its rear arc. While the ship is within
            {' '}
            <Parameter name="rearArc" />
            {' '}
            degrees of straight behind it, the target ship's evasion doesn't count against its weapons.
        </>,
        image: <ExampleIcon />,
    },
    workTheAngle: {
        name: 'Work the Angle',
        description: 'Keep off the bow, port or starboard side of the target ship, facing it, so the ship\'s weapons can get at the systems on that side.',
        image: <ExampleIcon />,
    },
    workTheAngleBow: {
        name: 'Work the Bow',
        description: workTheAngleDescription('bow'),
        image: <ExampleIcon />,
    },
    workTheAnglePort: {
        name: 'Work the Port Side',
        description: workTheAngleDescription('port side'),
        image: <ExampleIcon />,
    },
    workTheAngleStarboard: {
        name: 'Work the Starboard Side',
        description: workTheAngleDescription('starboard side'),
        image: <ExampleIcon />,
    },
    pirouette: {
        name: 'Pirouette',
        description: <>
            Spend
            {' '}
            <Parameter name="momentumCost" />
            {' '}
            Momentum to dart in to
            {' '}
            <Parameter name="radius" />
            {' '}
            units from the target ship, swing half way round it whichever way the ship is already going, facing it all the way, and stop on its far side, looking at the side of it opposite the one it started from. Draws a card.
        </>,
        image: <ExampleIcon />,
    },
    attackRun: {
        name: 'Attack Run',
        description: <>
            Make a pass at the target ship, facing it all the way: fly in alongside it, then round behind it, for
            {' '}
            <Parameter name="duration" />
            {' '}
            seconds. Tactical has
            {' '}
            <Parameter name="power" />
            {' '}
            more power while it lasts.
        </>,
        image: <ExampleIcon />,
    },
});
