import { ComponentProps } from 'react';
import { EngineerDisplay } from 'src/features/engineer/components/EngineerDisplay';
import { UI as EngineerUI } from 'src/features/engineer/components/EngineerDisplay.stories';
import { expect, userEvent, waitFor, within } from 'storybook/test';
import { resetPinchZoom, setPinchZoom } from '../utils/pinchZoomSetting';
import { PinchZoom as Component } from './PinchZoom';
import type { Meta, StoryObj } from '@storybook/react-vite';

/** Acts as if the page had been pinched to this scale, as a story can't really pinch it. */
const zoomTo = (scale: number) => {
    Object.defineProperty(window.visualViewport, 'scale', { value: scale, configurable: true });
    window.visualViewport?.dispatchEvent(new Event('resize'));
};

const isBlocked = () => document.documentElement.hasAttribute('data-no-pinch-zoom');

const meta: Meta<typeof Component> = {
    title: 'player-ui/Pinch Zoom',
    component: Component,
    parameters: {
        layout: 'fullscreen',
    },
    render: () => (
        <>
            <EngineerDisplay {...EngineerUI.args as ComponentProps<typeof EngineerDisplay>} />
            <Component />
        </>
    ),
    // Starts as a phone does that has never been zoomed.
    beforeEach: () => {
        const { matchMedia } = window;
        window.matchMedia = query => query === '(pointer: coarse)' ? { ...matchMedia.call(window, query), matches: true } : matchMedia.call(window, query);
        resetPinchZoom();

        return () => {
            window.matchMedia = matchMedia;
            // Uncovers the real one.
            Reflect.deleteProperty(window.visualViewport!, 'scale');
            resetPinchZoom();
        };
    },
};

export default meta;
type Story = StoryObj<typeof meta>;

/** Offers to turn zooming off, but only once the page has been zoomed in and back out. */
export const Notice: Story = {
    play: async ({ canvasElement }) => {
        const page = within(canvasElement.ownerDocument.body);
        const queryNotice = () => page.queryByRole('region', { name: 'Pinch to zoom' });

        // Too little to notice.
        zoomTo(1.05);
        zoomTo(1);
        await expect(queryNotice()).toBeNull();

        zoomTo(2);
        await expect(queryNotice()).toBeNull();

        zoomTo(1);
        await waitFor(() => expect(queryNotice()).toBeInTheDocument());
        await expect(isBlocked()).toBe(false);
    },
};

/** Turning it off from the notice stops it straight away, and moves the keyboard on to the hand. */
export const TurnedOff: Story = {
    play: async (context) => {
        await Notice.play!(context);
        const page = within(context.canvasElement.ownerDocument.body);
        await userEvent.click(page.getByRole('button', { name: 'Turn off zoom' }));
        await waitFor(() => expect(isBlocked()).toBe(true));
        await expect(getComputedStyle(document.documentElement).touchAction).toBe('pan-x pan-y');
        await expect(page.queryByRole('region', { name: 'Pinch to zoom' })).toBeNull();
        await expect(page.getByRole('group', { name: 'Hand' })).toHaveFocus();
    },
};

/** Someone who keeps it isn't asked again. */
export const Kept: Story = {
    play: async (context) => {
        await Notice.play!(context);
        const page = within(context.canvasElement.ownerDocument.body);
        await userEvent.click(page.getByRole('button', { name: 'Keep it' }));
        zoomTo(2);
        zoomTo(1);
        await new Promise(resolve => setTimeout(resolve, 100));
        await expect(page.queryByRole('region', { name: 'Pinch to zoom' })).toBeNull();
        await expect(isBlocked()).toBe(false);
    },
};

/** Turning it off while zoomed in waits until it's been zoomed back out, as otherwise there'd be no way to. */
export const TurnedOffWhileZoomedIn: Story = {
    play: async () => {
        zoomTo(2);
        setPinchZoom(false);
        await new Promise(resolve => setTimeout(resolve, 100));
        await expect(isBlocked()).toBe(false);

        zoomTo(1);
        await waitFor(() => expect(isBlocked()).toBe(true));
    },
};
