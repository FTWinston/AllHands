import { describe, expect, it } from 'vitest';
import { getHelmInfluences } from './helmInfluence';

describe('getHelmInfluences', () => {
    it('lists nothing while the helm is doing nothing to tactical', () => {
        expect(getHelmInfluences({}, 'foe')).toEqual([]);
        expect(getHelmInfluences({ accuracy: 0, evasionIgnoredId: '', attackRunPower: 0 }, 'foe')).toEqual([]);
    });

    it('says holding steady helps accuracy, and an evasive pattern hinders it', () => {
        expect(getHelmInfluences({ accuracy: 20 }, null)).toEqual([{ id: 'steady', effect: 'good', text: 'Helm: holding steady +20% accuracy', shortText: '+20% accuracy' }]);
        expect(getHelmInfluences({ accuracy: -25 }, null)).toEqual([{ id: 'evasive', effect: 'bad', text: 'Helm: evasive pattern −25% accuracy', shortText: '−25% accuracy' }]);
    });

    it('lists the shadowing bonus only while its ship is the target shown', () => {
        expect(getHelmInfluences({ evasionIgnoredId: 'foe' }, 'foe').map(i => i.id)).toEqual(['shadowing']);
        expect(getHelmInfluences({ evasionIgnoredId: 'foe' }, 'other')).toEqual([]);
        expect(getHelmInfluences({ evasionIgnoredId: 'foe' }, null)).toEqual([]);
    });

    it('lists the power Attack Run adds', () => {
        expect(getHelmInfluences({ attackRunPower: 1 }, null)).toEqual([{ id: 'attackRun', effect: 'good', text: 'Helm: Attack Run +1 power', shortText: '+1 power' }]);
    });

    it('lists the side of the target the helm is working only while its ship is the target shown', () => {
        const working = { workedSideTargetId: 'foe', workedSide: 'port' as const, workedSideAccuracy: 15 };
        expect(getHelmInfluences(working, 'foe')).toEqual([{ id: 'workedSide', effect: 'good', text: 'Helm: +15% accuracy at port systems', shortText: '+15% at port' }]);
        expect(getHelmInfluences(working, 'other')).toEqual([]);
        expect(getHelmInfluences({ ...working, workedSide: '' }, 'foe')).toEqual([]);
    });

    it('lists everything that applies, in order', () => {
        expect(getHelmInfluences({ accuracy: -25, evasionIgnoredId: 'foe', attackRunPower: 2 }, 'foe').map(i => i.id)).toEqual(['evasive', 'shadowing', 'attackRun']);
    });
});
