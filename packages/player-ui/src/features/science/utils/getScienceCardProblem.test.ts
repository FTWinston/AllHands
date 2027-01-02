import { describe, expect, it } from 'vitest';
import { getScienceCardProblem, ScienceCardPlayContext } from './getScienceCardProblem';

const scanningSystem: ScienceCardPlayContext = { insight: 5, isScanningShip: true, isScanningSystem: true, hasVulnerabilities: true, weakPointBonus: 0 };
const scanningShipOnly: ScienceCardPlayContext = { insight: 5, isScanningShip: true, isScanningSystem: false, hasVulnerabilities: false, weakPointBonus: 0 };
const scanningNothing: ScienceCardPlayContext = { insight: 5, isScanningShip: false, isScanningSystem: false, hasVulnerabilities: false, weakPointBonus: 0 };

describe('getScienceCardProblem', () => {
    it('allows Eureka only where it would make a better weak point than there is', () => {
        expect(getScienceCardProblem({ type: 'eureka' }, { ...scanningSystem, weakPointBonus: 25 })).toBeNull();
        expect(getScienceCardProblem({ type: 'eureka' }, { ...scanningSystem, weakPointBonus: 50 })).toBe('Has a weak point already');
        expect(getScienceCardProblem({ type: 'eureka' }, { ...scanningSystem, hasVulnerabilities: false })).toBe('No vulnerabilities here');
        expect(getScienceCardProblem({ type: 'saturate' }, { ...scanningSystem, hasVulnerabilities: false, weakPointBonus: 50 })).toBeNull();
    });

    it('allows Eureka only with 3 Insight and a scanned system', () => {
        expect(getScienceCardProblem({ type: 'eureka' }, scanningSystem)).toBeNull();
        expect(getScienceCardProblem({ type: 'eureka' }, { ...scanningSystem, insight: 3 })).toBeNull();
        expect(getScienceCardProblem({ type: 'eureka' }, { ...scanningSystem, insight: 2 })).toBe('Needs 3 Insight');
        expect(getScienceCardProblem({ type: 'eureka' }, scanningShipOnly)).toBe('Scan a system first');
    });

    it('allows Predictive Model only with 2 Insight and a scanned ship', () => {
        expect(getScienceCardProblem({ type: 'predictiveModel' }, { ...scanningShipOnly, insight: 2 })).toBeNull();
        expect(getScienceCardProblem({ type: 'predictiveModel' }, { ...scanningShipOnly, insight: 1 })).toBe('Needs 2 Insight');
        expect(getScienceCardProblem({ type: 'predictiveModel' }, scanningNothing)).toBe('Scan a ship first');
    });

    it('allows Firing Solution with 2 Insight, whatever is scanned', () => {
        expect(getScienceCardProblem({ type: 'firingSolution' }, { ...scanningNothing, insight: 2 })).toBeNull();
        expect(getScienceCardProblem({ type: 'firingSolution' }, { ...scanningNothing, insight: 1 })).toBe('Needs 2 Insight');
    });

    it('allows Plotted Course only with 2 Insight and a scanned ship', () => {
        expect(getScienceCardProblem({ type: 'plottedCourse' }, { ...scanningShipOnly, insight: 2 })).toBeNull();
        expect(getScienceCardProblem({ type: 'plottedCourse' }, { ...scanningShipOnly, insight: 1 })).toBe('Needs 2 Insight');
        expect(getScienceCardProblem({ type: 'plottedCourse' }, { ...scanningNothing, insight: 5 })).toBe('Scan a ship first');
    });

    it('counts modifiers to a card\'s Insight cost', () => {
        expect(getScienceCardProblem({ type: 'eureka', modifiers: { insightCost: -1 } }, { ...scanningSystem, insight: 2 })).toBeNull();
        expect(getScienceCardProblem({ type: 'eureka', modifiers: { insightCost: 1 } }, { ...scanningSystem, insight: 3 })).toBe('Needs 4 Insight');
    });

    it.each(['catalyse', 'halfLife', 'crossReaction', 'saturate'] as const)('allows %s only with a scanned system, whatever the Insight', (type) => {
        expect(getScienceCardProblem({ type }, { ...scanningSystem, insight: 0 })).toBeNull();
        expect(getScienceCardProblem({ type }, scanningShipOnly)).toBe('Scan a system first');
    });

    it('allows other cards whatever is scanned', () => {
        expect(getScienceCardProblem({ type: 'passiveScan' }, { ...scanningNothing, insight: 0 })).toBeNull();
        expect(getScienceCardProblem({ type: 'deepScan' }, { ...scanningNothing, insight: 0 })).toBeNull();
    });
});
