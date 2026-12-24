/**
 * The most pixels that space is drawn with, on the viewscreen and behind the menus. A 4K display has over twice as many, which could be too much for weak graphics,
 * so if it's scaled, what's drawn has fewer pixels than the display does, but is still sharper than having one for each CSS pixel.
 */
export const maxCanvasPixels = 2560 * 1440;
