/** Why a saved run can't be continued: it's from a version of the game with other cards, encounters or rules, or its file has been spoiled. */
export type SavedRunProblem = 'otherVersion' | 'damaged';

/** What the main menu says of a saved run: which sector it's in, counting from 1, or else why it can't be continued. */
export type SavedRunInfo = { sectorNumber: number } | { problem: SavedRunProblem };
