import { describe, expect, it } from 'vitest';
import { getFiringSolution } from '../../space/utils/getFiringSolution';
import { isFacingSubTarget, vulnerabilityFacingArc } from '../../space/utils/isFacingSubTarget';
import { getAspectSide, getDefaultSystemSide, getSideAspect, getSideDirection, systemSides } from './SystemSide';

/** The aspect a ship at the origin, facing the given angle, is seen from by another off its given side. */
function aspectFrom(side: typeof systemSides[number], targetAngle: number) {
    const direction = getSideDirection(targetAngle, side);
    const shooter = { x: Math.cos(direction) * 5, y: -Math.sin(direction) * 5, angle: 0 };
    const target = { x: 0, y: 0, angle: targetAngle };
    return getFiringSolution([{ time: 0, ...shooter }], [{ time: 0, ...target }], 0).targetAspect;
}

describe('system sides', () => {
    it('puts weapons at the bow, engines at the stern, sensors to port and engineering to starboard, and the hull and reactor nowhere', () => {
        expect(getDefaultSystemSide('tactical')).toBe('bow');
        expect(getDefaultSystemSide('helm')).toBe('stern');
        expect(getDefaultSystemSide('science')).toBe('port');
        expect(getDefaultSystemSide('engineer')).toBe('starboard');
        expect(getDefaultSystemSide('hull')).toBeNull();
        expect(getDefaultSystemSide('reactor')).toBeNull();
    });

    it('has port on the left of a ship and starboard on its right', () => {
        // A ship facing +x points along (cos, -sin) of its angle, so its left is -y.
        expect(Math.cos(getSideDirection(0, 'port'))).toBeCloseTo(0);
        expect(-Math.sin(getSideDirection(0, 'port'))).toBeCloseTo(-1);
        expect(-Math.sin(getSideDirection(0, 'starboard'))).toBeCloseTo(1);
        expect(Math.cos(getSideDirection(0, 'bow'))).toBeCloseTo(1);
        expect(Math.cos(getSideDirection(0, 'stern'))).toBeCloseTo(-1);
    });

    it('gives each side the aspect a ship is seen from, from straight out of that side, whichever way it faces', () => {
        for (const angle of [0, 1, -2.5, Math.PI]) {
            for (const side of systemSides) {
                expect(Math.cos(aspectFrom(side, angle) - getSideAspect(side))).toBeCloseTo(1);
                expect(getAspectSide(aspectFrom(side, angle))).toBe(side);
            }
        }

        // Seen from behind, a ship's stern faces the shooter.
        expect(getSideAspect('stern')).toBeCloseTo(0);
    });

    it('can hit a system from anywhere but the far side of its ship', () => {
        const engines = { id: 'helm', system: 'helm' as const, aspect: getSideAspect('stern') };
        const weapons = { id: 'tactical', system: 'tactical' as const, aspect: getSideAspect('bow') };
        const sensors = { id: 'science', system: 'science' as const, aspect: getSideAspect('port') };

        // From dead ahead, the engines are on the far side.
        expect(isFacingSubTarget(aspectFrom('bow', 0), engines)).toBe(false);
        expect(isFacingSubTarget(aspectFrom('bow', 0), weapons)).toBe(true);
        expect(isFacingSubTarget(aspectFrom('bow', 0), sensors)).toBe(true);

        // From starboard, the sensors are on the far side.
        expect(isFacingSubTarget(aspectFrom('starboard', 0), sensors)).toBe(false);
        expect(isFacingSubTarget(aspectFrom('starboard', 0), engines)).toBe(true);

        // Just either side of dead ahead, the weapons can still be hit, even though the aspect wraps round from +pi to -pi there.
        expect(isFacingSubTarget(Math.PI - 0.1, weapons)).toBe(true);
        expect(isFacingSubTarget(-Math.PI + 0.1, weapons)).toBe(true);

        // A vulnerability can only be hit from within 60 degrees of straight out from its own side, wherever its system is.
        const coolantLeak = { id: 'helm:coolantLeak', system: 'helm' as const, aspect: getSideAspect('port'), arc: vulnerabilityFacingArc };
        expect(isFacingSubTarget(aspectFrom('port', 0), coolantLeak)).toBe(true);
        expect(isFacingSubTarget(getSideAspect('port') + 55 * Math.PI / 180, coolantLeak)).toBe(true);
        expect(isFacingSubTarget(getSideAspect('port') - 55 * Math.PI / 180, coolantLeak)).toBe(true);
        expect(isFacingSubTarget(getSideAspect('port') + 65 * Math.PI / 180, coolantLeak)).toBe(false);
        expect(isFacingSubTarget(aspectFrom('bow', 0), coolantLeak)).toBe(false);
        expect(isFacingSubTarget(aspectFrom('stern', 0), coolantLeak)).toBe(false);

        // A sub-target with no aspect can be hit from anywhere.
        expect(isFacingSubTarget(aspectFrom('bow', 0), { id: 'hull', system: 'hull', aspect: null })).toBe(true);
    });
});
