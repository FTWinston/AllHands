import { seededRandom, TestRandom } from 'src/testUtils';
import { describe, expect, it } from 'vitest';
import { CardState } from '../CardState';
import { CardPool, CardPoolHandlers } from './CardPool';
import type { IRandom } from 'common-data/types/IRandom';

/** A pool of cards with ids from 1, of any type, as only a card's traits matter here. By default they're damaged in order of their ids, and each card that joins a line goes to the back of it. */
function createPool(count: number, random: IRandom = new TestRandom(), handlers: Partial<CardPoolHandlers> = {}) {
    const cards = Array.from({ length: count }, (_, index) => new CardState(index + 1, 'laserArray'));
    const ship = { random, isBeyondReach: false };
    const pool = new CardPool(cards, ship, { cardDamaged: () => {}, cardRepaired: () => {}, ...handlers });
    return { cards, ship, pool };
}

type Condition = 'working' | 'stabilised' | 'damaged' | 'critical';

/** What condition a card is in, going by its traits, having checked that it's only in one. */
function conditionOf(card: CardState): Condition {
    const conditions = (['stabilised', 'damaged', 'critical'] as const).filter(trait => card.hasTrait(trait));
    expect(conditions.length).toBeLessThanOrEqual(1);
    return conditions[0] ?? 'working';
}

const idsIn = (pool: CardPool, ...conditions: Condition[]) => [...pool.cards].filter(card => conditions.includes(conditionOf(card))).map(card => card.id);

/** Checks that what the pool says of each card, and how many there are in each condition, matches their traits. */
function expectConsistent(pool: CardPool) {
    for (const card of pool.cards) {
        expect(pool.isWorking(card)).toBe(!card.isDamaged);
    }

    expect(pool.maxHealth).toBe(pool.cards.size);
    expect(pool.health).toBe(idsIn(pool, 'working', 'stabilised').length);
    expect(pool.getBreakdown()).toEqual({
        stabilised: idsIn(pool, 'stabilised').length,
        damaged: idsIn(pool, 'damaged').length,
        critical: idsIn(pool, 'critical').length,
    });
}

/** Damages every card, one at a time, and returns their ids in the order they went. Each has to go once. */
function damageAll(pool: CardPool) {
    const order: number[] = [];

    while (pool.health > 0) {
        const working = [...pool.cards].filter(card => pool.isWorking(card));
        pool.damage(1);
        const damaged = working.filter(card => !pool.isWorking(card));
        expect(damaged).toHaveLength(1);
        order.push(damaged[0].id);
    }

    return order;
}

describe('CardPool', () => {
    it('damages cards in an order picked at random when it was made, however many go at once', () => {
        const orders = [1, 2, 3, 4, 5].map((seed) => {
            const order = damageAll(createPool(6, seededRandom(seed)).pool);

            const { pool } = createPool(6, seededRandom(seed));
            pool.damage(2);
            expect(idsIn(pool, 'damaged').sort()).toEqual(order.slice(0, 2).sort());
            pool.damage(3);
            expect(idsIn(pool, 'damaged').sort()).toEqual(order.slice(0, 5).sort());

            return order.join();
        });

        expect(new Set(orders).size).toBeGreaterThan(1);
    });

    it('repairs damaged cards in the order they\'re in line, leaving them stabilised', () => {
        const { pool } = createPool(4);
        pool.damage(3);

        pool.repair(2);

        expect(idsIn(pool, 'stabilised')).toEqual([1, 2]);
        expect(idsIn(pool, 'damaged')).toEqual([3]);
        expect(pool.health).toBe(3);
        expect(damageAll(pool)).toEqual([4, 1, 2]);
    });

    it('keeps cards that aren\'t damaged in the same order, as others are damaged, repaired, slotted, added and removed', () => {
        for (let seed = 1; seed <= 20; seed++) {
            const order = damageAll(createPool(10, seededRandom(seed)).pool);
            const { cards, pool } = createPool(10, seededRandom(seed));

            pool.damage(3);
            pool.repair(2);
            pool.markSlotted(cards[order[3] - 1]);
            pool.markUnslotted(cards[order[3] - 1]);
            pool.add(new CardState(11, 'laserArray'));
            pool.remove(cards[order[4] - 1]);

            const untouched = order.slice(5);
            expect(damageAll(pool).filter(id => untouched.includes(id))).toEqual(untouched);
        }
    });

    it('damages and repairs no more cards than there are', () => {
        const { pool } = createPool(3);

        pool.damage(10);
        expect(pool.getBreakdown()).toEqual({ stabilised: 0, damaged: 3, critical: 0 });

        pool.repair(10);
        expect(pool.getBreakdown()).toEqual({ stabilised: 3, damaged: 0, critical: 0 });
    });

    it('makes a stabilised card critical when it\'s damaged, which repairing doesn\'t change', () => {
        const { pool } = createPool(2);
        pool.damage(1);
        pool.repair(1);

        pool.damage(2);
        expect(idsIn(pool, 'critical')).toEqual([1]);
        expect(idsIn(pool, 'damaged')).toEqual([2]);

        pool.repair(2);
        expect(idsIn(pool, 'critical')).toEqual([1]);
        expect(pool.health).toBe(1);
    });

    it('damages every card that matches, wherever it is in line', () => {
        const { cards, pool } = createPool(5);
        pool.markSlotted(cards[1]);

        expect(pool.damageMatching(card => card.id === 2 || card.id === 4)).toBe(true);
        expect(idsIn(pool, 'damaged')).toEqual([2, 4]);

        // They're damaged already.
        expect(pool.damageMatching(card => card.id === 2 || card.id === 4)).toBe(false);
        expect(damageAll(pool)).toEqual([1, 3, 5]);
    });

    it('damages nothing while the ship is beyond reach', () => {
        const { ship, pool } = createPool(3);
        ship.isBeyondReach = true;

        pool.damage(2);
        pool.damageMatching(() => true);

        expect(pool.health).toBe(3);
        expect(idsIn(pool, 'working')).toEqual([1, 2, 3]);
    });

    it('fully repairs damaged cards before critical ones, leaving none of them stabilised', () => {
        const { pool } = createPool(4);
        pool.damage(2);
        pool.repair(2);
        pool.damage(4);
        expect(idsIn(pool, 'critical')).toEqual([1, 2]);

        expect(pool.repairFully(3)).toBe(3);
        expect(idsIn(pool, 'working')).toEqual([1, 3, 4]);
        expect(idsIn(pool, 'critical')).toEqual([2]);

        expect(pool.repairFully(3)).toBe(1);
        expect(idsIn(pool, 'working')).toEqual([1, 2, 3, 4]);
        expect(pool.repairFully(3)).toBe(0);
    });

    it('can stabilise every damaged and critical card, or make every card as good as new', () => {
        const { pool } = createPool(5);
        const breakThem = () => {
            pool.damage(2);
            pool.repair(1);
            pool.damage(4);
            expect(pool.getBreakdown()).toEqual({ stabilised: 0, damaged: 4, critical: 1 });
        };

        breakThem();
        pool.renew();
        expect(idsIn(pool, 'working')).toHaveLength(5);
        expectConsistent(pool);

        breakThem();
        pool.stabiliseAll();
        expect(idsIn(pool, 'stabilised')).toHaveLength(5);
        expectConsistent(pool);
    });
});

describe('CardPool slotted cards', () => {
    /** What can happen to a pool before and while two of its cards are in slots. */
    const events: Record<string, (pool: CardPool) => void> = {
        'nothing else happening': () => {},
        'every card being made as good as new': pool => pool.renew(),
        'every card being damaged and repaired': (pool) => {
            // So that none are critical, which would leave them damaged.
            pool.renew();
            pool.damage(pool.health);
            pool.repair(pool.maxHealth);
        },
        'every card being damaged and fully repaired': (pool) => {
            pool.damage(pool.health);
            pool.repairFully(pool.maxHealth);
        },
        'every card being stabilised': (pool) => {
            pool.damage(pool.health);
            pool.stabiliseAll();
        },
        'cards joining and leaving': (pool) => {
            pool.remove([...pool.cards].find(card => card.id > 3)!);
            pool.add(new CardState(100 + pool.maxHealth, 'laserArray'));
            pool.matchOrder([...pool.cards].reverse());
        },
    };

    it.each(Object.keys(events))('are damaged last, with %s', (name) => {
        for (let seed = 1; seed <= 20; seed++) {
            const { cards, pool } = createPool(8, seededRandom(seed));

            events[name](pool);
            pool.markSlotted(cards[2]);
            pool.markSlotted(cards[0]);
            events[name](pool);

            expect(damageAll(pool).slice(-2).sort()).toEqual([1, 3]);
            expectConsistent(pool);
        }
    });

    it('are damaged in the order they went in, once the others have been', () => {
        const { cards, pool } = createPool(5);

        pool.markSlotted(cards[3]);
        pool.markSlotted(cards[0]);

        expect(damageAll(pool)).toEqual([2, 3, 5, 4, 1]);
    });

    it('go back among the others when they come out', () => {
        const places = new Set<number>();

        for (let seed = 1; seed <= 50; seed++) {
            const { cards, pool } = createPool(5, seededRandom(seed));
            pool.markSlotted(cards[2]);
            pool.markUnslotted(cards[2]);
            places.add(damageAll(pool).indexOf(3));
        }

        expect([...places].sort()).toEqual([0, 1, 2, 3, 4]);
    });

    it('go back among the others if they come out while damaged, once they\'re repaired', () => {
        const { cards, pool } = createPool(3);
        pool.markSlotted(cards[0]);
        pool.markSlotted(cards[1]);
        pool.damageMatching(card => card.id === 1);

        pool.markAllUnslotted();
        expect(idsIn(pool, 'damaged')).toEqual([1]);
        pool.repair(1);

        expect(damageAll(pool)).toEqual([3, 2, 1]);
    });

    it('aren\'t taken to be in a slot still if they leave the pool and come back', () => {
        const { cards, pool } = createPool(3);
        pool.markSlotted(cards[0]);
        pool.markSlotted(cards[2]);

        pool.remove(cards[0]);
        pool.add(cards[0]);

        expect(damageAll(pool)).toEqual([2, 1, 3]);
    });

    it('are left alone if they aren\'t in the pool', () => {
        const { pool } = createPool(2);
        const card = CardState.createExpendable('laserArray', 3);

        pool.markSlotted(card);
        pool.markUnslotted(card);

        expect(pool.isWorking(card)).toBe(false);
        expectConsistent(pool);
    });
});

describe('CardPool moveDamage', () => {
    it('swaps the cards\' conditions and places in line', () => {
        const { cards, pool } = createPool(4);
        pool.damage(2);

        expect(pool.moveDamage(cards[0], cards[2])).toBe(true);

        expect(idsIn(pool, 'damaged')).toEqual([2, 3]);
        expectConsistent(pool);

        // Card 3 is next to be repaired, as card 1 was, and card 1 is next to be damaged, as card 3 was.
        pool.repair(1);
        expect(idsIn(pool, 'damaged')).toEqual([2]);
        expect(damageAll(pool)).toEqual([1, 4, 3]);
    });

    it('moves critical damage, without a stabilised card being made critical by ordinary damage', () => {
        const { cards, pool } = createPool(3);
        pool.damage(2);
        pool.repair(2);
        pool.damageMatching(card => card.id === 1 || card.id === 3);
        expect(cards.map(conditionOf)).toEqual(['critical', 'stabilised', 'damaged']);

        expect(pool.moveDamage(cards[2], cards[1])).toBe(true);
        expect(cards.map(conditionOf)).toEqual(['critical', 'damaged', 'stabilised']);

        expect(pool.moveDamage(cards[0], cards[2])).toBe(true);
        expect(cards.map(conditionOf)).toEqual(['stabilised', 'damaged', 'critical']);
        expectConsistent(pool);
    });

    it('needs a damaged card, and a working one that isn\'t in a slot', () => {
        const { cards, pool } = createPool(4);
        pool.damage(2);
        pool.markSlotted(cards[3]);

        expect(pool.moveDamage(cards[2], cards[2])).toBe(false);
        expect(pool.moveDamage(cards[0], cards[1])).toBe(false);
        expect(pool.moveDamage(cards[0], cards[3])).toBe(false);
        expect(pool.moveDamage(new CardState(5, 'laserArray'), cards[2])).toBe(false);
        pool.markSlotted(cards[0]);
        expect(pool.moveDamage(cards[0], cards[2])).toBe(false);

        expect(idsIn(pool, 'damaged')).toEqual([1, 2]);
        expectConsistent(pool);
    });
});

describe('CardPool membership', () => {
    it('never includes expendable cards', () => {
        const expendable = CardState.createExpendable('laserArray', 2);
        const pool = new CardPool([new CardState(1, 'laserArray'), expendable], { random: new TestRandom(), isBeyondReach: false }, { cardDamaged: () => {}, cardRepaired: () => {} });

        expect(pool.add(expendable)).toBe(false);

        expect([...pool.cards].map(card => card.id)).toEqual([1]);
        expect(pool.maxHealth).toBe(1);
    });

    it('adds and removes cards in whatever condition they\'re in', () => {
        const { cards, pool } = createPool(4);
        pool.damage(1);
        pool.repair(1);
        pool.damageMatching(card => card.id !== 4);
        expect(cards.map(conditionOf)).toEqual(['critical', 'damaged', 'damaged', 'working']);

        for (const card of cards) {
            const { health, maxHealth } = pool;
            const isWorking = pool.isWorking(card);

            expect(pool.remove(card)).toBe(true);
            expect(pool.remove(card)).toBe(false);
            expect(pool.maxHealth).toBe(maxHealth - 1);
            expect(pool.health).toBe(isWorking ? health - 1 : health);
            expectConsistent(pool);

            expect(pool.add(card)).toBe(true);
            expect(pool.add(card)).toBe(false);
            expect(pool.maxHealth).toBe(maxHealth);
            expect(pool.health).toBe(health);
            expectConsistent(pool);
        }
    });

    it('can be put in the same order as the deck, with cards that aren\'t in it at the end', () => {
        const { cards, pool } = createPool(5);

        pool.matchOrder([cards[4], CardState.createExpendable('laserArray', 6), cards[1], cards[3]]);

        expect([...pool.cards].map(card => card.id)).toEqual([5, 2, 4, 1, 3]);
        expect(damageAll(pool)).toEqual([1, 2, 3, 4, 5]);
    });
});

describe('CardPool handlers', () => {
    /** Cards that are all damaged together, as the hull's volatile emitters are. */
    const isVolatile = (card: CardState) => card.id === 1 || card.id === 3 || card.id === 5;

    it('are called for each card, once it\'s in its new condition', () => {
        const calls: string[] = [];
        const record = (name: string) => (card: CardState) => {
            calls.push(`${name} ${card.id} ${conditionOf(card)}, ${pool.health} left`);
        };
        const { cards, pool } = createPool(3, new TestRandom(), { cardDamaged: record('damaged'), cardRepaired: record('repaired') });

        pool.damage(2);
        pool.repair(1);
        pool.repairFully(1);
        pool.damageMatching(card => card.id === 1);
        pool.moveDamage(cards[0], cards[2]);

        expect(calls).toEqual([
            'damaged 1 damaged, 2 left',
            'damaged 2 damaged, 1 left',
            'repaired 1 stabilised, 2 left',
            'repaired 2 working, 3 left',
            'damaged 1 critical, 2 left',
            'repaired 1 working, 2 left',
            'damaged 3 critical, 2 left',
        ]);
    });

    it('can damage more cards, which don\'t count towards those being damaged', () => {
        const { pool } = createPool(6, new TestRandom(), {
            cardDamaged: (card) => {
                if (isVolatile(card)) {
                    pool.damageMatching(isVolatile);
                }
            },
        });

        // Card 1 takes 3 and 5 with it, so the second is card 2.
        pool.damage(2);

        expect(idsIn(pool, 'damaged')).toEqual([1, 2, 3, 5]);
        expectConsistent(pool);
    });

    it('can damage cards that were about to be damaged, without them being damaged twice', () => {
        const damaged: number[] = [];
        const { pool } = createPool(5, new TestRandom(), {
            cardDamaged: (card) => {
                damaged.push(card.id);
                if (isVolatile(card)) {
                    pool.damageMatching(isVolatile);
                }
            },
        });

        pool.damageMatching(isVolatile);

        expect(damaged).toEqual([1, 3, 5]);
        expect(idsIn(pool, 'damaged')).toEqual([1, 3, 5]);
        expectConsistent(pool);
    });

    it('can take a card out of its slot as it\'s damaged, as a weapon is', () => {
        const { cards, pool } = createPool(3, new TestRandom(), { cardDamaged: card => pool.markUnslotted(card) });
        pool.markSlotted(cards[0]);

        pool.damage(3);
        pool.repair(3);

        expect(damageAll(pool)).toEqual([2, 3, 1]);
    });

    it('can damage or repair other cards as one is repaired', () => {
        const { pool } = createPool(5, new TestRandom(), {
            cardRepaired: (card) => {
                if (card.id === 1) {
                    pool.damage(1);
                } else if (card.id === 2) {
                    pool.repair(1);
                }
            },
        });
        pool.damage(4);

        // Card 1 has card 5 damaged. Then card 2 has card 3 repaired too, leaving 4 and 5.
        expect(pool.repairFully(2)).toBe(2);

        expect(idsIn(pool, 'working')).toEqual([1, 2]);
        expect(idsIn(pool, 'stabilised')).toEqual([3]);
        expect(idsIn(pool, 'damaged')).toEqual([4, 5]);
        expectConsistent(pool);
    });
});

it('CardPool has each of its cards in exactly one condition, and the slotted ones last, whatever happens to them', () => {
    for (let seed = 1; seed <= 30; seed++) {
        const choose = seededRandom(seed);
        const inSlots = new Set<CardState>();
        const damaged: CardState[] = [];
        const { cards, pool } = createPool(4 + choose.getInt(8), seededRandom(seed + 1000), {
            // Some cards do things as they're damaged and repaired: damage each other, leave their slot, or damage or repair whatever's next.
            cardDamaged: (card) => {
                damaged.push(card);
                if (card.id % 4 === 0) {
                    pool.damageMatching(other => other.id % 4 === 0);
                } else if (card.id % 4 === 1) {
                    pool.markUnslotted(card);
                    inSlots.delete(card);
                }
            },
            cardRepaired: (card) => {
                if (card.id % 6 === 2) {
                    pool.damage(1);
                } else if (card.id % 6 === 3) {
                    pool.repair(1);
                }
            },
        });
        let nextId = cards.length + 1;
        const pick = () => choose.pick([...pool.cards]);

        const actions = [
            () => pool.damage(1 + choose.getInt(4)),
            () => pool.repair(1 + choose.getInt(4)),
            () => pool.repairFully(choose.getInt(4)),
            () => pool.moveDamage(pick(), pick()),
            () => {
                const card = pick();
                pool.markSlotted(card);
                inSlots.add(card);
            },
            () => {
                const card = pick();
                pool.markUnslotted(card);
                inSlots.delete(card);
            },
            () => pool.add(new CardState(nextId++, 'laserArray')),
            () => {
                const card = pick();
                if (pool.maxHealth > 2) {
                    pool.remove(card);
                    inSlots.delete(card);
                }
            },
            () => pool.matchOrder([...pool.cards].filter(() => choose.getBoolean(0.7)).reverse()),
            () => {
                pool.markAllUnslotted();
                inSlots.clear();
                pool.stabiliseAll();
            },
            () => choose.getInt(4) === 0 && pool.renew(),
        ];

        for (let step = 0; step < 60; step++) {
            choose.pick(actions)();
            expectConsistent(pool);

            // The next card to be damaged is only one that's in a slot if every working card is.
            const onlySlottedLeft = [...pool.cards].every(card => !pool.isWorking(card) || inSlots.has(card));
            const slottedBefore = new Set(inSlots);
            damaged.length = 0;
            pool.damage(1);
            if (damaged.length > 0) {
                expect(slottedBefore.has(damaged[0])).toBe(onlySlottedLeft);
            }
            expectConsistent(pool);
        }
    }
});
