import { defineUiCards } from 'common-ui/content/UiContent';
import { Parameter } from 'common-ui/features/cards/components/Parameter';
import { Trait } from 'common-ui/features/cards/components/Trait';
import { default as ExampleIcon } from 'common-ui/icons/exampleIcon.svg?react';
import { cards as sharedCards } from './tacticalCards.shared';

export const cards = defineUiCards(sharedCards, {
    flare: {
        name: 'Flare',
        description: <>
            Launch a bright flare, which burns for
            {' '}
            <Parameter name="duration" />
            {' '}
            seconds and dazzles sensors nearby.
        </>,
        image: <ExampleIcon />,
    },
    laserArray: {
        name: 'Laser Array',
        description: <>
            A short-range, wide-arc
            {' '}
            <Trait trait="energyWeapon" />
            .
            {' '}
            Shots use
            {' '}
            <Parameter name="chargePerShot" />
            {' '}
            of
            {' '}
            <Parameter name="totalCharge" />
            {' '}
            total charge, dealing
            {' '}
            <Parameter name="damage" />
            {' '}
            damage.
        </>,
        image: <ExampleIcon />,
    },
    laserCannon: {
        name: 'Laser Cannon',
        description: <>
            A medium-range, narrow-arc
            {' '}
            <Trait trait="energyWeapon" />
            .
            {' '}
            Shots use
            {' '}
            <Parameter name="chargePerShot" />
            {' '}
            of
            {' '}
            <Parameter name="totalCharge" />
            {' '}
            total charge, dealing
            {' '}
            <Parameter name="damage" />
            {' '}
            damage.
        </>,
        image: <ExampleIcon />,
    },
    fusionTorpedo: {
        name: 'Fusion Torpedo',
        description: <>
            A long-range
            {' '}
            <Trait trait="torpedoWeapon" />
            .
            {' '}
            Shots use
            {' '}
            <Parameter name="chargePerShot" />
            {' '}
            of
            {' '}
            <Parameter name="totalCharge" />
            {' '}
            total charge, dealing
            {' '}
            <Parameter name="damage" />
            {' '}
            damage.
        </>,
        image: <ExampleIcon />,
    },
    highYield: {
        name: 'High Yield',
        description: <>
            A
            {' '}
            <Trait trait="torpedoWeapon" external />
            {' '}
            does
            {' '}
            <Parameter name="damageIncreasePercent" />
            % more damage.
        </>,
        image: <ExampleIcon />,
    },
    precisionFocus: {
        name: 'Precision Focus',
        description: <>
            A weapon is
            {' '}
            <Parameter name="accuracyIncrease" />
            % more accurate.
        </>,
        image: <ExampleIcon />,
    },
    dynamicLensing: {
        name: 'Dynamic Lensing',
        description: <>
            Widens the field of fire of an
            {' '}
            <Trait trait="energyWeapon" external />
            {' '}
            by 40 degrees on each side.
        </>,
        image: <ExampleIcon />,
    },
    extendedRange: {
        name: 'Extended Range',
        description: <>
            A weapon reaches
            {' '}
            <Parameter name="maxRangeIncrease" />
            {' '}
            further.
        </>,
        image: <ExampleIcon />,
    },
    proximityFuse: {
        name: 'Proximity Fuse',
        description: <>
            A
            {' '}
            <Trait trait="torpedoWeapon" external />
            {' '}
            gains
            {' '}
            <Trait trait="blast" />
            , and is
            {' '}
            <Parameter name="accuracyIncrease" />
            % more accurate.
        </>,
        image: <ExampleIcon />,
    },
    efficiency: {
        name: 'Efficiency',
        description: <>
            A weapon's shots each use
            {' '}
            <Parameter name="chargePerShotReduction" />
            {' '}
            less charge, but do
            {' '}
            <Parameter name="damageReductionPercent" />
            % less damage. Can't go on a weapon that only uses 1 a shot.
        </>,
        image: <ExampleIcon />,
    },
    capacitorBypass: {
        name: 'Capacitor Bypass',
        description: <>
            An
            {' '}
            <Trait trait="energyWeapon" external />
            {' '}
            gains
            {' '}
            <Trait trait="hairTrigger" />
            : it can fire before it's fully charged, and keep charging, but what each shot uses can't be charged again.
        </>,
        image: <ExampleIcon />,
    },
    lowYield: {
        name: 'Low Yield',
        description: <>
            A
            {' '}
            <Trait trait="torpedoWeapon" external />
            {' '}
            immediately gains
            {' '}
            <Parameter name="totalCharge" />
            {' '}
            charge, which is all it needs to fire a single shot, doing
            {' '}
            <Parameter name="damageReductionPercent" />
            % less damage.
        </>,
        image: <ExampleIcon />,
    },
    powerCell: {
        name: 'Power Cell',
        description: <>
            A weapon immediately gains
            {' '}
            <Parameter name="chargeGain" />
            {' '}
            charge.
        </>,
        image: <ExampleIcon />,
    },
    autocharge: {
        name: 'Autocharge',
        description: <>
            A weapon gains
            {' '}
            <Trait trait="autocharging" />
            : 1 charge every
            {' '}
            <Parameter name="chargeInterval" />
            {' '}
            seconds, until it's fully charged.
        </>,
        image: <ExampleIcon />,
    },
    reload: {
        name: 'Reload',
        description: <>
            A weapon gains
            {' '}
            <Trait trait="reloadable" />
            : once it's used up, it can be charged one more time.
        </>,
        image: <ExampleIcon />,
    },
    steadyFire: {
        name: 'Steady Fire',
        description: <>
            A weapon's shots steady your aim: from then on, each shot from any weapon makes all of them
            {' '}
            <Parameter name="accuracyPerShot" />
            % more accurate, up to
            {' '}
            <Parameter name="maxAccuracy" />
            %, until you go
            {' '}
            <Parameter name="duration" />
            {' '}
            seconds without firing.
        </>,
        image: <ExampleIcon />,
    },
    ionicSurge: {
        name: 'Ionic Surge',
        description: <>
            A weapon gains
            {' '}
            <Trait trait="overloading" />
            .
        </>,
        image: <ExampleIcon />,
    },
    overcharge: {
        name: 'Overcharge',
        description: <>
            All of a weapon's shots as one, at
            {' '}
            <Parameter name="damageMultiplier" />
            % of their damage. Firing it damages both the weapon's card and this one.
        </>,
        image: <ExampleIcon />,
    },
    pulseArray: {
        name: 'Pulse Array',
        description: <>
            A medium-range, wide-arc
            {' '}
            <Trait trait="energyWeapon" />
            {' '}
            that's
            {' '}
            <Trait trait="jolting" />
            .
            {' '}
            Shots use
            {' '}
            <Parameter name="chargePerShot" />
            {' '}
            of
            {' '}
            <Parameter name="totalCharge" />
            {' '}
            total charge, dealing
            {' '}
            <Parameter name="damage" />
            {' '}
            damage.
        </>,
        image: <ExampleIcon />,
    },
    photonicCannon: {
        name: 'Photonic Cannon',
        description: <>
            A long-range
            {' '}
            <Trait trait="energyWeapon" />
            {' '}
            that's
            {' '}
            <Trait trait="reloadable" />
            : once it's used up, it can be charged one more time.
            {' '}
            Shots use
            {' '}
            <Parameter name="chargePerShot" />
            {' '}
            of
            {' '}
            <Parameter name="totalCharge" />
            {' '}
            total charge, dealing
            {' '}
            <Parameter name="damage" />
            {' '}
            damage.
        </>,
        image: <ExampleIcon />,
    },
    acquireLock: {
        name: 'Acquire Lock',
        description: <>
            Gain
            {' '}
            <Parameter name="lockGain" />
            {' '}
            Lock on a ship, losing any held on another. Each level makes every shot at it
            {' '}
            <Parameter name="accuracyPerLevel" />
            % more accurate. Lock fades by a level every
            {' '}
            <Parameter name="fadeSeconds" />
            s since it was last gained.
        </>,
        image: <ExampleIcon />,
    },
    holdFire: {
        name: 'Hold Fire',
        description: <>
            For
            {' '}
            <Parameter name="duration" />
            {' '}
            seconds, weapons can't fire. When it ends, gain
            {' '}
            <Parameter name="lockGain" />
            {' '}
            Lock on the locked ship. Needs a ship to be locked.
        </>,
        image: <ExampleIcon />,
    },
    paintTarget: {
        name: 'Paint Target',
        description: <>
            Paint a ship for
            {' '}
            <Parameter name="duration" />
            {' '}
            seconds: every
            {' '}
            <Parameter name="interval" />
            {' '}
            seconds that helm is holding steady (flying a Gun Platform manoeuvre), gain
            {' '}
            <Parameter name="lockGain" />
            {' '}
            Lock on it.
        </>,
        image: <ExampleIcon />,
    },
    calledShot: {
        name: 'Called Shot',
        description: <>
            Spend
            {' '}
            <Parameter name="lockCost" />
            {' '}
            Lock: every crew system of the locked ship can be aimed at, even if science hasn't identified it or it's on the far side, until the next shot at that ship, or for
            {' '}
            <Parameter name="duration" />
            {' '}
            seconds.
        </>,
        image: <ExampleIcon />,
    },
    focusFire: {
        name: 'Focus Fire',
        description: <>
            Each shot a weapon fires at the locked ship spends all Lock, doing
            {' '}
            <Parameter name="damagePerLock" />
            {' '}
            more damage for each level spent.
        </>,
        image: <ExampleIcon />,
    },
    alphaStrike: {
        name: 'Alpha Strike',
        description: <>
            Fire every shot left in every weapon that can fire at the locked ship. Spend all Lock: the first shot from each weapon does
            {' '}
            <Parameter name="damagePerLock" />
            {' '}
            more damage per level.
        </>,
        image: <ExampleIcon />,
    },
    fullSpread: {
        name: 'Full Spread',
        description: <>
            One volley of three shots instead, each
            {' '}
            <Parameter name="damageReductionPercent" />
            % weaker and
            {' '}
            <Parameter name="accuracyReduction" />
            % less accurate, loading with
            {' '}
            <Parameter name="loadMultiplier" />
            % of a shot's charge.
        </>,
        image: <ExampleIcon />,
    },
    phaseShift: {
        name: 'Phase Shift',
        description: <>
            A weapon gains
            {' '}
            <Trait trait="phasing" />
            , but each of its shots uses
            {' '}
            <Parameter name="chargePerShotIncrease" />
            {' '}
            more charge.
        </>,
        image: <ExampleIcon />,
    },
    quantumTorpedo: {
        name: 'Quantum Torpedo',
        description: <>
            A medium-range
            {' '}
            <Trait trait="torpedoWeapon" />
            {' '}
            that's
            {' '}
            <Trait trait="phasing" />
            .
            {' '}
            Shots use
            {' '}
            <Parameter name="chargePerShot" />
            {' '}
            of
            {' '}
            <Parameter name="totalCharge" />
            {' '}
            total charge, dealing
            {' '}
            <Parameter name="damage" />
            {' '}
            damage.
        </>,
        image: <ExampleIcon />,
    },
    siegeLance: {
        name: 'Siege Lance',
        description: <>
            A long-range, narrow-arc
            {' '}
            <Trait trait="energyWeapon" />
            {' '}
            that's
            {' '}
            <Trait trait="cumbersome" />
            {' '}
            and
            {' '}
            <Trait trait="phasing" />
            .
            {' '}
            Shots use
            {' '}
            <Parameter name="chargePerShot" />
            {' '}
            of
            {' '}
            <Parameter name="totalCharge" />
            {' '}
            total charge, dealing
            {' '}
            <Parameter name="damage" />
            {' '}
            damage.
        </>,
        image: <ExampleIcon />,
    },
    tractorBeam: {
        name: 'Tractor Beam',
        description: <>
            An
            {' '}
            <Trait trait="energised" />
            ,
            {' '}
            <Trait trait="rechargeable" />
            {' '}
            weapon that holds a ship, cancelling its manoeuvre and slowing its manoeuvres by
            {' '}
            <Parameter name="targetSlowdown" />
            %. Your own manoeuvres are slowed by
            {' '}
            <Parameter name="ownSlowdown" />
            % while it holds. Gain
            {' '}
            <Parameter name="lockGain" />
            {' '}
            Lock on the ship. Holds until it runs out of charge, losing
            {' '}
            <Parameter name="drainPerSecond" />
            {' '}
            a second. The ship can break free by starting a manoeuvre with more power at its helm, plus its Momentum, than your tactical has.
        </>,
        image: <ExampleIcon />,
    },
    ionProjector: {
        name: 'Ion Projector',
        description: <>
            A medium-range
            {' '}
            <Trait trait="energyWeapon" />
            {' '}
            that's
            {' '}
            <Trait trait="draining" />
            .
            {' '}
            Shots use
            {' '}
            <Parameter name="chargePerShot" />
            {' '}
            of
            {' '}
            <Parameter name="totalCharge" />
            {' '}
            total charge, dealing
            {' '}
            <Parameter name="damage" />
            {' '}
            damage.
        </>,
        image: <ExampleIcon />,
    },
    scrambler: {
        name: 'Scrambler',
        description: <>
            A medium-range
            {' '}
            <Trait trait="energyWeapon" />
            {' '}
            that's
            {' '}
            <Trait trait="scrambling" />
            .
            {' '}
            Shots use
            {' '}
            <Parameter name="chargePerShot" />
            {' '}
            of
            {' '}
            <Parameter name="totalCharge" />
            {' '}
            total charge, dealing
            {' '}
            <Parameter name="damage" />
            {' '}
            damage.
        </>,
        image: <ExampleIcon />,
    },
    logicBomb: {
        name: 'Logic Bomb',
        description: <>
            A long-range
            {' '}
            <Trait trait="torpedoWeapon" />
            {' '}
            that's
            {' '}
            <Trait trait="corrupting" />
            {' '}
            and
            {' '}
            <Trait trait="glitching" />
            .
            {' '}
            Shots use
            {' '}
            <Parameter name="chargePerShot" />
            {' '}
            of
            {' '}
            <Parameter name="totalCharge" />
            {' '}
            total charge, dealing
            {' '}
            <Parameter name="damage" />
            {' '}
            damage.
        </>,
        image: <ExampleIcon />,
    },
    plasmaWarhead: {
        name: 'Plasma Warhead',
        description: <>
            A
            {' '}
            <Trait trait="torpedoWeapon" external />
            {' '}
            gains
            {' '}
            <Trait trait="irradiating" />
            , but does half damage.
        </>,
        image: <ExampleIcon />,
    },
    telemetryRound: {
        name: 'Telemetry Round',
        description: <>
            A weapon gains
            {' '}
            <Trait trait="telemetry" />
            : science identifies each system it hits, so you can aim at it.
        </>,
        image: <ExampleIcon />,
    },
    disablingShot: {
        name: 'Disabling Shot',
        description: <>
            A weapon gains
            {' '}
            <Trait trait="hacking" />
            , and its hits damage the system they land on, but not the ship's hull.
        </>,
        image: <ExampleIcon />,
    },
    exploit: {
        name: 'Exploit',
        description: <>
            A weapon's shots aimed at a system do
            {' '}
            <Parameter name="damagePerNegativeEffect" />
            {' '}
            more damage for each negative effect on that system.
        </>,
        image: <ExampleIcon />,
    },
    cripple: {
        name: 'Cripple',
        description: <>
            A weapon's shots aimed at a system with any negative effects are
            {' '}
            <Trait trait="hacking" external />
            , for
            {' '}
            <Parameter name="hackSecondsPerNegativeEffect" />
            {' '}
            seconds per effect.
        </>,
        image: <ExampleIcon />,
    },
    disruptorCannon: {
        name: 'Disruptor Cannon',
        description: <>
            A medium-range
            {' '}
            <Trait trait="energyWeapon" />
            {' '}
            that's
            {' '}
            <Trait trait="disrupting" />
            .
            {' '}
            Shots use
            {' '}
            <Parameter name="chargePerShot" />
            {' '}
            of
            {' '}
            <Parameter name="totalCharge" />
            {' '}
            total charge, dealing
            {' '}
            <Parameter name="damage" />
            {' '}
            damage.
        </>,
        image: <ExampleIcon />,
    },
    resonanceCannon: {
        name: 'Resonance Cannon',
        description: <>
            A medium-range
            {' '}
            <Trait trait="energyWeapon" />
            {' '}
            that's
            {' '}
            <Trait trait="resonating" />
            .
            {' '}
            Shots use
            {' '}
            <Parameter name="chargePerShot" />
            {' '}
            of
            {' '}
            <Parameter name="totalCharge" />
            {' '}
            total charge, dealing
            {' '}
            <Parameter name="damage" />
            {' '}
            damage.
        </>,
        image: <ExampleIcon />,
    },
    antiprotonBeam: {
        name: 'Antiproton Beam',
        description: <>
            A long-range, narrow-arc
            {' '}
            <Trait trait="energyWeapon" />
            {' '}
            that's
            {' '}
            <Trait trait="annihilating" />
            .
            {' '}
            Shots use
            {' '}
            <Parameter name="chargePerShot" />
            {' '}
            of
            {' '}
            <Parameter name="totalCharge" />
            {' '}
            total charge, dealing
            {' '}
            <Parameter name="damage" />
            {' '}
            damage.
        </>,
        image: <ExampleIcon />,
    },
    tetryonPulse: {
        name: 'Tetryon Pulse',
        description: <>
            A medium-range, wide-arc
            {' '}
            <Trait trait="energyWeapon" />
            {' '}
            that's
            {' '}
            <Trait trait="marking" />
            .
            {' '}
            Shots use
            {' '}
            <Parameter name="chargePerShot" />
            {' '}
            of
            {' '}
            <Parameter name="totalCharge" />
            {' '}
            total charge, dealing
            {' '}
            <Parameter name="damage" />
            {' '}
            damage.
        </>,
        image: <ExampleIcon />,
    },
    gravitonLance: {
        name: 'Graviton Lance',
        description: <>
            A long-range, narrow-arc
            {' '}
            <Trait trait="energyWeapon" />
            {' '}
            that's
            {' '}
            <Trait trait="ensnaring" />
            .
            {' '}
            Shots use
            {' '}
            <Parameter name="chargePerShot" />
            {' '}
            of
            {' '}
            <Parameter name="totalCharge" />
            {' '}
            total charge, dealing
            {' '}
            <Parameter name="damage" />
            {' '}
            damage.
        </>,
        image: <ExampleIcon />,
    },
    plasmaTorpedo: {
        name: 'Plasma Torpedo',
        description: <>
            A long-range
            {' '}
            <Trait trait="torpedoWeapon" />
            {' '}
            that's
            {' '}
            <Trait trait="irradiating" />
            .
            {' '}
            Shots use
            {' '}
            <Parameter name="chargePerShot" />
            {' '}
            of
            {' '}
            <Parameter name="totalCharge" />
            {' '}
            total charge, dealing
            {' '}
            <Parameter name="damage" />
            {' '}
            damage.
        </>,
        image: <ExampleIcon />,
    },
    viralTorpedo: {
        name: 'Viral Torpedo',
        description: <>
            A long-range
            {' '}
            <Trait trait="torpedoWeapon" />
            {' '}
            that's
            {' '}
            <Trait trait="hacking" />
            .
            {' '}
            Shots use
            {' '}
            <Parameter name="chargePerShot" />
            {' '}
            of
            {' '}
            <Parameter name="totalCharge" />
            {' '}
            total charge, dealing
            {' '}
            <Parameter name="damage" />
            {' '}
            damage.
        </>,
        image: <ExampleIcon />,
    },
});
