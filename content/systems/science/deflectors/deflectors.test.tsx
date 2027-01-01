import { describe, expect, it } from 'vitest';
import { describeDeflector } from './deflectors.ui';

describe('deflector descriptions', () => {
    it('say what each combination does, with its numbers', () => {
        expect(describeDeflector({ modifier: 'Modulated', substance: 'Antiproton', delivery: 'Pulse' }))
            .toBe('Raises damage to all the target\'s systems by 20% for 15 seconds. Shields cut it by up to 50%.');
        expect(describeDeflector({ modifier: 'Phased', substance: 'Tetryon', delivery: 'Beam' }))
            .toBe('Makes shots at one system of the target (the one scanned, if any) 30% more accurate for 15 seconds. Drains 20% of the target\'s shields, and scrambles their tuning. Ignores shields.');
        expect(describeDeflector({ modifier: 'Coherent', substance: 'Chroniton', delivery: 'Field' }))
            .toBe('For 40 seconds, a field around the target makes every system of each hostile ship in it fail every other draw. Shields cut it by up to 50%.');
        expect(describeDeflector({ modifier: 'Inverted', substance: 'Graviton', delivery: 'Burst' }))
            .toBe('Speeds up maneuvers of your ship and each friendly ship within 3 cells of it by 10% for 15 seconds.');
        expect(describeDeflector({ modifier: 'Inverted', substance: 'Polaron', delivery: 'Beam' }))
            .toBe('Gives one system of your ship (the kind scanned, if any) 2 extra power for 10 seconds.');
        expect(describeDeflector({ modifier: 'Modulated', substance: 'Tetryon', delivery: 'Field' }))
            .toBe('For 20 seconds, a field around the target makes shots at every system of each hostile ship in it 15% more accurate. Drains 2.5% of their shields each second, and scrambles their tuning. Shields cut it by up to 50%.');
        expect(describeDeflector({ modifier: 'Inverted', substance: 'Antiproton', delivery: 'Field' }))
            .toBe('For 20 seconds, a field around your ship cuts damage to every system of each friendly ship in it by 20%.');
        expect(describeDeflector({ modifier: 'Inverted', substance: 'Tetryon', delivery: 'Pulse' }))
            .toBe('Makes shots at all your ship\'s systems 15% less accurate for 15 seconds. Restores 10% of your ship\'s shields.');
    });
});
