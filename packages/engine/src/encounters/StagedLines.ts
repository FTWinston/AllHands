/** Something said once a measure of how things are going gets to this value. */
export type StagedLine = readonly [value: number, line: string];

/**
 * What's said as things get steadily worse, one line for each stage: a ship's shields failing, or a thief getting away.
 * Each is only said once. If several stages go by at once only the last is said, as that's all the crew needs to know.
 */
export class StagedLines {
    private said = 0;

    /** The stages are in the order they're reached: lowest value first if it's rising, or highest first if it's falling. */
    constructor(private readonly stages: readonly StagedLine[], private readonly direction: 'rising' | 'falling') {}

    /** What there is to say now that it's got to this value, or null if that's nothing new. */
    next(value: number): string | null {
        let line: string | null = null;

        while (this.said < this.stages.length && this.hasReached(value, this.stages[this.said][0])) {
            line = this.stages[this.said][1];
            this.said++;
        }

        return line;
    }

    private hasReached(value: number, stage: number): boolean {
        return this.direction === 'rising' ? value >= stage : value <= stage;
    }

    /** Starts again from the first stage, for when another ship takes the place of the one it was about. */
    reset(): void {
        this.said = 0;
    }
}
