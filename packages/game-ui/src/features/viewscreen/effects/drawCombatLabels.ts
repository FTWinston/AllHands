import { RelationshipType } from 'common-data/features/space/types/RelationshipType';
import { ImpactEffect, WeaponEffect } from 'common-data/features/space/types/WeaponEffect';
import { contactLabelOffsetX } from 'common-ui/features/spacemap/utils/drawContactLabels';
import { getColors } from 'common-ui/features/spacemap/utils/relationshipColors';
import { getWeaponVisual } from 'common-ui/features/spacemap/utils/weaponVisuals';
import { ObjectTracker } from './objectTracker';
import { getImpactDelay } from './shotPaths';

const tagDuration = 1100;
const destroyedDuration = 3600;
/** How long the tag saying that a ship has jumped to warp shows for, in milliseconds. */
export const warpedAwayTagDuration = 3600;

const missColor = '#9fb4bf';
const shieldColor = '#7fe3ff';
const damageColor = '#ff5a4a';

/** Where tags go relative to the ship they're about, in world units, and how far apart they stack, in CSS pixels (before `labelScale`). */
const tagOffset = { x: 1.6, y: -1.5 };
const tagSpacing = 22;

/** A ship's name starts in line with its contact label above it (see `drawContactLabels`), so clear of tactical's reticle too. */
const nameOffset = { x: contactLabelOffsetX.world, y: 1.15 };

const backgroundColor = '#02070c';

/** What to say that a hit did: whether the shields took it all, and if not, whether the hull was hurt or only the system hit. */
export function getImpactLabel({ damage, sparedHull }: Pick<ImpactEffect, 'damage' | 'sparedHull'>): string {
    if (damage <= 0) {
        return 'SHIELDS HOLD';
    }

    return sparedHull ? 'SYSTEM DAMAGE' : 'HULL DAMAGE';
}

/**
 * Draw short text labels saying what's going on: which ship is which, what each shot did, and what torpedoes have left to fly.
 * The context should be in world units. `pixelRatio` is how many of the canvas's own pixels there are to each CSS pixel, and `labelScale` how much bigger than usual to write.
 */
export function drawCombatLabels(ctx: CanvasRenderingContext2D, effects: readonly WeaponEffect[], tracker: ObjectTracker, time: number, pixelRatio: number, labelScale: number) {
    const transform = ctx.getTransform();

    /** `x` and `y` are in world units. `size` and `offsetX` are in CSS pixels, before they're scaled up. */
    const draw = (x: number, y: number, text: string, color: string, alpha: number, size: number, stackIndex = 0, offsetX = 0) => {
        if (alpha <= 0) {
            return;
        }

        const point = transform.transformPoint({ x, y });
        const screenX = point.x / pixelRatio + offsetX * labelScale;
        const screenY = point.y / pixelRatio - stackIndex * tagSpacing * labelScale;
        const fontSize = size * labelScale;
        const padding = 3 * labelScale;

        ctx.globalAlpha = Math.min(1, alpha);
        ctx.font = `${fontSize}px "Share Tech Mono", monospace`;
        ctx.fillStyle = backgroundColor;
        ctx.fillRect(screenX - padding, screenY - fontSize * 0.7, ctx.measureText(text).width + padding * 2, fontSize * 1.4);
        ctx.fillStyle = color;
        ctx.fillText(text, screenX, screenY);
    };

    ctx.save();
    ctx.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';

    for (const tracked of tracker.values()) {
        if (tracked.isPresent && tracked.isShip) {
            // Below the contact's label (see `drawContactLabels`), which sits just above this.
            draw(tracked.x + nameOffset.x, tracked.y + nameOffset.y, tracked.name.toUpperCase(), getColors(tracked.relationship)[1], 0.75, 13, -0.8, contactLabelOffsetX.pixels);
        }
    }

    // Tags about the same ship stack up, rather than overlapping.
    const tagCounts = new Map<string, number>();

    const drawTag = (targetId: string, text: string, color: string, dt: number, duration: number) => {
        const target = tracker.get(targetId);

        if (target && dt >= 0 && dt <= duration) {
            const stackIndex = tagCounts.get(targetId) ?? 0;
            tagCounts.set(targetId, stackIndex + 1);

            // Hold at full strength for most of their time, then fade out.
            draw(target.x + tagOffset.x, target.y + tagOffset.y, text, color, (1 - dt / duration) * 3, 15, stackIndex);
        }
    };

    for (const effect of effects) {
        const dt = time - effect.startTime - (effect.type === 'impact' ? getImpactDelay(effect, effects) : 0);

        if (effect.type === 'explosion') {
            const name = tracker.get(effect.sourceId)?.name ?? 'Target';
            drawTag(effect.sourceId, `${name.toUpperCase()} DESTROYED`, damageColor, dt, destroyedDuration);
        } else if (effect.type === 'warpAway') {
            const source = tracker.get(effect.sourceId);

            // There's nobody left to read it if it was us that jumped.
            if (source && source.relationship !== RelationshipType.Self) {
                drawTag(effect.sourceId, `${source.name.toUpperCase()} WARPED AWAY`, missColor, dt, warpedAwayTagDuration);
            }
        } else if (effect.type === 'impact') {
            // Once a ship has gone, that's all there is to say about it.
            if (tracker.get(effect.targetId)?.isPresent) {
                drawTag(effect.targetId, getImpactLabel(effect), effect.damage > 0 ? damageColor : shieldColor, dt, tagDuration);
            }
        } else if (effect.targetId) {
            const { kind, duration, color, label } = getWeaponVisual(effect.weapon);

            if (kind === 'deflector') {
                drawTag(effect.targetId, label.toUpperCase(), color, dt, duration);
            } else if (effect.missed) {
                drawTag(effect.targetId, 'MISS', missColor, kind === 'projectile' ? dt - duration : dt, tagDuration);
            }
        }
    }

    ctx.restore();
}
