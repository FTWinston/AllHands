import { extendedShieldsRange } from 'common-data/features/ships/utils/extendedShields';
import { describeDistance } from 'common-data/features/space/utils/cells';
import { EffectLevel } from 'common-ui/components/EffectLevelContext';
import { defineUiEffects } from 'common-ui/content/UiContent';
import { HelmIcon, ScienceIcon, TacticalIcon } from 'common-ui/icons/systems';
import {
    autoDestructDamage, autoDestructRange, braceHullDamageReduction, burnoutPowerPerLevel, bankPowerCharge, bankPowerLoss, emergencyPowerFlux, emergencyPowerGain, fluxLimit, railFeedPowerGain, redlineFluxInterval,
    redlinePowerGain, runQuietChargeInterval, runQuietPowerLoss,
} from 'content/systems/engineer/engineer.shared';
import { default as AutoDestructRequestedIcon } from './auto-destruct-requested.svg?react';
import { default as AutoDestructingIcon } from './auto-destructing.svg?react';
import { default as AuxPowerIcon } from './aux-power.svg?react';
import { default as BankingPowerIcon } from './banking-power.svg?react';
import { default as BracedIcon } from './braced.svg?react';
import { default as BufferedIcon } from './buffered.svg?react';
import { default as BurningOutIcon } from './burning-out.svg?react';
import { default as BusLinkedIcon } from './bus-linked.svg?react';
import { default as CannibalisedIcon } from './cannibalised.svg?react';
import { default as ChargeIcon } from './charge.svg?react';
import { default as DamagedCardIcon } from './damaged-card.svg?react';
import { default as DischargingIcon } from './discharging.svg?react';
import { default as DistributePowerGainIcon } from './distribute-power-gain.svg?react';
import { default as DistributePowerLossIcon } from './distribute-power-loss.svg?react';
import { default as DivertAllPowerGainIcon } from './divert-all-power-gain.svg?react';
import { default as DivertAllPowerLossIcon } from './divert-all-power-loss.svg?react';
import { default as DrawPowerGainIcon } from './draw-power-gain.svg?react';
import { default as DrawPowerLossIcon } from './draw-power-loss.svg?react';
import { default as EmergencyPowerIcon } from './emergency-power.svg?react';
import { effects as sharedEffects } from './engineerEffects.shared';
import { default as FeedbackIcon } from './feedback.svg?react';
import { default as FluxIcon } from './flux.svg?react';
import { default as ManualOverrideIcon } from './manual-override.svg?react';
import { default as PowerReceivedIcon } from './power-received.svg?react';
import { default as RailFeedIcon } from './rail-feed.svg?react';
import { default as RedliningIcon } from './redlining.svg?react';
import { default as RelocatingIcon } from './relocating.svg?react';
import { default as ResettingIcon } from './resetting.svg?react';
import { default as RunningQuietIcon } from './running-quiet.svg?react';
import { default as ShieldFocusIcon } from './shield-focus.svg?react';
import { default as ShieldReducedIcon } from './shield-reduced.svg?react';
import { default as ShieldsExtendedIcon } from './shields-extended.svg?react';
import { default as ShieldsVentedIcon } from './shields-vented.svg?react';

export const effects = defineUiEffects(sharedEffects, {
    auxPower: {
        name: 'Aux Power',
        description: <>This system is currently receiving auxiliary power, increasing its power by 1.</>,
        image: AuxPowerIcon,
    },
    shieldFocus: {
        name: 'Shields Focused',
        description: <>Shields are focused on this system, increasing its protection by 50%.</>,
        image: ShieldFocusIcon,
    },
    shieldsExtended: {
        name: 'Shields Extended',
        description: <>{`The shields are extended over friendly ships within ${describeDistance(extendedShieldsRange)}: hits on them drain these shields, not theirs.`}</>,
        image: ShieldsExtendedIcon,
    },
    powerReceived: {
        name: 'Power Received',
        description: <>Another ship is powering this one.</>,
        image: PowerReceivedIcon,
    },
    runningQuiet: {
        name: 'Running Quiet',
        description: <>{`This system is running ${runQuietPowerLoss} power lower, and gains 1 Charge every ${runQuietChargeInterval / 1000} seconds, until Run Quiet is played on it again.`}</>,
        image: RunningQuietIcon,
    },
    shieldReduced: {
        name: 'Shields Reduced',
        description: <>Shields are focused on another system, decreasing this system's protection by 10%.</>,
        image: ShieldReducedIcon,
    },
    resetting: {
        name: 'Resetting',
        description: <>This system is resetting, and is briefly unavailable.</>,
        image: ResettingIcon,
    },
    relocating: {
        name: 'Relocating',
        description: <>This system is marked for relocation. Play the Relocate Here card to move it to a new position.</>,
        image: RelocatingIcon,
    },
    distributePowerLoss: {
        name: 'Distributing Power',
        description: <>
            This system is distributing power to its neighbours, reducing its power by
            {' '}
            <EffectLevel />
            .
        </>,
        image: DistributePowerLossIcon,
    },
    distributePowerGain: {
        name: 'Receiving Power',
        description: <>This system is receiving distributed power, increasing its power by 1.</>,
        image: DistributePowerGainIcon,
    },
    drawPowerGain: {
        name: 'Drawing Power',
        description: <>
            This system is drawing power from its neighbours, increasing its power by
            {' '}
            <EffectLevel />
            .
        </>,
        image: DrawPowerGainIcon,
    },
    drawPowerLoss: {
        name: 'Power Drawn',
        description: <>This system is having power drawn from it, reducing its power by 1.</>,
        image: DrawPowerLossIcon,
    },
    divertAllPowerGain: {
        name: 'All Power Diverted',
        description: <>
            All power has been diverted to this system, increasing its power by
            {' '}
            <EffectLevel />
            .
        </>,
        image: DivertAllPowerGainIcon,
    },
    divertAllPowerLoss: {
        name: 'Power Diverted Away',
        description: <>Power has been diverted away from this system, reducing its power by 1.</>,
        image: DivertAllPowerLossIcon,
    },
    divertHelmGain: {
        name: 'Helm Power Diverted Here',
        description: <>
            Helm power has been diverted to this system, increasing its power by
            {' '}
            <EffectLevel />
            .
        </>,
        image: HelmIcon,
    },
    divertHelmLoss: {
        name: 'Helm Power Diverted',
        description: <>
            This system's power has been diverted, reducing its power by
            {' '}
            <EffectLevel />
            .
        </>,
        image: DrawPowerLossIcon,
    },
    divertScienceGain: {
        name: 'Science Power Diverted Here',
        description: <>
            Science power has been diverted to this system, increasing its power by
            {' '}
            <EffectLevel />
            .
        </>,
        image: ScienceIcon,
    },
    divertScienceLoss: {
        name: 'Science Power Diverted',
        description: <>
            This system's power has been diverted, reducing its power by
            {' '}
            <EffectLevel />
            .
        </>,
        image: DrawPowerLossIcon,
    },
    divertTacticalGain: {
        name: 'Tactical Power Diverted Here',
        description: <>
            Tactical power has been diverted to this system, increasing its power by
            {' '}
            <EffectLevel />
            .
        </>,
        image: TacticalIcon,
    },
    divertTacticalLoss: {
        name: 'Tactical Power Diverted',
        description: <>
            This system's power has been diverted, reducing its power by
            {' '}
            <EffectLevel />
            .
        </>,
        image: DrawPowerLossIcon,
    },
    charge: {
        name: 'Charge',
        description: <>
            This system holds
            {' '}
            <EffectLevel />
            {' '}
            Charge, until a card spends it.
        </>,
        image: ChargeIcon,
    },
    flux: {
        name: 'Flux',
        description: <>
            This system has
            {' '}
            <EffectLevel />
            {' '}
            Flux.
            {` At ${fluxLimit}, one of its cards is damaged and its Flux is removed.`}
        </>,
        image: FluxIcon,
    },
    bankingPower: {
        name: 'Banking Power',
        description: <>{`This system is running ${bankPowerLoss} power lower. When this ends, it gains ${bankPowerCharge} Charge.`}</>,
        image: BankingPowerIcon,
    },
    discharging: {
        name: 'Discharging',
        description: <>
            This system is spending its Charge, increasing its power by
            {' '}
            <EffectLevel />
            .
        </>,
        image: DischargingIcon,
    },
    redlining: {
        name: 'Redlining',
        description: <>{`This system is running ${redlinePowerGain} power higher, and gains 1 Flux every ${redlineFluxInterval / 1000} seconds, until Redline is played on it again.`}</>,
        image: RedliningIcon,
    },
    shieldsVented: {
        name: 'Shields Vented',
        description: <>Flux is being vented through the hull, which is unpowered: the shields are down.</>,
        image: ShieldsVentedIcon,
    },
    braced: {
        name: 'Braced',
        description: <>
            The ship is braced for impact: hits on the hull do
            {' '}
            {braceHullDamageReduction}
            % less damage.
        </>,
        image: BracedIcon,
    },
    railFeed: {
        name: 'Rail Feed',
        description: <>{`This system's column is being fed, increasing its power by ${railFeedPowerGain}.`}</>,
        image: RailFeedIcon,
    },
    burningOut: {
        name: 'Burning Out',
        description: <>
            {`This system is running ${burnoutPowerPerLevel} power higher for each of the `}
            <EffectLevel />
            {' Flux that was spent on it. When this ends, it resets.'}
        </>,
        image: BurningOutIcon,
    },
    busLinked: {
        name: 'Bus Linked',
        description: <>
            This system is linked to its neighbour's power bus, increasing its power by
            {' '}
            <EffectLevel />
            .
        </>,
        image: BusLinkedIcon,
    },
    buffered: {
        name: 'Buffered',
        description: <>The next hit that would damage one of this system's cards spends 1 of its Charge instead.</>,
        image: BufferedIcon,
    },
    autoDestructRequested: {
        name: 'Auto-destruct Requested',
        description: <>
            An auto-destruct is waiting for
            {' '}
            <EffectLevel />
            {' '}
            more of the crew to confirm it. If they don't in time, it lapses.
        </>,
        image: AutoDestructRequestedIcon,
    },
    autoDestructing: {
        name: 'Auto-destruct',
        description: <>{`When this runs out, the ship explodes, doing ${autoDestructDamage} damage to every ship within ${describeDistance(autoDestructRange)}. Play Abort Auto-destruct to stop it.`}</>,
        image: AutoDestructingIcon,
    },
    cannibalised: {
        name: 'Cannibalised',
        description: <>
            This system's cards were damaged for parts. Graft can fully repair up to
            {' '}
            <EffectLevel />
            {' '}
            damaged cards on another system.
        </>,
        image: CannibalisedIcon,
    },
    manualOverride: {
        name: 'Manual Override',
        description: <>The reactor gives the engineer Expedite cards instead of Aux Power, until Manual Override is played again.</>,
        image: ManualOverrideIcon,
    },
    emergencyPower: {
        name: 'Emergency Power',
        description: <>{`This system is running ${emergencyPowerGain} power higher. When this ends, it gains ${emergencyPowerFlux} Flux.`}</>,
        image: EmergencyPowerIcon,
    },
    feedback: {
        name: 'Feedback',
        description: <>
            This system will take
            {' '}
            <EffectLevel />
            {' '}
            damage every time it draws a card.
        </>,
        image: FeedbackIcon,
    },
    damagedCard: {
        name: 'Damaged Card',
        description: <>The next card due to be drawn is damaged.</>,
        image: DamagedCardIcon,
    },
});
