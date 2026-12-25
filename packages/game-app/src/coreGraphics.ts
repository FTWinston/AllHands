import koffi from 'koffi';
import { chooseScales, isSameResolution, type DisplayMode, type ScaledMode } from './displayModes';

// Electron can only read a display's resolution, so this asks macOS itself. Each display is known by its number, which Electron's ids are too.
const coreGraphics = koffi.load('/System/Library/Frameworks/CoreGraphics.framework/CoreGraphics');
const coreFoundation = koffi.load('/System/Library/Frameworks/CoreFoundation.framework/CoreFoundation');

/** Something that belongs to macOS. Whatever we're given by a function with Copy or Create in its name has to be released. */
type Reference = number | bigint;

const copyAllDisplayModes = coreGraphics.func('uintptr_t CGDisplayCopyAllDisplayModes(uint32 display, uintptr_t options)');
const copyDisplayMode = coreGraphics.func('uintptr_t CGDisplayCopyDisplayMode(uint32 display)');
const setDisplayMode = coreGraphics.func('int32 CGDisplaySetDisplayMode(uint32 display, uintptr_t mode, uintptr_t options)');
const getPixelWidth = coreGraphics.func('size_t CGDisplayModeGetPixelWidth(uintptr_t mode)');
const getPixelHeight = coreGraphics.func('size_t CGDisplayModeGetPixelHeight(uintptr_t mode)');
const getPointWidth = coreGraphics.func('size_t CGDisplayModeGetWidth(uintptr_t mode)');
const getPointHeight = coreGraphics.func('size_t CGDisplayModeGetHeight(uintptr_t mode)');
const getRefreshRate = coreGraphics.func('double CGDisplayModeGetRefreshRate(uintptr_t mode)');
const isUsableForDesktop = coreGraphics.func('bool CGDisplayModeIsUsableForDesktopGUI(uintptr_t mode)');

const createDictionary = coreFoundation.func('uintptr_t CFDictionaryCreate(uintptr_t allocator, const uintptr_t *keys, const uintptr_t *values, intptr_t count, uintptr_t keyCallbacks, uintptr_t valueCallbacks)');
const getCount = coreFoundation.func('intptr_t CFArrayGetCount(uintptr_t array)');
const getItem = coreFoundation.func('uintptr_t CFArrayGetValueAtIndex(uintptr_t array, intptr_t index)');
const release = coreFoundation.func('void CFRelease(uintptr_t reference)');

const succeeded = 0; // kCGErrorSuccess

const readConstant = (library: typeof coreGraphics, name: string): Reference => koffi.decode(library.symbol(name), 'uintptr_t');

/** Has macOS list every mode, as it otherwise leaves out those that differ only in their scale. */
const includingEveryScale: Reference = createDictionary(
    0,
    [readConstant(coreGraphics, 'kCGDisplayShowDuplicateLowResolutionModes')],
    [readConstant(coreFoundation, 'kCFBooleanTrue')],
    1,
    coreFoundation.symbol('kCFTypeDictionaryKeyCallBacks'),
    coreFoundation.symbol('kCFTypeDictionaryValueCallBacks')
);

const toMode = (reference: Reference): ScaledMode => ({
    width: Number(getPixelWidth(reference)),
    height: Number(getPixelHeight(reference)),
    pointWidth: Number(getPointWidth(reference)),
    pointHeight: Number(getPointHeight(reference)),
    refreshRate: getRefreshRate(reference),
});

/** Gives a function every mode that's worth using, which are only there until it returns. There are none if the display has been unplugged. */
function withModes<T>(display: string, act: (modes: (ScaledMode & { reference: Reference })[]) => T): T {
    const array: Reference = copyAllDisplayModes(Number(display), includingEveryScale);
    if (!array) {
        return act([]);
    }

    try {
        const references: Reference[] = Array.from({ length: Number(getCount(array)) }, (_, index) => getItem(array, index));
        return act(chooseScales(references
            .filter(reference => isUsableForDesktop(reference))
            .map(reference => ({ ...toMode(reference), reference }))
        ));
    } finally {
        release(array);
    }
}

function copyCurrentMode(display: string): Reference {
    const reference: Reference = copyDisplayMode(Number(display));
    if (!reference) {
        throw new Error(`macOS couldn't say what display ${display} is using`);
    }
    return reference;
}

/** What a display is using now, whether or not that's been changed. */
export function getCurrentMode(display: string): ScaledMode {
    const reference = copyCurrentMode(display);
    try {
        return toMode(reference);
    } finally {
        release(reference);
    }
}

export const getModes = (display: string): DisplayMode[] => withModes(display, modes => modes.map(({ width, height, refreshRate }) => ({ width, height, refreshRate })));

/** How each display that this process has changed was before that, as macOS only says what it has now. */
const desktopModes = new Map<string, Reference>();

/**
 * Changes a display, or with null, puts it back to how it was. Returns whether that worked. macOS puts it back by itself when the process that changed it ends.
 * This mustn't be called by a process that has windows. macOS resizes those before this returns, and Electron crashes on being told of that while it's still waiting here.
 */
export function setMode(display: string, mode: DisplayMode | null): boolean {
    if (!mode) {
        const desktopMode = desktopModes.get(display);
        if (!desktopMode) {
            return true;
        }
        desktopModes.delete(display);
        const result = setDisplayMode(Number(display), desktopMode, 0);
        release(desktopMode);
        return result === succeeded;
    }

    return withModes(display, (modes) => {
        const wanted = modes.find(other => isSameResolution(other, mode) && other.refreshRate === mode.refreshRate);
        if (!wanted) {
            return false;
        }

        const before = copyCurrentMode(display);
        const worked = setDisplayMode(Number(display), wanted.reference, 0) === succeeded;
        if (worked && !desktopModes.has(display)) {
            desktopModes.set(display, before);
        } else {
            release(before);
        }
        return worked;
    });
}
