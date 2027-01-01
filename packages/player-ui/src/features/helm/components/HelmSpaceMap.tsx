import { LocationTargetCardDefinition } from 'common-data/features/cards/types/CardDefinition';
import { calculateDriftPath } from 'common-data/features/cards/utils/calculateDriftPath';
import { calculateMotionPath } from 'common-data/features/cards/utils/calculateMotionPath';
import { cardDefinitions } from 'common-data/features/cards/utils/cardDefinitions';
import { calculatePatternPath, isEvasivePattern } from 'common-data/features/cards/utils/evasivePatterns';
import { calculateJukePath, calculateSnapRollPath, getSideAwayFrom } from 'common-data/features/cards/utils/momentumManeuvers';
import { FieldInfo } from 'common-data/features/space/types/FieldInfo';
import { GameObjectInfo, RelationshipViewer } from 'common-data/features/space/types/GameObjectInfo';
import { ReadonlyKeyframes } from 'common-data/features/space/types/Keyframes';
import { Position } from 'common-data/features/space/types/Position';
import { Vector2D } from 'common-data/features/space/types/Vector2D';
import { WeaponEffect } from 'common-data/features/space/types/WeaponEffect';
import { interpolatePosition } from 'common-data/features/space/utils/interpolate';
import { parseVector } from 'common-data/features/space/utils/vectors';
import { CardCooldown } from 'common-data/types/Cooldown';
import { Button } from 'common-ui/components/Button';
import { RadialProgress } from 'common-ui/components/RadialProgress';
import { SpaceMap } from 'common-ui/features/spacemap/components/SpaceMap';
import { Rectangle } from 'common-ui/features/spacemap/types/Rectangle';
import { ContactLabels, drawContactLabels } from 'common-ui/features/spacemap/utils/drawContactLabels';
import { drawFields } from 'common-ui/features/spacemap/utils/drawFields';
import { drawOffscreenTargetArrows, drawTargetReticles } from 'common-ui/features/spacemap/utils/drawTargetReticles';
import { drawWeaponEffects } from 'common-ui/features/spacemap/utils/drawWeaponEffects';
import { useAnimationFrame } from 'common-ui/hooks/useAnimationFrame';
import { useTimeProvider } from 'common-ui/hooks/useTimeProvider';
import { default as EvasionIcon } from 'common-ui/icons/evasion.svg?react';
import { classNames } from 'common-ui/utils/classNames';
import { RefObject, useCallback, useLayoutEffect, useRef, useState } from 'react';
import { useActiveCard, useIsHeld, useOverTargetId } from 'src/features/cardui/components/DragCardProvider';
import { useVisibilityAnimation } from 'src/hooks/useVisibilityAnimation';
import { createViewFreezer } from '../utils/createViewFreezer';
import { drawMotionPath } from '../utils/drawMotionPath';
import { drawShipTarget } from '../utils/drawShipTarget';
import { findNearestEligibleShip, getShipTargetRelationship } from '../utils/findNearestEligibleShip';
import { DropCells } from './DropCells';
import styles from './HelmSpaceMap.module.css';

type Props = {
    center: ReadonlyKeyframes<Position>;
    objects: Record<string, GameObjectInfo>;
    /** The lingering zones in space, drawn under the ships. */
    fields?: Record<string, FieldInfo>;
    viewer: RelationshipViewer;
    /** What this ship's crew calls each contact, by object id. Written beside each contact. */
    contactLabels?: ContactLabels;
    /** The id of the object tactical is aiming at, marked with tactical's reticle. */
    tacticalTargetId?: string;
    /** The id of the ship science is scanning, marked with science's reticle. */
    scienceTargetId?: string;
    activeManeuver?: CardCooldown | null;
    /** How many levels of Momentum the ship has, which Drift spends to slide further. */
    momentumLevel?: number;
    /** How much harder the ship is to hit just now, in percentage points, shown on the button that stops the maneuver being flown. */
    evasion?: number;
    cancelManeuver: () => void;
    weaponEffectsRef: RefObject<WeaponEffect[]>;
    /** Whether there's a hand of cards below this (see HandSpace), for the map to carry on behind. */
    behindHand?: boolean;
};

/** How far ahead of now to look, in milliseconds, to tell which way the ship is going and how fast. The same as the engine's. */
const driftSampleTime = 250;

// Base cell radius in pixels for both SpaceMap and SpaceCells
const BASE_CELL_RADIUS = 32;

/**
 * How much each press of a zoom button zooms by, and how many presses out it can go. It can't zoom in past where it starts:
 * the cells there are already big enough to drop cards on, and closer in there's less of the map to plan a maneuver on.
 */
const zoomFactor = 1.25;
const maxZoomOutSteps = 5;

export const HelmSpaceMap = (props: Props) => {
    const active = useActiveCard();
    const activeCard = active?.isAlternateDrag ? null : active;
    const isHeld = useIsHeld();
    const overTargetId = useOverTargetId();

    const [zoomOutSteps, setZoomOutSteps] = useState(0);
    const zoomLevel = zoomFactor ** -zoomOutSteps;

    // Animation state for activeManeuver button
    const maneuverAnimation = useVisibilityAnimation(!!props.activeManeuver);
    const evasion = Math.max(0, Math.round(props.evasion ?? 0));

    const draggingLocationCard = activeCard?.targetType === 'location';
    const draggingShipCard = activeCard?.targetType === 'ship';
    const draggingMapCard = draggingLocationCard || draggingShipCard;

    // The cells are hard to tap when zoomed out, so a card that's been picked up by tapping can still be zoomed in with.
    const canZoomIn = zoomOutSteps > 0 && (!draggingMapCard || isHeld);
    const zoomIn = () => {
        setZoomOutSteps(steps => Math.max(0, steps - 1));

        // With a card held, the button goes once it's zoomed all the way in, so focus moves on to the cells.
        if (isHeld && zoomOutSteps === 1) {
            map.current?.querySelector<HTMLElement>('[role="application"]')?.focus({ preventScroll: true });
        }
    };

    // Calculate cell radius based on zoom level
    const cellRadius = BASE_CELL_RADIUS * zoomLevel;

    const canvas = useRef<HTMLCanvasElement>(null);

    const container = useRef<HTMLDivElement>(null);
    const map = useRef<HTMLDivElement>(null);

    // How much of the map is behind the hand, in pixels.
    const [hiddenHeight, setHiddenHeight] = useState(0);
    const [mapWidth, setMapWidth] = useState(0);
    useLayoutEffect(() => {
        const updateSize = () => {
            setHiddenHeight(map.current!.offsetHeight - container.current!.offsetHeight);
            setMapWidth(map.current!.offsetWidth);
        };
        updateSize();

        const resizeObserver = new ResizeObserver(updateSize);
        resizeObserver.observe(container.current!);
        resizeObserver.observe(map.current!);
        return () => resizeObserver.disconnect();
    }, []);

    // What a card that's being aimed would do is worked out as this renders, so it has to keep up with the ship as it moves.
    // Otherwise, only the map itself changes from frame to frame, and that's drawn without this rendering.
    const isAiming = activeCard !== null;
    useAnimationFrame(isAiming);

    const timeProvider = useTimeProvider();

    const currentTime = timeProvider.getServerTime();

    const shipPosition = interpolatePosition(props.center, currentTime);

    const [freezeView] = useState(createViewFreezer);
    const getCenter = (time: number): Vector2D => {
        // Freeze the center position while dropping cards, to make that easier.
        // Lerp to catch back up again when that's done.
        // A card that's been picked up by tapping can be held for as long as it takes to decide, so the ship is kept in view meanwhile.
        const viewCenter = freezeView(draggingMapCard, interpolatePosition(props.center, time), isHeld && mapWidth > 0 ? 0.3 * mapWidth / cellRadius : undefined);
        // The middle of the whole map is further down than the middle of what isn't behind the hand.
        return { x: viewCenter.x, y: viewCenter.y + hiddenHeight / 2 / cellRadius };
    };
    // The cells that a card is dropped on have to line up with the map, so while aiming, both use the same center.
    const aimingCenter = isAiming ? getCenter(currentTime) : null;

    // Calculate the motion path preview when hovering over a valid target
    const motionPath = draggingLocationCard && overTargetId && activeCard
        ? (() => {
            const targetLocation = parseVector(overTargetId);
            if (!targetLocation) {
                return null;
            }

            const cardDef = cardDefinitions[activeCard.cardType];
            if (cardDef.targetType !== 'location') {
                return null;
            }

            // Drift slides on the way the ship is going, so its path depends on that and on the Momentum there is to spend, not just where it's dropped.
            if (activeCard.cardType === 'drift') {
                const soon = interpolatePosition(props.center, currentTime + driftSampleTime);
                const velocity = { x: (soon.x - shipPosition.x) / driftSampleTime * 1000, y: (soon.y - shipPosition.y) / driftSampleTime * 1000 };
                return calculateDriftPath(shipPosition, velocity, (props.momentumLevel ?? 0) * cardDefinitions.drift.parameters.distancePerMomentum, targetLocation);
            }
            // Broadside turns towards the closest hostile ship, Slingshot swings round it, and Sweep finishes facing it, so they need to know where that is.
            const shape = (cardDef as LocationTargetCardDefinition).path?.shape;
            const needsHostile = shape === 'broadside' || shape === 'slingshot' || shape === 'sweep';
            const hostile = needsHostile
                ? findNearestEligibleShip(props.objects, props.viewer, shipPosition, 'hostile', currentTime)
                : null;

            return calculateMotionPath(
                shipPosition,
                cardDef as LocationTargetCardDefinition,
                targetLocation,
                { hostilePosition: hostile?.position }
            );
        })()
        : null;

    // An evasive maneuver pattern being dragged shows the path it would fly, from where the ship is now. It's the same path the engine flies, so it's as it will go, wherever it's dropped.
    const patternPath = activeCard && isEvasivePattern(activeCard.cardType)
        ? calculatePatternPath(activeCard.cardType, shipPosition)
        : null;

    // Juke steps away from the nearest hostile ship.
    const momentumManeuverPath = activeCard?.cardType === 'juke'
        ? (() => {
            const hostile = findNearestEligibleShip(props.objects, props.viewer, shipPosition, 'hostile', currentTime);
            return calculateJukePath(shipPosition, getSideAwayFrom(shipPosition, hostile?.position), cardDefinitions.juke.parameters.distance);
        })()
        : activeCard?.cardType === 'snapRoll'
            // Snap Roll rolls across the way the ship is going, away from the nearest hostile ship.
            ? (() => {
                const hostile = findNearestEligibleShip(props.objects, props.viewer, shipPosition, 'hostile', currentTime);
                const soon = interpolatePosition(props.center, currentTime + driftSampleTime);
                const velocity = { x: (soon.x - shipPosition.x) / driftSampleTime * 1000, y: (soon.y - shipPosition.y) / driftSampleTime * 1000 };
                return calculateSnapRollPath(shipPosition, velocity, hostile?.position, cardDefinitions.snapRoll.parameters.distance);
            })()
            : null;

    // A ship card is played on whichever eligible ship is nearest the hexagon it's over. With none anywhere, it can't be dropped.
    const shipTargetRelationship = draggingShipCard && activeCard ? getShipTargetRelationship(activeCard.cardType) : null;
    const hasShipTarget = shipTargetRelationship !== null
        && findNearestEligibleShip(props.objects, props.viewer, shipPosition, shipTargetRelationship, currentTime) !== null;
    const pointerLocation = draggingShipCard && overTargetId ? parseVector(overTargetId) : null;
    const shipTarget = shipTargetRelationship !== null && pointerLocation
        ? findNearestEligibleShip(props.objects, props.viewer, pointerLocation, shipTargetRelationship, currentTime)
        : null;

    // Draw the fields under everything else on the map.
    const { fields, contactLabels, tacticalTargetId, scienceTargetId } = props;
    const drawExtraBackground = useCallback(
        (ctx: CanvasRenderingContext2D, _bounds: unknown, pixelSize: number) => {
            if (fields) {
                drawFields(ctx, Object.values(fields), timeProvider.getServerTime(), pixelSize);
            }
        },
        [fields, timeProvider]
    );

    // Draw the motion path or ship target as extra foreground content on the SpaceMap
    const drawExtraForeground = useCallback(
        (ctx: CanvasRenderingContext2D, bounds: Rectangle, pixelSize: number) => {
            if (motionPath) {
                drawMotionPath(ctx, motionPath, pixelSize);
            }
            if (patternPath) {
                drawMotionPath(ctx, patternPath, pixelSize);
            }
            if (momentumManeuverPath) {
                drawMotionPath(ctx, momentumManeuverPath, pixelSize);
            }
            if (shipTarget && pointerLocation) {
                drawShipTarget(ctx, shipPosition, shipTarget.position, pointerLocation, pixelSize);
            }
            const drawTime = timeProvider.getServerTime();
            if (contactLabels) {
                drawContactLabels(ctx, Object.values(props.objects), contactLabels, props.viewer, drawTime, pixelSize);
            }
            drawTargetReticles(ctx, props.objects, { tacticalTargetId, scienceTargetId }, drawTime, pixelSize);
            const visibleBounds = { x: bounds.x, y: bounds.y, width: bounds.width, height: bounds.height - hiddenHeight * pixelSize };
            drawOffscreenTargetArrows(ctx, visibleBounds, props.objects, { tacticalTargetId, scienceTargetId }, drawTime, pixelSize, contactLabels);
            drawWeaponEffects(ctx, props.weaponEffectsRef.current, props.objects, drawTime, pixelSize);
        },
        [motionPath, patternPath, momentumManeuverPath, shipTarget, pointerLocation, shipPosition, props.weaponEffectsRef, props.objects, props.viewer, timeProvider, contactLabels, tacticalTargetId, scienceTargetId, hiddenHeight]
    );

    return (
        <div ref={container} className={styles.spaceMapContainer}>
            <div ref={map} className={classNames(styles.map, props.behindHand ? styles.behindHand : null)}>
                {draggingMapCard && aimingCenter && (
                    <DropCells
                        className={styles.dropCellsOverlay}
                        targetType={draggingShipCard ? 'ship' : 'location'}
                        center={aimingCenter}
                        shipPosition={shipPosition}
                        cellRadius={cellRadius}
                        disabled={draggingShipCard && !hasShipTarget}
                    />
                )}

                <SpaceMap
                    className={styles.spaceMap}
                    center={aimingCenter ?? getCenter}
                    animate={!isAiming}
                    objects={props.objects}
                    viewer={props.viewer}
                    cellRadius={cellRadius}
                    gridColor="green"
                    ref={canvas}
                    drawExtraBackground={drawExtraBackground}
                    drawExtraForeground={drawExtraForeground}
                    shipStyle="silhouette"
                    ariaLabel="Map of the space around the ship"
                />
            </div>

            <Button
                className={classNames(styles.zoomIn, draggingMapCard && !canZoomIn ? styles.zoomHidden : null)}
                onClick={zoomIn}
                disabled={!canZoomIn}
                focusableWhenDisabled
                aria-label="Zoom in"
            >
                +
            </Button>

            <Button
                className={classNames(styles.zoomOut, draggingMapCard ? styles.zoomHidden : null)}
                onClick={() => setZoomOutSteps(steps => Math.min(maxZoomOutSteps, steps + 1))}
                disabled={draggingMapCard || zoomOutSteps >= maxZoomOutSteps}
                focusableWhenDisabled
                aria-label="Zoom out"
            >
                -
            </Button>

            {maneuverAnimation.visible && (
                <Button
                    className={`${styles.activeManeuver} ${maneuverAnimation.isEntering ? styles.activeManeuverEntering : ''} ${maneuverAnimation.isExiting ? styles.activeManeuverExiting : ''}`}
                    palette="danger"
                    onClick={props.cancelManeuver}
                    aria-label={`Stop maneuver, evasion ${evasion}%`}
                    title={`Stop maneuver. Evasion ${evasion}%`}
                >
                    <RadialProgress
                        progress={props.activeManeuver}
                        title="Maneuver progress"
                        className={styles.activeManeuverProgress}
                        backgroundColor="var(--color-mid)"
                        cutCorners="1em"
                    />
                    <span className={styles.activeManeuverEvasion}>
                        <EvasionIcon className={styles.activeManeuverEvasionIcon} aria-hidden="true" />
                        {evasion}
                        %
                    </span>
                </Button>
            )}
        </div>
    );
};
