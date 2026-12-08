import type { LayerId } from '../types/Score';

/** Something the main menu's music does, some seconds after it starts, standing in for a ship. */
export interface MenuEvent {
    readonly at: number;
    readonly power?: { readonly [K in LayerId]?: number };
    readonly stage?: number;
    readonly cards?: readonly LayerId[];
}

/**
 * The main menu and lobby's music ramps up over two minutes, as if a ship were powering up, then holds there.
 * The build-up (calm 3, two leaders) keeps it in the background throughout.
 */
export const menuRamp: readonly MenuEvent[] = [
    { at: 0, stage: 0, power: { reactor: 1, helm: 1, tactical: 1, science: 1, engineer: 1, hull: 1 } },
    { at: 15, power: { reactor: 2, science: 2 } },
    { at: 30, stage: 1, power: { engineer: 2, hull: 2 } },
    { at: 45, power: { helm: 3 }, cards: ['helm'] },
    { at: 60, stage: 2, power: { science: 3, reactor: 3 } },
    { at: 80, power: { engineer: 3, tactical: 2 }, cards: ['science'] },
    { at: 100, stage: 3, power: { hull: 3 } },
    { at: 120, power: { helm: 4 }, cards: ['engineer'] },
];

/** Once it's ramped up, it wanders between the middle stages, and a crew layer plays a flourish now and then. */
export const menuHold = {
    from: 120,
    /** Seconds between flourishes. */
    cardEvery: 25,
    /** Seconds on each stage, and the stages it goes round. */
    stageEvery: 50,
    stages: [3, 2, 1, 2],
    cards: ['tactical', 'helm', 'science', 'engineer'] as readonly LayerId[],
};

/** What the menu's music does after one time, up to and including another, in seconds: the events of the ramp, then the hold's changes. */
export function menuEventsBetween(from: number, to: number): MenuEvent[] {
    const events = menuRamp.filter(event => event.at > from && event.at <= to);
    for (let time = Math.floor(from) + 1; time <= to; time++) {
        const held = time - menuHold.from;
        if (held <= 0) {
            continue;
        }
        if (held % menuHold.cardEvery === 0) {
            events.push({ at: time, cards: [menuHold.cards[(held / menuHold.cardEvery) % menuHold.cards.length]] });
        }
        if (held % menuHold.stageEvery === 0) {
            events.push({ at: time, stage: menuHold.stages[(held / menuHold.stageEvery) % menuHold.stages.length] });
        }
    }

    return events;
}
