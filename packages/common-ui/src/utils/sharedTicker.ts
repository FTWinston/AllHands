/** The time between ticks, in milliseconds. */
const tickInterval = 50;

const updates = new Set<() => void>();
let timer: ReturnType<typeof setInterval> | undefined;

/**
 * Calls a function 20 times a second, until the function that this returns is called.
 * Every function given to this is called at once, so that however many of them change the page, it's only laid out and painted once for them all.
 */
export function onSharedTick(update: () => void): () => void {
    updates.add(update);
    timer ??= setInterval(() => updates.forEach(each => each()), tickInterval);

    return () => {
        updates.delete(update);

        if (updates.size === 0) {
            clearInterval(timer);
            timer = undefined;
        }
    };
}
