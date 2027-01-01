import { ImpactEffect, ShotEffect } from 'common-data/features/space/types/WeaponEffect';
import { boltFlightTime } from 'common-ui/features/spacemap/utils/boltBursts';
import { rippleFlightTime } from 'common-ui/features/spacemap/utils/ripples';
import { describe, expect, it } from 'vitest';
import { findBeamImpact, getImpactDelay, getProjectilePoint, getShotAim, shieldRadius } from './shotPaths';

const source = { x: 0, y: 0, angle: 0 };
const target = { x: 10, y: 0 };

const shot: ShotEffect = { type: 'shot', weapon: 'laserCannon', sourceId: 'a', targetId: 'b', startTime: 100 };
const impact = (damage: number): ImpactEffect => ({ type: 'impact', sourceId: 'a', targetId: 'b', damage, startTime: 100 });

describe('getShotAim', () => {
    it('stops at the shields if nothing got through them', () => {
        expect(getShotAim(shot, source, target).endX).toBeCloseTo(10 - shieldRadius);
    });

    it('reaches the hull where it was hit, if damage got through the shields', () => {
        const aim = getShotAim(shot, source, target, { x: 9.7, y: 0.1 });

        expect(aim.endX).toBe(9.7);
        expect(aim.endY).toBe(0.1);
    });

    it('goes wide of the target and well past it on a miss', () => {
        const aim = getShotAim({ ...shot, missed: true }, source, target);

        expect(aim.endX).toBeGreaterThan(target.x + 5);
        expect(Math.abs(aim.dy)).toBeGreaterThan(0.1);
    });

    it('goes straight ahead with no target', () => {
        const aim = getShotAim({ ...shot, targetId: undefined }, source, undefined);

        expect(aim.dx).toBeCloseTo(1);
        expect(aim.dy).toBeCloseTo(0);
    });
});

describe('findBeamImpact', () => {
    it('finds the impact from the same moment, between the same ships', () => {
        const match = impact(1);

        expect(findBeamImpact(shot, [{ ...match, startTime: 300 }, { ...match, targetId: 'c' }, match])).toBe(match);
    });

    it('finds nothing for a shot that has not landed', () => {
        expect(findBeamImpact(shot, [])).toBeUndefined();
    });
});

describe('getImpactDelay', () => {
    it('holds back a hit from bolts until they arrive, even once the shot has gone', () => {
        const hit = impact(1);

        expect(getImpactDelay(hit, [shot, hit])).toBe(boltFlightTime);
        expect(getImpactDelay(hit, [hit])).toBe(boltFlightTime);
    });

    it('holds back a hit from ripples until they arrive', () => {
        const hit = impact(1);

        expect(getImpactDelay(hit, [{ ...shot, weapon: 'tetryonPulse' }, hit])).toBe(rippleFlightTime);
    });

    it('shows any other hit straight away', () => {
        const hit = impact(1);

        expect(getImpactDelay(hit, [{ ...shot, weapon: 'laserArray' }, { ...shot, targetId: 'c' }, hit])).toBe(0);
    });
});

describe('getProjectilePoint', () => {
    const aim = getShotAim({ ...shot, weapon: 'fusionTorpedo' }, source, target);

    it('starts from where it was launched, however the source has moved since', () => {
        const launch = { x: -5, y: 2 };

        expect(getProjectilePoint(aim, launch, 0, false)).toEqual(launch);
    });

    it('arrives at the shields of its target', () => {
        const end = getProjectilePoint(aim, source, 1, false);

        expect(end.x).toBeCloseTo(10 - shieldRadius);
        expect(end.y).toBeCloseTo(0);
    });

    it('curves on the way', () => {
        expect(getProjectilePoint(aim, source, 0.5, false).y).not.toBeCloseTo(0);
    });
});
