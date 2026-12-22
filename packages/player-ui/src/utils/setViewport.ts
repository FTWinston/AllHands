/**
 * For stories: resize the browser to the given size, as the test runner can. Storybook itself can't (vitest/browser only loads under the test runner),
 * so there the story is checked at whatever size the window is, rather than failing to render.
 */
export async function setViewport(width: number, height: number): Promise<boolean> {
    try {
        const { page } = await import('vitest/browser');
        await page.viewport(width, height);
        return true;
    } catch {
        // Not under the test runner.
        return false;
    }
}
