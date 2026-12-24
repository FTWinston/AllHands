/**
 * How fast the game's clock runs at each difficulty, easiest first, compared with what everything is tuned for.
 * That's all that difficulty changes: slower gives the crew longer to talk, decide and play cards. Any faster than this, and it'd be more a test of thumbs.
 */
export const difficultySpeeds = {
    easiest: 0.2,
    veryEasy: 0.4,
    easy: 0.6,
    fairlyEasy: 0.8,
    normal: 1,
    hard: 1.2,
    veryHard: 1.4,
} as const;

export type GameDifficulty = keyof typeof difficultySpeeds;

export const gameDifficulties = Object.keys(difficultySpeeds) as readonly GameDifficulty[];

export const easierDifficulty = (a: GameDifficulty, b: GameDifficulty) => difficultySpeeds[a] < difficultySpeeds[b] ? a : b;

export const isGameDifficulty = (value: unknown): value is GameDifficulty => (gameDifficulties as readonly unknown[]).includes(value);
