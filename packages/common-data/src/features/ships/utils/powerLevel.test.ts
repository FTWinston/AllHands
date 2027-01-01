import { describe, expect, it } from 'vitest';
import { getSparePowerDamage } from './powerLevel';

describe('getSparePowerDamage', () => {
    it('is 1 for each level of power above the weapon\'s cost', () => {
        expect(getSparePowerDamage(3, { cost: 3, damage: 15 })).toBe(0);
        expect(getSparePowerDamage(5, { cost: 3, damage: 15 })).toBe(2);
        expect(getSparePowerDamage(5, { cost: 5, damage: 90 })).toBe(0);
    });

    it('takes nothing off when there\'s too little power', () => {
        expect(getSparePowerDamage(1, { cost: 3, damage: 15 })).toBe(0);
    });

    it('is nothing for a weapon that does no damage', () => {
        expect(getSparePowerDamage(5, { cost: 3 })).toBe(0);
    });
});
