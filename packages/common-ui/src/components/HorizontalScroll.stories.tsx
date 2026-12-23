import { expect, userEvent, waitFor, within } from 'storybook/test';
import { HorizontalScroll as Component } from './HorizontalScroll';
import type { Meta, StoryObj } from '@storybook/react-vite';

const meta = {
    title: 'common-ui/components/HorizontalScroll',
    component: Component,
} satisfies Meta<typeof Component>;

export default meta;
type Story = StoryObj<typeof meta>;

export const HorizontalScroll: Story = {
    args: {
        contentRender: <ul />,
        children: (
            <>
                {Array.from({ length: 20 }).map((_, i) => (
                    <li key={i}>
                        Item
                        {' '}
                        {i + 1}
                    </li>
                ))}
            </>
        ),
    },
};

/** Named, and with buttons at the sides to step between what's in it, as the target lists have. */
export const Stepping: Story = {
    args: {
        contentRender: <ul />,
        snap: true,
        ariaLabel: 'Targets',
        itemName: 'target',
        children: Array.from({ length: 3 }, (_, i) => (
            <li key={i} style={{ width: 'calc(100vw - 2em)', height: '12em', flexShrink: 0, scrollSnapAlign: 'center', textAlign: 'center', background: 'var(--panel)' }}>
                {`Target ${i + 1}`}
            </li>
        )),
    },
    play: async ({ canvasElement }) => {
        const canvas = within(canvasElement);
        const scrolled = canvas.getByRole('group', { name: 'Targets' });
        const waitForTarget = (index: number) => waitFor(
            () => expect(Math.abs(canvas.getAllByRole('listitem')[index].getBoundingClientRect().left - scrolled.getBoundingClientRect().left - 16)).toBeLessThan(2),
            { timeout: 3000 }
        );

        // It's still a list, and there's nothing before the first target to go back to.
        await expect(canvas.getByRole('list')).toBeVisible();
        await expect(canvas.queryByRole('button', { name: 'Previous target' })).toBeNull();

        await userEvent.click(await canvas.findByRole('button', { name: 'Next target' }));
        await waitForTarget(1);
        await userEvent.click(await canvas.findByRole('button', { name: 'Previous target' }));
        await waitForTarget(0);

        // Pressing it again before it's got there goes on to the one after. The button goes at the end, so the keyboard is left on the list.
        await new Promise(resolve => setTimeout(resolve, 600));
        canvas.getByRole('button', { name: 'Next target' }).focus();
        await userEvent.keyboard('{Enter}{Enter}');
        await waitForTarget(2);
        await waitFor(() => expect(canvas.queryByRole('button', { name: 'Next target' })).toBeNull());
        await expect(scrolled).toHaveFocus();
    },
};
