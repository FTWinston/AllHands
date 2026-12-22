import type { Preview } from '@storybook/react-vite';
import { uiContent } from '../content/content.ui';
import { registerUiContent } from '../packages/common-ui/src/content/registerUiContent';
import { TimeProviderContext } from '../packages/common-ui/src/contexts/TimeProviderContext';
import '../packages/common-ui/src/baseline';
import '../packages/player-ui/src/frame.css';
import './preview.css';

registerUiContent(uiContent);

const timeProvider = { getServerTime: () => Date.now() };

const preview: Preview = {
    parameters: {
        controls: {
            matchers: {
                color: /(background|color)$/i,
                date: /Date$/i,
            },
        },

        a11y: {
            // 'todo' - show a11y violations in the test UI only
            // 'error' - fail CI on a11y violations
            // 'off' - skip a11y checks entirely
            test: 'todo',
        },
    },

    decorators: [
        // Player screens are confined to an upright frame, as they are in player-ui's index.html. A docs page isn't, as it's many stories together.
        (Story, { title, viewMode }) => {
            document.documentElement.classList.toggle('player-frame', viewMode === 'story' && title.startsWith('player-ui/'));

            return <Story />;
        },
        Story => (
            <TimeProviderContext.Provider value={timeProvider}>
                <Story />
            </TimeProviderContext.Provider>
        ),
    ],
};

export default preview;
