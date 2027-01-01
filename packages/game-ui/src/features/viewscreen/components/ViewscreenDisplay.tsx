import { FieldInfo } from 'common-data/features/space/types/FieldInfo';
import { GameObjectInfo, RelationshipViewer, ShipInfo } from 'common-data/features/space/types/GameObjectInfo';
import { ReadonlyKeyframes } from 'common-data/features/space/types/Keyframes';
import { Vector2D } from 'common-data/features/space/types/Vector2D';
import { WeaponEffect } from 'common-data/features/space/types/WeaponEffect';
import { interpolatePosition, interpolateVector } from 'common-data/features/space/utils/interpolate';
import { Screen } from 'common-ui/components/Screen';
import { SpaceMap } from 'common-ui/features/spacemap/components/SpaceMap';
import { Rectangle } from 'common-ui/features/spacemap/types/Rectangle';
import { ContactLabels, drawContactLabels } from 'common-ui/features/spacemap/utils/drawContactLabels';
import { drawFields } from 'common-ui/features/spacemap/utils/drawFields';
import { drawOffscreenTargetArrows, drawTargetReticles } from 'common-ui/features/spacemap/utils/drawTargetReticles';
import { drawWeaponArcs, ENEMY_WEAPON_ARC_COLORS, OWN_WEAPON_ARC_COLORS } from 'common-ui/features/spacemap/utils/drawWeaponArcs';
import { useTimeProvider } from 'common-ui/hooks/useTimeProvider';
import { FC, RefObject, PropsWithChildren, useCallback, useRef, useState } from 'react';
import { getCombatShake } from '../effects/combatShake';
import { drawCombatEffects } from '../effects/drawCombatEffects';
import { drawSpaceBackground } from '../effects/drawSpaceBackground';
import { getWarpedAwayIds } from '../effects/drawWarpAway';
import { EngineTrails } from '../effects/engineTrails';
import { ObjectTracker, trackObjects } from '../effects/objectTracker';
import { TractorBeams } from '../effects/tractorBeams';
import { ActionCamera, normalCellRadius, type CameraView } from '../utils/ActionCamera';
import { useCombatLabels, useShakeAndFlashes } from '../utils/combatEffectSettings';
import { getLabelScale } from '../utils/getLabelScale';
import { maxCanvasPixels } from '../utils/maxCanvasPixels';
import { useAutoZoom } from '../utils/viewSettings';
import styles from './ViewscreenDisplay.module.css';
import { ViewscreenMenuButton } from './ViewscreenMenuButton';
import type { Snapshot } from '@colyseus/react';

type Props = PropsWithChildren<{
    /** Where our own ship is, which the view is centered on, unless it has to shift to show what's going on. If null (e.g. the ship was destroyed), the view stays where that last was. */
    center: ReadonlyKeyframes<Vector2D> | null;
    objects: Record<string, GameObjectInfo>;
    /** The lingering zones in space, drawn under the ships. */
    fields?: Record<string, FieldInfo>;
    viewer: RelationshipViewer;
    /** What this ship's crew calls each contact, by object id. Written beside each contact, whether or not combat labels are on. */
    contactLabels?: ContactLabels;
    /** The id of the object tactical is aiming at, marked with tactical's reticle. */
    tacticalTargetId?: string;
    /** The id of the ship science is scanning, marked with science's reticle. */
    scienceTargetId?: string;
    weaponEffectsRef: RefObject<WeaponEffect[]>;
    showMenu: () => void;
    /** Stop drawing every frame, as something else is hiding this. */
    covered?: boolean;
}>;

/** How long the view goes on making room for something that's gone, in game milliseconds, so that how it went can be seen. */
const lingerTime = 2500;

/** Quiet, so the instruments stay in the background of a fight, which has plenty of its own light. */
const gridColor = 'rgba(127, 176, 200, 0.25)';

export const ViewscreenDisplay: FC<Props> = (props) => {
    const timeProvider = useTimeProvider();

    const { center, objects: allObjects, weaponEffectsRef, viewer, fields, contactLabels, tacticalTargetId, scienceTargetId } = props;

    const showLabels = useCombatLabels();
    const shakeAndFlashes = useShakeAndFlashes();
    const autoZoom = useAutoZoom();

    const lastCenter = useRef<Vector2D>({ x: 0, y: 0 });
    const tracker = useRef<ObjectTracker>(new Map()).current;
    const [engineTrails] = useState(() => new EngineTrails());
    const [tractorBeams] = useState(() => new TractorBeams());
    const [camera] = useState(() => new ActionCamera());

    /** What the frame being drawn is showing. This is worked out as each frame is drawn, so that frames don't need to re-render this component. */
    const frame = useRef<CameraView & { objects: Record<string, GameObjectInfo> }>({ center: lastCenter.current, cellRadius: normalCellRadius, objects: allObjects });

    const getObjects = useCallback(
        (time: number) => {
            // A ship that has jumped to warp is drawn by that effect from then on, even if it's still there, as our own ship is until the scene changes.
            const warpedAwayIds = getWarpedAwayIds(weaponEffectsRef.current, time);
            const objects = warpedAwayIds.size === 0
                ? allObjects
                : Object.fromEntries(Object.entries(allObjects).filter(([id]) => !warpedAwayIds.has(id)));

            trackObjects(tracker, objects, viewer, time);
            engineTrails.update(tracker, time);
            tractorBeams.update(objects, time);
            frame.current.objects = objects;

            return objects;
        },
        [allObjects, weaponEffectsRef, tracker, engineTrails, tractorBeams, viewer]
    );

    // This is called after `getObjects`, so the tracker is up to date, and before `getCenter`.
    const getCellRadius = useCallback(
        (time: number, bounds: DOMRect) => {
            if (center) {
                lastCenter.current = interpolateVector(center, time);
            }

            let view: CameraView = { center: lastCenter.current, cellRadius: normalCellRadius };

            if (autoZoom) {
                const contacts = [...tracker.values()].filter(object => time - object.lastSeenTime <= lingerTime);
                view = camera.update(lastCenter.current, contacts, bounds, performance.now());
            } else {
                camera.reset();
            }

            Object.assign(frame.current, view);
            return view.cellRadius;
        },
        [center, autoZoom, tracker, camera]
    );

    const getCenter = useCallback(
        (time: number) => {
            const { center: viewCenter, cellRadius } = frame.current;

            // Shake what's drawn, rather than the canvas itself, so that its edges never show.
            const shake = shakeAndFlashes
                ? getCombatShake(weaponEffectsRef.current, viewer.shipId, lastCenter.current, time)
                : { x: 0, y: 0 };

            return { x: viewCenter.x + shake.x / cellRadius, y: viewCenter.y + shake.y / cellRadius };
        },
        [shakeAndFlashes, weaponEffectsRef, viewer.shipId]
    );

    const drawExtraBackground = useCallback(
        (ctx: CanvasRenderingContext2D, _bounds: unknown, pixelSize: number, pixelRatio: number) => {
            const drawTime = timeProvider.getServerTime();
            const { center: viewCenter, objects } = frame.current;

            // The stars are too far away for zooming to change them. If it did, they'd race across the screen.
            drawSpaceBackground(ctx, viewCenter, normalCellRadius, drawTime, pixelRatio);

            if (fields) {
                drawFields(ctx, Object.values(fields), drawTime, pixelSize);
            }

            const localShip = viewer.shipId ? (objects[viewer.shipId] as unknown as Snapshot<ShipInfo> | undefined) : undefined;
            const ownWeaponSlots = localShip?.tacticalState?.slots;

            if (localShip && ownWeaponSlots) {
                drawWeaponArcs(ctx, interpolatePosition(localShip.motion, drawTime), ownWeaponSlots, OWN_WEAPON_ARC_COLORS, pixelSize);
            }

            const scannedTactical = localShip?.scienceState?.scannedTactical;
            const scannedTarget = scannedTactical ? objects[scannedTactical.targetId] : undefined;
            const scannedWeaponSlots = scannedTactical?.weaponSlots;

            if (scannedTarget && scannedWeaponSlots) {
                drawWeaponArcs(ctx, interpolatePosition(scannedTarget.motion, drawTime), scannedWeaponSlots, ENEMY_WEAPON_ARC_COLORS, pixelSize);
            }

            engineTrails.draw(ctx, tracker, drawTime);
        },
        [timeProvider, viewer.shipId, fields, engineTrails, tracker]
    );

    const drawExtraForeground = useCallback(
        (ctx: CanvasRenderingContext2D, bounds: Rectangle, pixelSize: number, pixelRatio: number) => {
            const drawTime = timeProvider.getServerTime();
            const { objects } = frame.current;

            const labelScale = getLabelScale({ width: bounds.width / pixelSize, height: bounds.height / pixelSize });
            const labelPixelSize = pixelSize * labelScale;

            if (contactLabels) {
                drawContactLabels(ctx, Object.values(objects), contactLabels, viewer, drawTime, labelPixelSize);
            }
            drawTargetReticles(ctx, objects, { tacticalTargetId, scienceTargetId }, drawTime, pixelSize);
            drawOffscreenTargetArrows(ctx, bounds, objects, { tacticalTargetId, scienceTargetId }, drawTime, labelPixelSize, contactLabels);

            drawCombatEffects(ctx, weaponEffectsRef.current, tracker, drawTime, {
                tractorBeams,
                showLabels,
                allowFlashes: shakeAndFlashes,
                pixelRatio,
                labelScale,
            });
        },
        [weaponEffectsRef, tracker, tractorBeams, timeProvider, showLabels, shakeAndFlashes, contactLabels, viewer, tacticalTargetId, scienceTargetId]
    );

    return (
        <Screen>
            <ViewscreenMenuButton showMenu={props.showMenu} />

            <SpaceMap
                className={styles.spaceMap}
                center={getCenter}
                objects={getObjects}
                animate={!props.covered}
                maxPixels={maxCanvasPixels}
                viewer={props.viewer}
                cellRadius={getCellRadius}
                gridColor={gridColor}
                labelScale={getLabelScale}
                drawExtraForeground={drawExtraForeground}
                drawExtraBackground={drawExtraBackground}
            />

            {props.children}
        </Screen>
    );
};
