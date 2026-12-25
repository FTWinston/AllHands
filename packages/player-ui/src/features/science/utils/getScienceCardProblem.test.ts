import { describe, expect, it } from 'vitest';
import { getScienceCardProblem, ScienceCardPlayContext } from './getScienceCardProblem';

const scanningSystem: ScienceCardPlayContext = { insight: 5, isScanningShip: true, isScanningSystem: true, canFindVulnerability: true };
const scanningShipOnly: ScienceCardPlayContext = { insight: 5, isScanningShip: true, isScanningSystem: false, canFindVulnerability: false };
const scanningNothing: ScienceCardPlayContext = { insight: 5, isScanningShip: false, isScanningSystem: false, canFindVulnerability: false };

describe('getScienceCardProblem', () => {
    it('won\'t spend Insight on a vulnerability when there\'s none left to find', () => {
        expect(getScienceCardProblem({ type: 'eureka' }, { ...scanningSystem, canFindVulnerability: false })).toBe('No vulnerability left to find');
        expect(getScienceCardProblem({ type: 'saturate' }, { ...scanningSystem, canFindVulnerability: false })).toBeNull();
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
