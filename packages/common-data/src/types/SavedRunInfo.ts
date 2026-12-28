/** Why a saved run can't be continued: it's from a version of the game with other cards, encounters or rules, or its file has been spoiled. */
export type SavedRunProblem = 'otherVersion' | 'damaged';

/** What the main menu needs to know of a saved run: why it can't be continued, or null if it can. */
export type SavedRunInfo = { problem: SavedRunProblem | null };
