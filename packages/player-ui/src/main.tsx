import { ErrorBoundary } from 'common-ui/components/ErrorBoundary';
import { StrictMode } from 'react';
import ReactDOM from 'react-dom/client';

import { PlayerUI } from './components/PlayerUI';
import { RotatePrompt } from './components/RotatePrompt';
import 'common-ui/baseline';
import './frame.css';

ReactDOM.createRoot(document.getElementById('root') as HTMLElement).render(
    <StrictMode>
        <ErrorBoundary>
            <PlayerUI />
        </ErrorBoundary>
        <RotatePrompt />
    </StrictMode>
);
