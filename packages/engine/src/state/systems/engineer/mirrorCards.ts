import { ArraySchema, MapSchema } from '@colyseus/schema';
import { CardState } from 'src/state/CardState';

/**
 * Update `target` to hold copies of the cards in `source`, in the same order, with the same modifiers and extra traits.
 * Existing copies are kept and updated in place where possible, so that only actual changes are synced to clients.
 */
export function mirrorCards(source: ArraySchema<CardState>, target: ArraySchema<CardState>) {
    // Remove copies of cards that have left the source. Going backwards keeps the remaining indexes valid.
    const sourceIds = new Set(source.map(card => card.id));
    for (let i = target.length - 1; i >= 0; i--) {
        if (!sourceIds.has(target[i].id)) {
            target.splice(i, 1);
        }
    }

    const copies = new Map(target.map(copy => [copy.id, copy]));
    const order = source.map((card) => {
        const copy = copies.get(card.id);
        if (!copy) {
            return card.cloneCard();
        }

        mirrorMap(card.modifiers, copy.modifiers);
        mirrorMap(card.extraTraits, copy.extraTraits);
        return copy;
    });

    // Cards that are only new at the end can just be added there.
    if (target.every((copy, index) => copy === order[index])) {
        if (order.length > target.length) {
            target.push(...order.slice(target.length));
        }
        return;
    }

    // Otherwise a card has been put in or moved, such as to the top. Splicing one into an ArraySchema that's behind a @view isn't synced to clients correctly, so refill it instead.
    // Once we use a version with https://github.com/colyseus/schema/pull/270 in it, this can splice it in.
    target.clear();
    target.push(...order);
}

function mirrorMap<V, K extends string>(source: MapSchema<V, K>, target: MapSchema<V, K>) {
    for (const key of [...target.keys()]) {
        if (!source.has(key)) {
            target.delete(key);
        }
    }

    for (const [key, value] of source) {
        if (target.get(key) !== value) {
            target.set(key, value);
        }
    }
}
