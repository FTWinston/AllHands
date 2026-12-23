import { CardInstance } from 'common-data/features/cards/types/CardInstance';
import { CardType } from 'common-data/features/cards/utils/cardDefinitions';
import { useState } from 'react';
import { DragCardProvider } from 'src/features/cardui/components/DragCardProvider';
import { setViewport } from 'src/utils/setViewport';
import { MomentumReadout } from 'src/features/helm/components/MomentumReadout';
import { expect, fn, userEvent, waitFor, within } from 'storybook/test';
import { CrewHeader as Component } from './CrewHeader';
import type { Snapshot } from '@colyseus/react';
import type { Meta, StoryObj } from '@storybook/react-vite';

const cardTypes: CardType[] = ['slowAndSteady', 'pivot', 'strafe', 'broadside', 'zigZag', 'sweep', 'burn', 'lockOn'];
const cards: Snapshot<CardInstance>[] = cardTypes.map((type, index) => ({ id: index + 1, type }));

const meta: Meta<typeof Component> = {
    title: 'player-ui/Crew Header',
    component: Component,
    parameters: {
        layout: 'fullscreen',
    },
    args: {
        crew: 'helm',
        onPause: fn(),
        power: 3,
        deckSize: cards.length,
    },
    render: args => (
        <DragCardProvider onCardDropped={fn()}>
            <Component {...args} />
        </DragCardProvider>
    ),
};

export default meta;
type Story = StoryObj<typeof meta>;

/** The deck indicator shows card generation progress, and is a target for discarding cards. */
export const InEncounter: Story = {
    args: {
        cardGeneration: { startTime: Date.now(), endTime: Date.now() + 10000 },
    },
};

/** The menu's items can be told apart by keyboard, and its settings say whether they're on. A phone has no room for the station's name, but it can still be heard. */
export const MenuByKeyboard: Story = {
    play: async ({ canvasElement }) => {
        await setViewport(390, 844);
        const canvas = within(canvasElement);
        const page = within(canvasElement.ownerDocument.body);
        await expect(canvas.getByRole('heading', { level: 1, name: 'helm' })).toBeInTheDocument();

        canvas.getByRole('button', { name: 'Menu' }).focus();
        await userEvent.keyboard('{Enter}');
        const interference = await page.findByRole('menuitemcheckbox', { name: /Damage interference/ });
        const pause = page.getByRole('menuitem', { name: 'Pause game' });
        await expect(interference.offsetHeight).toBeGreaterThanOrEqual(44);

        await userEvent.keyboard('{End}');
        await waitFor(() => expect(pause).toHaveFocus());
        await expect(getComputedStyle(pause).backgroundColor).not.toBe(getComputedStyle(interference).backgroundColor);

        await userEvent.keyboard('{ArrowUp}');
        await waitFor(() => expect(interference).toHaveFocus());
        const wasChecked = interference.getAttribute('aria-checked');
        await userEvent.keyboard('{Enter}');
        await waitFor(() => expect(page.queryByRole('menu')).toBeNull());

        await userEvent.keyboard('{Enter}');
        const reopened = await page.findByRole('menuitemcheckbox', { name: /Damage interference/ });
        await expect(reopened).toHaveAttribute('aria-checked', wasChecked === 'true' ? 'false' : 'true');

        // Put it back, as it's remembered.
        await userEvent.click(reopened);
    },
};

/** The deck indicator is a toggle button for the "my deck" view. Power isn't shown outside an encounter, as no cards are played there. */
export const AtStation: Story = {
    args: {
        power: undefined,
    },
    render: (args) => {
        const [isOpen, setOpen] = useState(false);

        return (
            <Component
                {...args}
                deckView={{
                    cards,
                    isOpen,
                    setOpen,
                    atStation: false,
                    canSell: false,
                    moveCard: fn(),
                    sellCard: fn(),
                }}
            />
        );
    },
    play: async ({ canvasElement, args }) => {
        const canvas = within(canvasElement);
        const page = within(canvasElement.ownerDocument.body);

        // The meta's power of 3 isn't shown.
        await expect(canvas.queryByText('3')).not.toBeInTheDocument();

        const button = canvas.getByRole('button', { name: /My deck/ });
        await expect(button).toHaveAttribute('aria-pressed', 'false');

        await userEvent.click(button);

        await expect(await page.findByRole('heading', { name: 'My deck' })).toBeInTheDocument();
        await expect(page.getByText('#8')).toBeInTheDocument();

        // It stays open, rather than treating the click that opened it as an outside press.
        await new Promise(resolve => setTimeout(resolve, 300));
        await expect(button).toHaveAttribute('aria-pressed', 'true');
        await expect(page.getByRole('dialog')).toBeInTheDocument();

        // The header isn't covered, so its menu can still be used, without closing the deck view.
        await userEvent.click(canvas.getByRole('button', { name: 'Menu' }));
        await userEvent.click(await page.findByRole('menuitem', { name: 'Pause game' }));
        await expect(args.onPause).toHaveBeenCalled();
        await expect(page.getByRole('dialog')).toBeInTheDocument();

        // The same button closes it again, as the deck view has no close button of its own.
        await expect(page.queryByRole('button', { name: 'Close' })).not.toBeInTheDocument();
        await userEvent.click(button);
        await expect(button).toHaveAttribute('aria-pressed', 'false');
    },
};

/** At a station, every crew member sees the ship's antimatter. */
export const Shopping: Story = {
    args: {
        power: undefined,
        antimatter: 40,
    },
    play: async ({ canvasElement }) => {
        const canvas = within(canvasElement);
        await expect(canvas.getByText('40')).toBeInTheDocument();
    },
};

/** The helm adds its Momentum to the indicators, while it has any. The ring around it drains as the ship sits still. */
export const WithMomentum: Story = {
    args: {
        antimatter: 40,
        extraIndicators: <MomentumReadout level={3} fade={{ startTime: Date.now() - 30_000, endTime: Date.now() + 30_000 }} />,
    },
    play: async ({ canvasElement }) => {
        await expect(within(canvasElement).getByRole('button', { name: /Momentum 3 of 5/ })).toBeInTheDocument();
    },
};

/** With none, but a maneuver just ended so following on would gain a level, it's shown green and pulsing, with a ring draining. */
export const FollowOnMomentum: Story = {
    args: {
        extraIndicators: <MomentumReadout level={0} followOn={{ startTime: Date.now(), endTime: Date.now() + 600_000 }} />,
    },
    play: async ({ canvasElement }) => {
        await expect(within(canvasElement).getByRole('button', { name: /follow on now/ })).toBeInTheDocument();
    },
};

/** With no Momentum, and nothing to follow on from, the helm shows nothing extra. */
export const NoMomentum: Story = {
    args: {
        extraIndicators: <MomentumReadout level={0} />,
    },
    play: async ({ canvasElement }) => {
        await expect(within(canvasElement).queryByRole('button', { name: /Momentum/ })).toBeNull();
    },
};

/** On the narrowest phones, its indicators are closer together and have smaller icons, so that they all fit. */
export const WithMomentumOnNarrowPhone: Story = {
    ...WithMomentum,
    play: async ({ canvasElement }) => {
        await setViewport(320, 568);
        const canvas = within(canvasElement);
        const header = canvasElement.querySelector('[data-crew-header]')!.getBoundingClientRect();
        const menu = canvas.getByRole('button', { name: /menu/i }).getBoundingClientRect();
        const momentum = canvas.getByRole('button', { name: /Momentum 3 of 5/ });
        const indicators = momentum.parentElement!.getBoundingClientRect();

        await expect(indicators.left).toBeGreaterThan(menu.right);
        await expect(indicators.right).toBeLessThan(header.right);
    },
};
