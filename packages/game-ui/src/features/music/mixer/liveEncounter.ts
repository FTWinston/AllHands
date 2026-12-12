import type { TimelineEvent } from './mixerState';

/**
 * A scripted encounter, a little under three minutes long: the game inputs it would give the music, in order, from calm to a hard-won fight.
 * The power levels and damage mimic what systems do in a real encounter: crews power up what they need, cards get played, hits land and wear systems down.
 */
export const liveEncounter: readonly TimelineEvent[] = [
    {
        at: 0,
        says: 'Warp in: everything at low power.',
        stage: 0,
        power: { reactor: 2, helm: 1, tactical: 1, science: 2, engineer: 2, hull: 1 },
        damage: { reactor: 0, helm: 0, tactical: 0, science: 0, engineer: 0, hull: 0 },
    },
    { at: 8, says: 'Science scans the area.', cards: ['science'], power: { science: 3 } },
    { at: 16, says: 'Contacts on the scanner. Helm and Tactical power up.', stage: 1, power: { helm: 3, tactical: 3 } },
    { at: 24, says: 'Helm plays an evasive card.', cards: ['helm'] },
    { at: 30, says: 'The enemy opens fire.', shots: true, hits: ['hull'], damage: { hull: 15 } },
    { at: 34, says: 'Tactical returns fire.', stage: 2, power: { tactical: 5 }, shots: true, cards: ['tactical'] },
    { at: 42, says: 'Engineering diverts power to the reactor.', power: { engineer: 4, reactor: 4 }, cards: ['engineer'] },
    { at: 48, says: 'A hit on Tactical.', hits: ['tactical'], damage: { tactical: 25 } },
    { at: 54, says: 'Hull takes another hit.', hits: ['hull'], damage: { hull: 40 }, power: { hull: 4 } },
    { at: 60, says: 'Science raises a deflector.', cards: ['science'], power: { science: 4 } },
    { at: 68, says: 'The fight turns: enemy shields fail.', stage: 3, shots: true, cards: ['tactical'] },
    { at: 74, says: 'The reactor is hit.', hits: ['reactor'], damage: { reactor: 45 } },
    { at: 80, says: 'Engineering is hit hard.', hits: ['engineer'], damage: { engineer: 70 } },
    { at: 86, says: 'Helm pushes the engines.', power: { helm: 5 }, cards: ['helm'] },
    { at: 92, says: 'More hits on the hull.', hits: ['hull'], damage: { hull: 75 } },
    { at: 100, says: 'Last stand: one enemy left.', stage: 4, power: { tactical: 5, science: 5 }, cards: ['tactical', 'science'] },
    { at: 108, says: 'Shots exchanged.', shots: true, hits: ['science'], damage: { science: 55 } },
    { at: 114, says: 'The game is paused.', paused: true },
    { at: 120, says: 'The game resumes.', paused: false },
    { at: 126, says: 'Engineering patches up the reactor.', damage: { reactor: 20 }, cards: ['engineer'] },
    { at: 134, says: 'The last enemy is destroyed.', shots: true, cards: ['tactical'] },
    { at: 140, says: 'Victory: the encounter ends.', end: 'success' },
];
