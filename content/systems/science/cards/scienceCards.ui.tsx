import { defineUiCards } from 'common-ui/content/UiContent';
import { Distance } from 'common-ui/features/cards/components/Distance';
import { Parameter } from 'common-ui/features/cards/components/Parameter';
import { Trait } from 'common-ui/features/cards/components/Trait';
import { default as ExampleIcon } from 'common-ui/icons/exampleIcon.svg?react';
import { cards as sharedCards } from './scienceCards.shared';

export const cards = defineUiCards(sharedCards, {
    passiveScan: {
        name: 'Passive Scan',
        description: <>
            No special behaviour.
        </>,
        image: <ExampleIcon />,
    },
    antiprotonScan: {
        name: 'Antiproton Scan',
        description: <>
            The scanned system takes
            {' '}
            <Parameter name="effectLevel" />
            % more damage for
            {' '}
            <Parameter name="duration" />
            {' '}
            seconds.
        </>,
        image: <ExampleIcon />,
    },
    tetryonScan: {
        name: 'Tetryon Scan',
        description: <>
            Shots aimed at the system are
            {' '}
            <Parameter name="accuracyIncrease" />
            % more accurate for
            {' '}
            <Parameter name="duration" />
            {' '}
            seconds. Cancels the shield tuning, and the next
            {' '}
            <Parameter name="scrambleCards" />
            .
        </>,
        image: <ExampleIcon />,
    },
    chronitonScan: {
        name: 'Chroniton Scan',
        description: <>
            The scanned system fails every other card draw for
            {' '}
            <Parameter name="duration" />
            {' '}
            seconds.
        </>,
        image: <ExampleIcon />,
    },
    polaronScan: {
        name: 'Polaron Scan',
        description: <>
            The scanned system has
            {' '}
            <Parameter name="effectLevel" />
            {' '}
            less power for
            {' '}
            <Parameter name="duration" />
            {' '}
            seconds.
        </>,
        image: <ExampleIcon />,
    },
    invertedPulseScan: {
        name: 'Inverted Pulse Scan',
        description: <>
            Draw 2 cards.
        </>,
        image: <ExampleIcon />,
    },
    coherentBeamScan: {
        name: 'Coherent Beam Scan',
        description: <>
            Also finds the system's vulnerability.
        </>,
        image: <ExampleIcon />,
    },
    phasedBurstScan: {
        name: 'Phased Burst Scan',
        description: <>
            Your next card costs 1 less.
        </>,
        image: <ExampleIcon />,
    },
    phasedPolaronScan: {
        name: 'Phased Polaron Scan',
        description: <>
            Gives you 1 more power for
            {' '}
            <Parameter name="duration" />
            {' '}
            seconds.
        </>,
        image: <ExampleIcon />,
    },
    coherentTetryonScan: {
        name: 'Coherent Tetryon Scan',
        description: <>
            Shots aimed at the system are
            {' '}
            <Parameter name="accuracyIncrease" />
            % more accurate for
            {' '}
            <Parameter name="duration" />
            {' '}
            seconds.
        </>,
        image: <ExampleIcon />,
    },
    coherentChronitonScan: {
        name: 'Coherent Chroniton Scan',
        description: <>
            Finding a vulnerability fills your hand with
            {' '}
            <Trait trait="expendable" external />
            {' '}
            copies of the last drawn card.
        </>,
        image: <ExampleIcon />,
    },
    invertedAntiprotonScan: {
        name: 'Inverted Antiproton Scan',
        description: <>
            Every other system of the scanned ship takes
            {' '}
            <Parameter name="effectLevel" />
            % more damage for
            {' '}
            <Parameter name="duration" />
            {' '}
            seconds.
        </>,
        image: <ExampleIcon />,
    },
    invertedChronitonScan: {
        name: 'Inverted Chroniton Scan',
        description: <>
            Finding a vulnerability fills your hand with cards from the bottom of your deck.
        </>,
        image: <ExampleIcon />,
    },
    deepScan: {
        name: 'Deep Scan',
        description: <>
            Gain 1 extra Insight for each harmful effect on the scanned system.
        </>,
        image: <ExampleIcon />,
    },
    phasedChronitonScan: {
        name: 'Phased Chroniton Scan',
        description: <>
            Leaves a particle effect that, after
            {' '}
            <Parameter name="delay" />
            {' '}
            seconds, restarts the timer of every particle effect on the system.
        </>,
        image: <ExampleIcon />,
    },
    crossReference: {
        name: 'Cross-reference',
        description: <>
            Gain
            {' '}
            <Parameter name="extraInsight" />
            {' '}
            extra Insight if the system was identified already.
        </>,
        image: <ExampleIcon />,
    },
    activePing: {
        name: 'Active Ping',
        description: <>
            Identifies every system. Hostile ships within
            {' '}
            <Distance name="range" />
            {' '}
            find you for
            {' '}
            <Parameter name="duration" />
            {' '}
            seconds, or your ghosts instead, if you have any.
        </>,
        image: <ExampleIcon />,
    },
    passiveListen: {
        name: 'Passive Listen',
        description: <>
            If this ship is jamming, it goes on for
            {' '}
            <Parameter name="jamExtension" />
            {' '}
            seconds longer.
        </>,
        image: <ExampleIcon />,
    },
    jam: {
        name: 'Jam',
        description: <>
            Hostile ships lose sight of this ship for
            {' '}
            <Parameter name="duration" />
            {' '}
            seconds, or until it fires.
        </>,
        image: <ExampleIcon />,
    },
    sensorGhost: {
        name: 'Sensor Ghost',
        description: <>
            Leave a ghost, flying on from here for
            {' '}
            <Parameter name="duration" />
            {' '}
            seconds. Hostile ships take it for this ship until they shoot or scan it.
        </>,
        image: <ExampleIcon />,
    },
    ghostFleet: {
        name: 'Ghost Fleet',
        description: <>
            Leave two ghosts, flying off to either side for
            {' '}
            <Parameter name="duration" />
            {' '}
            seconds. Hostile ships take them for this ship until they shoot or scan them.
        </>,
        image: <ExampleIcon />,
    },
    backlash: {
        name: 'Backlash',
        description: <>
            For
            {' '}
            <Parameter name="duration" />
            {' '}
            seconds, any system that shoots or scans one of your ghosts loses
            {' '}
            <Parameter name="powerLoss" />
            {' '}
            power for
            {' '}
            <Parameter name="powerLossDuration" />
            {' '}
            seconds.
        </>,
        image: <ExampleIcon />,
    },
    ambush: {
        name: 'Ambush',
        description: <>
            For
            {' '}
            <Parameter name="duration" />
            {' '}
            seconds, this ship's shots do
            {' '}
            <Parameter name="damageIncrease" />
            % more damage to ships that aren't aiming at it.
        </>,
        image: <ExampleIcon />,
    },
    firingSolution: {
        name: 'Firing Solution',
        description: <>
            Spend
            {' '}
            <Parameter name="insightCost" />
            {' '}
            Insight: tactical is given an
            {' '}
            <Trait trait="expendable" external />
            {' '}
            card that makes a weapon's next shot more accurate.
        </>,
        image: <ExampleIcon />,
    },
    firingSolutionShot: {
        name: 'Calculated Shot',
        description: <>
            <Trait trait="expendable" />
            {' '}
            A weapon's next shot is
            {' '}
            <Parameter name="accuracyIncrease" />
            % more accurate. Worth
            {' '}
            <Parameter name="chargeValue" />
            {' '}
            on its charge meter.
        </>,
        image: <ExampleIcon />,
    },
    plottedCourse: {
        name: 'Plotted Course',
        description: <>
            Spend
            {' '}
            <Parameter name="insightCost" />
            {' '}
            Insight: helm is given an
            {' '}
            <Trait trait="expendable" external />
            {' '}
            maneuver, which is fast and has high evasion.
        </>,
        image: <ExampleIcon />,
    },
    plottedCourseManeuver: {
        name: 'Flank Run',
        description: <>
            <Trait trait="expendable" />
            {' '}
            A plotted course: fly fast to a point, to come at the scanned ship from its blind side.
        </>,
        image: <ExampleIcon />,
    },
    eureka: {
        name: 'Eureka',
        description: <>
            Spend
            {' '}
            <Parameter name="insightCost" />
            {' '}
            Insight: start a weak point on the system being scanned. The next shot to hit it does
            {' '}
            <Parameter name="damageBonus" />
            % more damage.
        </>,
        image: <ExampleIcon />,
    },
    predictiveModel: {
        name: 'Predictive Model',
        description: <>
            Spend
            {' '}
            <Parameter name="insightCost" />
            {' '}
            Insight: the scanned ship's shots are
            {' '}
            <Parameter name="accuracyReduction" />
            % less accurate for
            {' '}
            <Parameter name="duration" />
            {' '}
            seconds.
        </>,
        image: <ExampleIcon />,
    },
    catalyse: {
        name: 'Catalyse',
        description: <>
            Remove every particle effect from the system being scanned. It takes
            {' '}
            <Parameter name="damagePerEffect" />
            {' '}
            damage for each one removed.
        </>,
        image: <ExampleIcon />,
    },
    halfLife: {
        name: 'Half-life',
        description: <>
            For
            {' '}
            <Parameter name="duration" />
            {' '}
            seconds, particle effects on the system being scanned don't run out.
        </>,
        image: <ExampleIcon />,
    },
    crossReaction: {
        name: 'Cross-reaction',
        description: <>
            If the system being scanned has
            {' '}
            <Parameter name="effectsNeeded" />
            {' '}
            different particle effects, it loses all its power for
            {' '}
            <Parameter name="duration" />
            {' '}
            seconds.
        </>,
        image: <ExampleIcon />,
    },
    saturate: {
        name: 'Saturate',
        description: <>
            Multiply the level of every particle effect on the system being scanned by
            {' '}
            <Parameter name="multiplier" />
            .
        </>,
        image: <ExampleIcon />,
    },
});
