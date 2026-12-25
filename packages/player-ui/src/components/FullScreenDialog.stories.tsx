import { Button } from 'common-ui/components/Button';
import { Dialog } from 'common-ui/components/Dialog';
import { useState } from 'react';
import { useInertBehind } from 'src/hooks/useInertBehind';
import { PauseContext } from 'src/hooks/usePaused';
import { expect, fn, userEvent, waitFor, within } from 'storybook/test';
import { FullScreenDialog as Component } from './FullScreenDialog';
import { PausedBar } from './PausedBar';
import type { Meta, StoryObj } from '@storybook/react-vite';

const meta = {
    title: 'player-ui/Full Screen Dialog',
    component: Component,
    parameters: {
        layout: 'fullscreen',
    },
    args: {
        title: 'Full screen',
        isOpen: true,
        setOpen: fn(),
        children: Array.from({ length: 40 }, (_, index) => <p key={index}>{`Scrolling content line ${index + 1}`}</p>),
    },
    render: (args) => {
        const [isOpen, setOpen] = useState(args.isOpen);

        return (
            <>
                <Button onClick={() => setOpen(true)}>Open</Button>

                <Component
                    {...args}
                    isOpen={isOpen}
                    setOpen={(open) => {
                        setOpen(open);
                        args.setOpen(open);
                    }}
                />
            </>
        );
    },
} satisfies Meta<typeof Component>;

export default meta;
type Story = StoryObj<typeof meta>;

export const FullScreenDialog: Story = {};

const press = fn();

/** Covers the screen, like the prompts do, and can open while a full-screen dialog is. */
const Cover = () => {
    const [cover, setCover] = useState<HTMLElement | null>(null);
    useInertBehind(cover);
    return <div ref={setCover} style={{ position: 'fixed', insetInline: 0, top: '40%', zIndex: 30 }}><Button>Answer</Button></div>;
};

/** Nothing behind it can be used, apart from the crew header and what resumes a paused game. What opens over it can be. */
export const WhatStaysUsable: Story = {
    render: (args) => {
        const [isOpen, setOpen] = useState(false);
        const [isConfirming, setConfirming] = useState(false);
        const [isCovered, setCovered] = useState(false);

        return (
            <PauseContext.Provider value={{ canAct: false, resume: press }}>
                <header data-crew-header>
                    <Button onClick={() => setCovered(!isCovered)}>In the header</Button>
                    <Button onClick={() => setOpen(false)}>Close from the header</Button>
                </header>
                <main>
                    <Button onClick={() => setOpen(true)}>Behind</Button>
                    <div inert><Button>Never usable</Button></div>
                </main>
                <PausedBar />
                {isCovered && <Cover />}

                <Component {...args} isOpen={isOpen} setOpen={setOpen}>
                    <Button onClick={() => setConfirming(true)}>Inside</Button>
                    <Dialog title="Over it" prompt="Opened from the dialog" isOpen={isConfirming} setOpen={setConfirming}>
                        <Button onClick={() => setConfirming(false)}>Done</Button>
                    </Dialog>
                </Component>
            </PauseContext.Provider>
        );
    },
    play: async ({ canvasElement }) => {
        const page = within(canvasElement.ownerDocument.body);
        const isUsable = (name: string) => !page.getByText(name).closest('[inert]');
        const behind = page.getByRole('button', { name: 'Behind' });

        // Closing it goes back to what opened it, which has to be usable again by then.
        await userEvent.click(behind);
        await waitFor(() => expect(isUsable('Behind')).toBe(false));
        await waitFor(() => expect(page.getByRole('dialog').contains(document.activeElement)).toBe(true));
        await userEvent.keyboard('{Escape}');
        await waitFor(() => expect(behind).toHaveFocus());
        await expect(isUsable('Never usable')).toBe(false);

        await userEvent.click(behind);
        await waitFor(() => expect(isUsable('Behind')).toBe(false));
        await expect(['In the header', 'Inside', 'Resume'].every(isUsable)).toBe(true);

        // Focus goes round what can be used, never reaching what's behind.
        const reached = new Set<string | null>();
        for (let i = 0; i < 12; i++) {
            await userEvent.tab();
            reached.add(document.activeElement!.textContent);
        }
        await expect(reached.has('Inside')).toBe(true);
        await expect(reached.has('Behind')).toBe(false);

        await userEvent.click(page.getByRole('button', { name: 'Resume' }));
        await expect(press).toHaveBeenCalledTimes(1);

        await userEvent.click(page.getByRole('button', { name: 'Inside' }));
        await userEvent.click(await page.findByRole('button', { name: 'Done' }));
        await waitFor(() => expect(page.queryByText('Over it')).toBeNull());

        // Something else covering the screen keeps the rest of it inert, whichever of them closes first.
        await userEvent.click(page.getByRole('button', { name: 'In the header' }));
        await expect(['In the header', 'Inside', 'Behind'].some(isUsable)).toBe(false);
        await expect(['Answer', 'Resume'].every(isUsable)).toBe(true);
        page.getByText('In the header').click();
        await waitFor(() => expect(isUsable('In the header')).toBe(true));
        await expect(isUsable('Behind')).toBe(false);

        await userEvent.keyboard('{Escape}');
        await waitFor(() => expect(isUsable('Behind')).toBe(true));
    },
};
