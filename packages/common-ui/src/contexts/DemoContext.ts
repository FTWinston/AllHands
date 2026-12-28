import { createContext } from 'react';

/**
 * Whether this is the demo, for whatever the screens say differently in it. What the demo has in it is up to its content instead (see `content/README.md`).
 * It's set by the build (see `vite.config.base.ts`), so nothing has to provide it, but stories can, to show what the demo would.
 */
export const DemoContext = createContext(import.meta.env.DEMO === true);
