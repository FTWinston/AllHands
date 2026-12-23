/** The commit that the engine was built from, with a `+` on the end if there were changes on top of it. Fixed by the build (see build.mjs), so unknown in tests. */
export const buildCommit = process.env.BUILD_COMMIT ?? 'unknown';

/** Identifies the content that the engine was built with: the same for any two builds whose cards, effects, ships and encounters are the same. */
export const contentHash = process.env.CONTENT_HASH ?? 'unknown';
