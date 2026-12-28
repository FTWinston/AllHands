/**
 * Whether a content file, given by its path, is only for the full game, so must never be in the demo:
 * anything in a folder called `full`, every sector but the first, ship drawings that nothing uses yet, and the full game's manifests.
 * `eslint.content.js` stops the demo's content from importing any of these, and a demo build fails if it comes across one (see `edition.mjs`).
 */
export function isFullOnly(file: string): boolean {
    return /(^|\/)content\/((.*\/)?full\/|sectors\/(?!sector1\/)|general\/appearances\/|content\.(shared|engine|ui)\.ts$)/.test(file.replaceAll('\\', '/'));
}
