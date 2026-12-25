import type { Preview } from '@storybook/react-vite';
import { expect, within } from 'storybook/test';
import { uiContent } from '../content/content.ui';
import { registerUiContent } from '../packages/common-ui/src/content/registerUiContent';
import { TimeProviderContext } from '../packages/common-ui/src/contexts/TimeProviderContext';
import { registerGameMusic } from '../packages/game-ui/src/features/music/scores/music';
import '../packages/common-ui/src/baseline';
import { RotatePrompt } from '../packages/player-ui/src/components/RotatePrompt';
import '../packages/player-ui/src/frame.css';
import './preview.css';

registerUiContent(uiContent);
registerGameMusic();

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

    // Every button left on screen needs a name that says what it does to someone who can't see it, not just a number or a symbol.
    afterEach: async ({ canvasElement }) => {
        for (const button of within(canvasElement.ownerDocument.body).queryAllByRole('button')) {
            await expect(button).toHaveAccessibleName(expect.stringMatching(/[a-z]{2}/i));
        }
    },

    decorators: [
        // Player screens are confined to an upright frame, and covered while a phone is on its side, as they are in player-ui's index.html. A docs page isn't, as it's many stories together.
        (Story, { title, viewMode }) => {
            const isPlayerScreen = viewMode === 'story' && title.startsWith('player-ui/');
            document.documentElement.classList.toggle('player-frame', isPlayerScreen);

            return (
                <>
                    <Story />
                    {isPlayerScreen && <RotatePrompt />}
                </>
            );
        },
        Story => (
            <TimeProviderContext.Provider value={timeProvider}>
                <Story />
            </TimeProviderContext.Provider>
        ),
    ],
};

export default preview;
