import { expect, fn, mocked, screen, userEvent, waitFor, within } from 'storybook/test';

import { SettingsMenu as Component } from './SettingsMenu';

import type { Meta, StoryObj } from '@storybook/react-vite';
import type { Resolution, ResolutionControls, ResolutionState } from 'common-data/types/ResolutionState';

const desktop = { width: 3840, height: 2160 };
const lower = { width: 1920, height: 1080 };

/** Stands in for the app, which is what really changes the display. The real one fails if it's passed anything that can't be copied, such as an event, so stories check what this is passed. */
function createResolutionControls(initial?: Partial<ResolutionState>): ResolutionControls {
    let state: ResolutionState = { desktop, available: [desktop, { width: 2560, height: 1440 }, lower], chosen: null, trial: null, isFullscreen: true, ...initial };
    const listeners = new Set<(state: ResolutionState) => void>();
    const change = (changes: Partial<ResolutionState>) => {
        state = { ...state, ...changes };
        listeners.forEach(listener => listener(state));
    };

    return {
        getState: async () => state,
        onState: (listener) => {
            listeners.add(listener);
            return () => listeners.delete(listener);
        },
        try: fn(async (resolution: Resolution) => {
            change(resolution === desktop ? { chosen: null, trial: null } : { trial: { resolution, endsAt: Date.now() + 15_000 } });
            return true;
        }),
        keep: fn(async () => change({ chosen: state.trial!.resolution, trial: null })),
        undo: fn(async () => change({ trial: null })),
    };
}

const meta = {
    title: 'game-ui/Menus/SettingsMenu',
    component: Component,
    parameters: {
        layout: 'fullscreen',
    },
    // Use `fn` to spy on the onClick arg, which will appear in the actions panel once invoked: https://storybook.js.org/docs/essentials/actions#action-args
    args: {
        back: fn(),
    },
} satisfies Meta<typeof Component>;

export default meta;
type Story = StoryObj<typeof meta>;

export const SettingsMenu: Story = {
    args: {},
    play: async ({ canvas }) => {
        // There's no app here to change it.
        await expect(canvas.queryByRole('button', { name: /^Resolution/ })).toBeNull();
    },
};

type Canvas = ReturnType<typeof within>;

const openResolutions = async (canvas: Canvas) => userEvent.click(await canvas.findByRole('button', { name: /^Resolution/ }));

async function chooseResolution(canvas: Canvas, name: RegExp) {
    await userEvent.click(canvas.getByRole('combobox', { name: 'Resolution' }));
    await userEvent.click(await canvas.findByRole('option', { name }));
}

/** A new resolution is only tried at first, and has to be kept. */
export const ChangingTheResolution: Story = {
    beforeEach: ({ args }) => {
        args.resolutionControls = createResolutionControls();
    },
    play: async ({ args, canvas }) => {
        const { keep, undo } = args.resolutionControls!;

        await expect(await canvas.findByRole('button', { name: /^Resolution/ })).toHaveAccessibleName('Resolution 3840 × 2160');
        await openResolutions(canvas);
        await expect(canvas.getByRole('combobox', { name: 'Resolution' })).toHaveTextContent('3840 × 2160Native');

        await chooseResolution(canvas, /^1920 × 1080/);
        const dialog = await screen.findByRole('dialog', { name: 'Keep this resolution?' });
        await expect(dialog).toHaveAccessibleDescription('It will go back to 3840 × 2160 in 15 seconds.');
        await expect(canvas.getByRole('combobox', { name: 'Resolution', hidden: true })).toHaveTextContent('1920 × 1080');
        await waitFor(() => expect(dialog).toHaveAccessibleDescription('It will go back to 3840 × 2160 in 14 seconds.'), { timeout: 3000 });

        await userEvent.click(within(dialog).getByRole('button', { name: 'Go back' }));
        await expect(mocked(undo).mock.calls).toEqual([[]]);
        await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
        await expect(canvas.getByRole('combobox', { name: 'Resolution' })).toHaveTextContent('3840 × 2160');

        await chooseResolution(canvas, /^1920 × 1080/);
        await userEvent.click(await screen.findByRole('button', { name: 'Keep it' }));
        await expect(mocked(keep).mock.calls).toEqual([[]]);
        await expect(mocked(undo).mock.calls).toEqual([[]]);
        await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());

        // The desktop's own is known to work, so doesn't need keeping.
        await userEvent.click(canvas.getByRole('button', { name: 'Go back' }));
        await expect(canvas.getByRole('button', { name: /^Resolution/ })).toHaveAccessibleName('Resolution 1920 × 1080');
        await openResolutions(canvas);
        await chooseResolution(canvas, /^3840 × 2160/);
        await expect(canvas.getByRole('combobox', { name: 'Resolution' })).toHaveTextContent('3840 × 2160');
        await expect(screen.queryByRole('dialog')).toBeNull();
    },
};

/** Anything other than saying to keep it is taken as not wanting it. */
export const DismissingANewResolution: Story = {
    beforeEach: ({ args }) => {
        args.resolutionControls = createResolutionControls();
    },
    play: async ({ args, canvas }) => {
        await openResolutions(canvas);
        await chooseResolution(canvas, /^2560 × 1440/);
        await screen.findByRole('dialog');
        await userEvent.keyboard('{Escape}');

        await expect(mocked(args.resolutionControls!.undo).mock.calls).toEqual([[]]);
        await expect(args.resolutionControls!.keep).not.toHaveBeenCalled();
        await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
        // Anyone using the keyboard carries on from where they were.
        await waitFor(() => expect(canvas.getByRole('combobox', { name: 'Resolution' })).toHaveFocus());
    },
};

export const TryingAResolution: Story = {
    beforeEach: ({ args }) => {
        args.resolutionControls = createResolutionControls({ trial: { resolution: lower, endsAt: Date.now() + 15_000 } });
    },
    play: async ({ canvas }) => {
        await openResolutions(canvas);
        await screen.findByRole('dialog');
    },
};

/** It says so if the display can't use one after all. */
export const RefusedResolution: Story = {
    beforeEach: ({ args }) => {
        args.resolutionControls = createResolutionControls();
        mocked(args.resolutionControls.try).mockResolvedValue(false);
    },
    play: async ({ canvas }) => {
        await openResolutions(canvas);
        await chooseResolution(canvas, /^1920 × 1080/);

        await expect(await canvas.findByRole('alert')).toHaveTextContent('This display couldn\'t use that resolution, so it hasn\'t changed.');
        await expect(canvas.getByRole('combobox', { name: 'Resolution' })).toHaveTextContent('3840 × 2160');
    },
};

/** The display is left alone while the game's in a window. */
export const ResolutionInAWindow: Story = {
    beforeEach: ({ args }) => {
        args.resolutionControls = createResolutionControls({ isFullscreen: false });
    },
    play: async ({ canvas }) => {
        const setting = await canvas.findByRole('button', { name: 'Resolution Fullscreen only' });
        await expect(setting).toBeDisabled();
    },
};
