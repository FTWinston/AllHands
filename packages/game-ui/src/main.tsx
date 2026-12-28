import { Button } from 'common-ui/components/Button';
import { ErrorBoundary } from 'common-ui/components/ErrorBoundary';
import { registerUiContent } from 'common-ui/content/registerUiContent';
import { uiContent } from 'content/content.ui';
import { StrictMode } from 'react';
import ReactDOM from 'react-dom/client';

import { GameUI } from './components/GameUI';
import { registerGameMusic } from './features/music/scores/music';

import type { ClientConfig } from 'common-data/types/ClientConfig';
import type { ResolutionControls } from 'common-data/types/ResolutionState';
import type { SavedRunInfo } from 'common-data/types/SavedRunInfo';
import type { ServerAddress } from 'common-data/types/ServerAddress';
import type { ServerConfig } from 'common-data/types/ServerConfig';

import 'common-ui/baseline';

declare global {
    interface Window {
        electronAPI: {
            getClientConfig: () => Promise<ClientConfig>;
            startServer: (configOverride?: Partial<ServerConfig>) => Promise<ServerAddress>;
            stopServer: () => Promise<void>;
            /** What there is to continue, or null if there's nothing saved. */
            getSavedRun: () => Promise<SavedRunInfo | null>;
            quit: () => Promise<void>;
            /** Missing where there's no app around the page, such as in the smoke test. */
            resolution?: ResolutionControls;
        };
    }
}

registerUiContent(uiContent);
registerGameMusic();

const reloadSuggestion = (
    <>
        <p>Reload to get back to the main menu.</p>
        <Button onClick={() => window.location.reload()}>Reload</Button>
    </>
);

ReactDOM.createRoot(document.getElementById('root') as HTMLElement).render(
    <StrictMode>
        <ErrorBoundary suggestion={reloadSuggestion}>
            <GameUI />
        </ErrorBoundary>
    </StrictMode>
);
