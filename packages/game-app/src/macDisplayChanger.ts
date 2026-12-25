import { setMode } from './coreGraphics';
import type { DisplayMode } from './displayModes';

/** Asks for a display to be changed, or with null, put back to how it was. */
export type DisplayChange = { display: string; mode: DisplayMode | null };

/** Answers each change, in the order they were asked for. */
export type DisplayChangeResult = DisplayChange & { worked: boolean };

// This is run by macDisplays.ts as a process of its own, which ends when the game does.
process.parentPort.on('message', ({ data }: { data: DisplayChange }) => {
    let worked = false;
    try {
        worked = setMode(data.display, data.mode);
    } catch (error) {
        // Such as if the display has been unplugged.
        console.error(error);
    }
    process.parentPort.postMessage({ ...data, worked } satisfies DisplayChangeResult);
});
