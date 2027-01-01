import { Snapshot } from '@colyseus/react';
import { WeaponTargetCardDefinition } from 'common-data/features/cards/types/CardDefinition';
import { CardParameters, CardParametersBase } from 'common-data/features/cards/types/CardParameters';
import { cardDefinitions } from 'common-data/features/cards/utils/cardDefinitions';
import { getSparePowerDamage } from 'common-data/features/ships/utils/powerLevel';
import { FiringSolution } from 'common-data/features/space/types/FiringSolution';
import { FiringState } from 'common-data/features/space/types/FiringState';
import { WeaponSlotInfo } from 'common-data/features/space/types/GameObjectInfo';
import { getFiringState } from 'common-data/features/space/utils/getFiringState';
import { getChargePerShot, getShotsLeft } from 'common-data/features/space/utils/weaponShots';
import colorPalletes from 'common-ui/ColorPalette.module.css';
import { Button } from 'common-ui/components/Button';
import { DiscreteProgress } from 'common-ui/components/DiscreteProgress';
import crewStyles from 'common-ui/CrewColors.module.css';
import { CardBase } from 'common-ui/features/cards/components/CardBase';
import { CardDisplay } from 'common-ui/features/cards/components/CardDisplay';
import { UICardDefinition } from 'common-ui/features/cards/types/UICardDefinition';
import { getCardDefinition } from 'common-ui/features/cards/utils/getUiCardDefinition';
import { useTimeProvider } from 'common-ui/hooks/useTimeProvider';
import { default as EjectIcon } from 'common-ui/icons/eject.svg?react';
import { ColorPalette } from 'common-ui/types/ColorPalette';
import { resolveParameters } from 'common-ui/types/resolveParameters';
import { classNames } from 'common-ui/utils/classNames';
import { useEffect, useRef, useState } from 'react';
import { CardDropTarget } from 'src/features/cardui/components/CardDropTarget';
import { ActiveCardInfo, useActiveCard } from 'src/features/cardui/components/DragCardProvider';
import { DraggableCard } from 'src/features/cardui/components/DraggableCard';
import { hasCardTrait } from 'src/features/cardui/utils/cardTraits';
import { useSecondsUntil } from '../hooks/useSecondsUntil';
import { getFiringProblem } from '../utils/getFiringProblem';
import { mergeModifiers } from '../utils/mergeModifiers';
import { canChargeWeapon, canPlayOnWeapon, canSpendOnCharge, getChargeValue, getHoldSeconds, isWeaponActive, isWeaponLoaded } from '../utils/weaponCards';
import styles from './WeaponSlot.module.css';

type Props = Snapshot<WeaponSlotInfo> & {
    /** Counting from 1, shown on the slot while it's empty. */
    slotNumber: number;
    firingSolution: FiringSolution | null;
    /** Whether weapons can't fire just now (see the Hold Fire card). */
    holdingFire?: boolean;
    /** The game time until which the ship is hidden from hostile ships, unless it fires (see the Jam card). Zero while it isn't. */
    hiddenUntil?: number;
    /** Tactical's power level: each level above the weapon's cost adds to its damage. */
    power: number;
    /** Discard the slotted weapon, losing its charge. */
    onEject?: () => void;
};

/** Whether the card being dragged can be dropped on the charge meter. The card in the slot can't: dragging that is firing it. */
const canChargeWith = (card: ActiveCardInfo) => !card.isNotInHand && canSpendOnCharge({ type: card.cardType, extraTraits: card.extraTraits });

/**
 * The slotted card, which takes a modifier while `canModify`.
 * While a card is dragged that it can't take, it doesn't react to the pointer, so that it doesn't light up as if it would.
 */
function getCardWrapper(props: Props, cardDefinition: UICardDefinition | null, fullyCharged: boolean, canModify: boolean, busy: boolean, firingProblem: string | null, ignorePointer: boolean) {
    const { card, modifiers } = props;

    if (!card || !cardDefinition) {
        return (
            <CardDropTarget
                className={styles.emptyCradle}
                targetType="weapon-slot"
                id={props.id}
                label={`Weapon slot ${props.slotNumber}`}
            >
                <CardBase className={classNames(styles.card, styles.cardSpace)}>
                    <div className={styles.noCardLabel}>{`Weapon slot ${props.slotNumber}`}</div>
                </CardBase>
            </CardDropTarget>
        );
    }

    const parameters = Object.fromEntries(
        Object.entries(cardDefinition.parameters).filter((entry): entry is [string, number] => entry[1] !== null)
    ) as CardParametersBase;

    const mergedModifiers: Record<string, number> = mergeModifiers(card.modifiers, modifiers);
    const powerDamage = getSparePowerDamage(props.power, resolveParameters(cardDefinition.parameters, mergedModifiers));
    if (powerDamage > 0) {
        mergedModifiers['damage'] = (mergedModifiers['damage'] ?? 0) + powerDamage;
    }

    return (
        <CardDropTarget
            className={styles.cradle}
            targetType="weapon"
            id={props.id}
            label={`${cardDefinition.name}, weapon slot ${props.slotNumber}`}
            disabled={!canModify}
        >
            {/* What's left in the slot while the card is dragged out of it. Hidden, so that the card isn't read out twice. */}
            <div className={classNames(styles.cardWrapper, ignorePointer ? styles.ignorePointer : null)} aria-hidden="true">
                <CardDisplay
                    {...cardDefinition}
                    parameters={parameters}
                    className={styles.card}
                    modifiers={mergedModifiers}
                    extraTraits={card.extraTraits}
                    slotted={true}
                    powerDamage={powerDamage}
                />
            </div>
            <div className={classNames(styles.cardWrapper, ignorePointer ? styles.ignorePointer : null)}>
                <DraggableCard
                    index={0}
                    className={classNames(styles.card, styles.actualCard, fullyCharged ? styles.chargedCard : null)}
                    {...card}
                    modifiers={mergedModifiers}
                    extraTraits={card.extraTraits}
                    availablePower={0}
                    targetType="enemy"
                    slotted={true}
                    firingProblem={firingProblem}
                    busy={busy}
                    powerDamage={powerDamage}
                />
            </div>
        </CardDropTarget>
    );
}

export const WeaponSlot = (props: Props) => {
    const { id, card, modifiers, charge, expendedCharge = 0, decay, firingSolution, modified, hasBeenFullyCharged, aim, holdingFire = false, hiddenUntil = 0, onEject } = props;
    const timeProvider = useTimeProvider();
    const chargeTargetRef = useRef<HTMLDivElement>(null);

    // A weapon with a drain that has been fired stays active on its target, draining its charge, and can't be fired again.
    const isActive = isWeaponActive(props);

    const activeCard = useActiveCard();
    const activeCardDefinition = activeCard?.targetType === 'weapon'
        ? cardDefinitions[activeCard.cardType] as WeaponTargetCardDefinition
        : null;

    const slotCardDefinition = card ? getCardDefinition(card.type) : null;

    // While a weapon-target card is being dragged, the weapon only takes it if it can be played here. Otherwise, it takes a modifier until it's modified or charged, unless it's energised.
    const canModify = activeCardDefinition !== null
        ? canPlayOnWeapon(activeCardDefinition, props)
        : canPlayOnWeapon({ targetType: 'weapon' }, props);

    const slotParameters = slotCardDefinition && card ? resolveParameters(slotCardDefinition.parameters, card.modifiers, modifiers) : {} as CardParameters;

    const isLoaded = isWeaponLoaded({ card, hasBeenFullyCharged });
    const firingState = card && slotCardDefinition
        ? getFiringState(firingSolution, isLoaded, charge, slotParameters)
        : FiringState.NoWeapon;

    // A cumbersome weapon that has been fired holds its aim before it shoots. The countdown has to be redrawn as time passes.
    const isAiming = !!aim;
    const [, setTick] = useState(0);
    useEffect(() => {
        if (!isAiming) {
            return;
        }

        const interval = setInterval(() => setTick(tick => tick + 1), 100);
        return () => clearInterval(interval);
    }, [isAiming]);

    // Firing would give the ship away while science has it hidden, so a weapon that could fire says so, rather than that it's ready.
    const hiddenSeconds = useSecondsUntil(hiddenUntil);
    const wouldReveal = hiddenSeconds > 0 && firingState === FiringState.CanFire && !isActive && !isAiming && !holdingFire;

    const isFullyCharged = firingState !== FiringState.NoWeapon
        && firingState !== FiringState.NotCharged;

    const totalCharge = slotParameters['totalCharge'] ?? 0;

    // Mirrors the server: free charging until first full, then only energised weapons, as often as there's room.
    const canBeCharged = canChargeWeapon({ card, charge, hasBeenFullyCharged }, totalCharge);

    // A weapon that hasn't been touched yet can still be modified. Once it's been modified or given charge, it's charging: it can take no other card,
    // so anything dropped anywhere on the slot goes on its meter.
    const isUnmodified = canBeCharged && charge === 0 && !modified && !hasBeenFullyCharged;
    // One with a hair trigger goes on charging while it's able to fire, until it does. An energised one can always be topped up, even while it's active,
    // so it stays this way while it's full, when it just won't take any.
    const isCharging = !isUnmodified && (canBeCharged || (hasBeenFullyCharged && !!card && hasCardTrait(card, 'energised')));
    const canTakeModifier = canModify && !isCharging;
    const canTakeCharge = canBeCharged ? canChargeWith : () => false;

    // How much charge the card that's been picked up would add, shown on the meter.
    const chargeGain = canBeCharged && activeCard && !activeCard.isAlternateDrag && !activeCard.isUnaffordable && canChargeWith(activeCard)
        ? Math.min(getChargeValue({ type: activeCard.cardType, modifiers: activeCard.modifiers }), totalCharge - charge)
        : 0;

    // One that stays active once fired holds its target for a while, rather than having any shots.
    const holdSeconds = getHoldSeconds(charge, slotParameters);

    // Only an undamaged weapon-target card can go on the slotted card. Dragging the slotted card itself (to fire it) is left alone.
    const cardTakesActiveCard = activeCard?.targetType === 'weapon' && !activeCard.isDamaged && canTakeModifier;
    const isDraggingSlottedCard = !!card && !activeCard?.isAlternateDrag && activeCard?.id === card.id && activeCard.cardType === card.type;
    const ignoreCardPointer = !!activeCard && !cardTakesActiveCard && !isDraggingSlottedCard;

    let statusTitle: string;
    let statusHint: string;
    let mainPallete: ColorPalette | undefined;
    let statusClassName: string | undefined;

    switch (firingState) {
        case FiringState.NoWeapon:
            statusTitle = 'Empty';
            statusHint = 'Slot a weapon card';
            mainPallete = 'primary';
            statusClassName = styles.statusEmpty;
            break;
        case FiringState.NotCharged:
            mainPallete = 'primary';
            if (isUnmodified) {
                statusTitle = 'Unmodified';
                statusHint = 'Modify or charge';
                statusClassName = styles.statusUnmodified;
            } else {
                statusTitle = canBeCharged ? 'Charging' : 'Used up';
                statusHint = canBeCharged ? 'Needs charging' : 'Can\'t be charged';
                statusClassName = styles.statusCharging;
            }
            break;
        case FiringState.NoTarget:
            statusTitle = 'No target';
            statusHint = 'Nothing to fire at';
            mainPallete = 'primary';
            break;
        case FiringState.RangeTooFar:
            statusTitle = 'Out of range';
            statusHint = 'Too far to fire';
            mainPallete = 'danger';
            break;
        case FiringState.RangeTooClose:
            statusTitle = 'Out of range';
            statusHint = 'Too close to fire';
            mainPallete = 'danger';
            break;
        case FiringState.RelativeBearingTooWide:
            statusTitle = 'Not facing';
            statusHint = 'Turn to target';
            mainPallete = 'danger';
            break;
        case FiringState.TargetAspectObscured:
            statusTitle = 'Obscured';
            statusHint = 'Facing away';
            mainPallete = 'danger';
            break;
        case FiringState.WeakPointForming:
            statusTitle = 'Not open yet';
            statusHint = 'Still forming';
            mainPallete = 'danger';
            break;
        case FiringState.CanFire: {
            const shotsLeft = getShotsLeft(charge, slotParameters);
            statusTitle = holdSeconds === null ? `Ready: ${shotsLeft} ${shotsLeft === 1 ? 'shot' : 'shots'}` : 'Ready';
            statusHint = hasBeenFullyCharged ? 'Fire it at a target' : 'Or keep charging';
            mainPallete = 'good';
            break;
        }
    }

    // In science's colour, as it's science that has hidden the ship. It can still be fired: an ambush has to start somewhere.
    if (wouldReveal) {
        statusTitle = `Hidden: ${hiddenSeconds}s`;
        statusHint = 'Or until you fire';
        mainPallete = 'primary';
        statusClassName = styles.statusHidden;
    }

    // Weapons that are being held can't fire, whatever else is true of them.
    if (holdingFire && card) {
        statusTitle = 'Holding fire';
        statusHint = 'Weapons held';
        mainPallete = 'primary';
    }

    // One that's aiming has been fired already, at a target that may not be the one on screen.
    if (aim) {
        statusTitle = 'Aiming';
        statusHint = `Hold aim: ${(Math.max(0, aim.endTime - timeProvider.getServerTime()) / 1000).toFixed(1)}s`;
        mainPallete = 'good';
        statusClassName = styles.statusActive;
    }

    // An active weapon is busy with its target, whatever it could otherwise do.
    if (isActive) {
        statusTitle = 'Active';
        statusHint = `Holding for ${holdSeconds}s`;
        mainPallete = 'good';
        statusClassName = styles.statusActive;
    }

    const chargeLabel = `Charge ${slotCardDefinition?.name}, weapon slot ${props.slotNumber}${chargeGain > 0 ? `, by ${chargeGain}` : ''}`;

    const slotClassName = classNames(
        styles.slot,
        colorPalletes[mainPallete],
        card ? null : styles.empty,
        wouldReveal ? crewStyles.science : null,
        mainPallete === 'primary' && !wouldReveal ? null : styles.alert,
        firingState === FiringState.CanFire && !isActive && !isAiming && !holdingFire && !wouldReveal ? styles.ready : null,
        isActive || isAiming ? styles.active : null
    );

    const meter = card
        ? (
            <DiscreteProgress
                className={styles.progress}
                title="Charge progress"
                value={charge ?? 0}
                maxValue={totalCharge + expendedCharge}
                unusableLast={expendedCharge}
                solidLast={isLoaded && holdSeconds === null && getShotsLeft(charge, slotParameters) > 0 ? getChargePerShot(slotParameters) : undefined}
                previewNext={chargeGain}
                vertical={true}
                outlineInactiveBlocks={true}
                decay={decay}
            />
        )
        : <div className={styles.emptyMeter} />;

    const content = (
        <>
            <div className={styles.body}>
                {getCardWrapper(props, slotCardDefinition, isFullyCharged, canTakeModifier, isActive || isAiming, getFiringProblem(firingState, holdingFire, isAiming, isActive), ignoreCardPointer)}

                {isCharging
                    ? <div className={styles.chargeTarget} ref={chargeTargetRef}>{meter}</div>
                    : (
                        <CardDropTarget
                            className={styles.chargeTarget}
                            targetType="any"
                            id={`charge:${id}`}
                            label={chargeLabel}
                            canAcceptCard={canChargeWith}
                            disabled={!canBeCharged}
                        >
                            {meter}
                        </CardDropTarget>
                    )}
            </div>

            <div className={classNames(styles.status, statusClassName)}>
                <span className={styles.statusText}>
                    <span className={styles.statusTitle}>{statusTitle}</span>
                    <span className={styles.statusHint}>{statusHint}</span>
                </span>

                {slotCardDefinition && (
                    <Button
                        className={styles.ejectButton}
                        palette="danger"
                        icon={<EjectIcon />}
                        onClick={onEject}
                        ariaLabel={`Eject ${slotCardDefinition.name} from weapon slot ${props.slotNumber}`}
                    />
                )}
            </div>
        </>
    );

    // While it's charging, the whole slot takes cards as charge, though only the meter is outlined, and the drag arrow points at it, as that's where they go.
    if (isCharging) {
        return (
            <CardDropTarget
                render="li"
                className={classNames(slotClassName, styles.chargeArea)}
                targetType="any"
                id={`charge:${id}`}
                label={chargeLabel}
                canAcceptCard={canTakeCharge}
                arrowTargetRef={chargeTargetRef}
                couldDropClassName={styles.couldCharge}
                droppingClassName={styles.willCharge}
            >
                {content}
            </CardDropTarget>
        );
    }

    return <li className={slotClassName}>{content}</li>;
};
