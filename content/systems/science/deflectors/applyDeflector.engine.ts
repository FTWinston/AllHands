import { crewRoleNames } from 'common-data/features/ships/types/CrewRole';
import { shipSystems } from 'common-data/features/ships/types/ShipSystem';
import { isLeveledSystemEffectType } from 'common-data/features/ships/utils/systemEffectDefinitions';
import { RelationshipType } from 'common-data/features/space/types/RelationshipType';
import { isInsideField } from 'common-data/features/space/utils/isInsideField';
import { determineAngle } from 'common-data/features/space/utils/vectors';
import { CooldownState } from 'engine/state/CooldownState';
import { FieldState } from 'engine/state/FieldState';
import { Ship } from 'engine/state/Ship';
import { deflectorBurstRadius, deflectorFieldInterval, deflectorFieldRadiusAcross, deflectorFieldRadiusAlong, deflectorShieldDampening, getDeflectorOutcome, getShieldAmount, weakenDuration, weakenLevel, type DeflectorOutcome, type DeflectorParts } from './deflectorParts.shared';
import type { GameObject } from 'engine/state/GameObject';
import type { SystemState } from 'engine/state/systems/SystemState';
import type { World } from 'engine/state/World';

/**
 * Fire a deflector loaded with the given parts from a ship, at a target. Its substance says what effect it leaves, its delivery which ships
 * and systems it leaves it on, and how strongly, and its modifier twists that (see `getDeflectorOutcome`). Each hostile ship's shields then weaken it.
 * A Field leaves a zone in space instead, which does that to every ship inside it, every `deflectorFieldInterval`, until it expires.
 * The deflector always fires, even if there's nothing for it to hit.
 * An Inverted one acts on friendly ships, but still opens up a vulnerability that science has found on a ship it would have hit if it weren't Inverted.
 */
export function applyDeflector(world: World, ship: Ship, target: GameObject | null, parts: DeflectorParts): boolean {
    const outcome = getDeflectorOutcome(parts);

    if (outcome.friendly) {
        for (const reached of getShipsHitIfNotInverted(world, ship, target, parts)) {
            ship.scienceState.deflectorHit(reached, parts);
        }
    }

    if (outcome.ships === 'zone') {
        leaveField(world, ship, target, parts, outcome);
        return true;
    }

    for (const affected of getAffectedShips(world, ship, target, outcome)) {
        affectShip(world, ship, affected, parts, outcome, true);
    }

    return true;
}

/** Whether a deflector fired at a hostile ship now would hit it, or would if it weren't Inverted, and so could open up its vulnerability. */
export function wouldReach(world: World, ship: Ship, target: Ship, parts: DeflectorParts): boolean {
    const outcome = getDeflectorOutcome(parts);
    if (outcome.friendly) {
        return getShipsHitIfNotInverted(world, ship, target, parts).includes(target);
    }

    return outcome.ships === 'zone' || getAffectedShips(world, ship, target, outcome).includes(target);
}

/** The hostile ships that an Inverted deflector would have hit if it weren't Inverted. A Field would have hit those around its target: only ones there as it's fired count, as it leaves nothing there. */
function getShipsHitIfNotInverted(world: World, ship: Ship, target: GameObject | null, parts: DeflectorParts): Ship[] {
    const outcome = getDeflectorOutcome({ ...parts, modifier: 'Modulated' });
    if (outcome.ships !== 'zone') {
        return getAffectedShips(world, ship, target, outcome);
    }

    if (!target) {
        return [];
    }

    const { position: { x, y }, ...oval } = getFieldOval(world, ship, target, target);
    const field = { x, y, ...oval };
    return [...world.objects.values()].filter((object): object is Ship => object instanceof Ship
        && world.factionRegistry.areHostile(ship, object)
        && isInsideField(field, object.getPosition(world.currentTime)));
}

/**
 * Do what a deflector does to one ship it hits: leave its effect on the systems it hits, then drain or restore its shields, if it does.
 * A hostile one can also open up a vulnerability that science has found (see `applyDeflector` for an Inverted one). A field only does that when a ship has just `entered` it.
 */
function affectShip(world: World, ship: Ship, affected: Ship, parts: DeflectorParts, outcome: DeflectorOutcome, entered: boolean) {
    const strength = outcome.weakenedByShields && affected !== ship ? getShieldStrength(affected) : 1;

    for (const system of getAffectedSystems(world, ship, affected, outcome)) {
        leaveEffect(world, system, outcome, strength, outcome.ships === 'zone');
    }

    affectShields(affected, outcome, entered);

    if (!outcome.friendly && entered) {
        ship.scienceState.deflectorHit(affected, parts);
    }
}

/**
 * Drain a hostile ship's shields, or restore a friendly ship's, if the deflector does that. Shields don't weaken this.
 * Scrambling the shields' tuning stacks, so a field only does it when a ship has just `entered` it.
 */
function affectShields(affected: Ship, outcome: DeflectorOutcome, entered: boolean) {
    const { shields } = outcome;
    if (!shields) {
        return;
    }

    const amount = getShieldAmount(shields, affected.hullState.maxShield);
    affected.hullState.adjustShield(shields.restores ? amount : -amount);

    if (shields.scrambleCards > 0 && entered) {
        affected.hullState.scrambleShields(shields.scrambleCards);
    }
}

/** The oval that a field fills: its long axis lies along the line from the ship firing it to its target. */
function getFieldOval(world: World, ship: Ship, target: GameObject | null, centre: GameObject) {
    const { currentTime } = world;
    const shipPosition = ship.getPosition(currentTime);

    return {
        position: centre.getPosition(currentTime),
        angle: determineAngle(shipPosition, target?.getPosition(currentTime) ?? shipPosition, 0),
        radiusX: deflectorFieldRadiusAlong,
        radiusY: deflectorFieldRadiusAcross,
    };
}

/**
 * Leave a field of the deflector's substance (see `getFieldOval`).
 * It's centred on the target, or on the ship firing it if the deflector is friendly. A hostile deflector fired at nothing leaves nothing.
 */
function leaveField(world: World, ship: Ship, target: GameObject | null, parts: DeflectorParts, outcome: DeflectorOutcome) {
    const centre = outcome.friendly ? ship : target;

    if (!centre || outcome.fieldDuration === null) {
        return;
    }

    const field = new FieldState(world, {
        ...getFieldOval(world, ship, target, centre),
        duration: outcome.fieldDuration,
        substance: parts.substance,
        friendly: outcome.friendly,
        faction: ship.faction,
        interval: deflectorFieldInterval,
        affect: (affected, entered) => affectShip(world, ship, affected, parts, outcome, entered),
    });

    world.addField(field);

    // Act on whatever is already inside it, straight away.
    field.update(world.currentTime);
}

/** The ships a deflector hits: the one it was fired at (or, if friendly, the one firing it), or every hostile (or friendly) ship near the one firing it. */
export function getAffectedShips(world: World, ship: Ship, target: GameObject | null, outcome: DeflectorOutcome): Ship[] {
    if (outcome.ships === 'zone') {
        return [];
    }

    if (outcome.ships === 'target') {
        if (outcome.friendly) {
            return [ship];
        }

        return target instanceof Ship ? [target] : [];
    }

    const registry = world.factionRegistry;
    const wanted = outcome.friendly ? RelationshipType.Friendly : RelationshipType.Hostile;
    const nearby = ship.shipsWithin(deflectorBurstRadius).filter(other => registry.getRelationship(ship, other) === wanted);

    return outcome.friendly ? [ship, ...nearby] : nearby;
}

/**
 * The systems of one ship that a deflector hits.
 * A deflector that hits one system hits the kind that science is scanning, if it's scanning the hit ship (or, if friendly, scanning anything), or else a random crew system.
 */
export function getAffectedSystems(world: World, ship: Ship, affected: Ship, outcome: DeflectorOutcome): SystemState[] {
    switch (outcome.systems) {
        case 'helm':
            return [affected.helmState];
        case 'all':
            return shipSystems.map(system => affected.getSystem(system));
        case 'one': {
            const scanned = ship.scienceState.getScannedSystemTarget();
            const system = scanned && (outcome.friendly || scanned.ship === affected)
                ? scanned.system
                : world.random.pick(crewRoleNames);
            return [affected.getSystem(system)];
        }
    }
}

/**
 * How strongly a deflector that shields weaken hits a ship: weakened by up to `deflectorShieldDampening`, in proportion to how full its shields are.
 */
export function getShieldStrength(affected: Ship): number {
    const { shield, maxShield } = affected.hullState;
    return maxShield > 0 ? 1 - deflectorShieldDampening * shield / maxShield : 1;
}

/**
 * Leave a deflector's effect on a system, at the given strength: its level is multiplied by that (or its duration, if it has no levels).
 * Its level adds to any level of the same effect that's already there, and it then lasts for the deflector's duration, unless it was already going to last longer.
 * A field renews its effect every time it acts, so with `renewal` set, its level only raises the effect to that, rather than adding to it.
 */
export function leaveEffect(world: World, system: SystemState, outcome: DeflectorOutcome, strength: number, renewal = false) {
    const findEffect = () => system.getEffects().find(effect => effect.type === outcome.effect);
    const previousEnd = findEffect()?.progress?.endTime ?? 0;

    const effectType = outcome.effect;
    let duration = outcome.duration;

    if (isLeveledSystemEffectType(effectType)) {
        const level = weakenLevel(outcome.level ?? 1, strength);
        system.adjustEffectLevel(effectType, renewal ? Math.max(0, level - (findEffect()?.level ?? 0)) : level);
    } else if (renewal) {
        if (!findEffect()) {
            system.addEffect(effectType);
        }
    } else {
        system.addEffect(effectType);
        duration = weakenDuration(duration, strength);
    }

    const effect = findEffect();
    const currentTime = world.currentTime;
    if (effect && currentTime + duration > previousEnd) {
        effect.progress = new CooldownState(currentTime, currentTime + duration);
        system.getShip().engineerState.getTile(system.system).scienceScanDataChanged.invoke();
    }
}
