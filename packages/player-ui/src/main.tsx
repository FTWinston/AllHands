import { Button } from 'common-ui/components/Button';
import { ErrorBoundary } from 'common-ui/components/ErrorBoundary';
import { StrictMode } from 'react';
import ReactDOM from 'react-dom/client';

import { PlayerUI } from './components/PlayerUI';
import { RotatePrompt } from './components/RotatePrompt';
import 'common-ui/baseline';
import './frame.css';

const reloadSuggestion = (
    <>
        <p>Reload to get back to your station.</p>
        <Button onClick={() => window.location.reload()}>Reload</Button>
    </>
);

ReactDOM.createRoot(document.getElementById('root') as HTMLElement).render(
    <StrictMode>
        <ErrorBoundary suggestion={reloadSuggestion}>
            <PlayerUI />
        </ErrorBoundary>
        <RotatePrompt />
    </StrictMode>
);
