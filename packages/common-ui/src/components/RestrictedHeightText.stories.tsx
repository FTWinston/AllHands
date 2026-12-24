import { useState } from 'react';
import { expect, userEvent, waitFor, within } from 'storybook/test';
import { RestrictedHeightText } from './RestrictedHeightText';
import type { Meta, StoryObj } from '@storybook/react-vite';

const shortText = 'Short enough to fit.';
const longText = 'Far too long to fit at its full size, so it has to shrink until there is room for all of it. '.repeat(3);

const Example = () => {
    const [text, setText] = useState(longText);
    const [, setRenders] = useState(0);
    const [height, setHeight] = useState('5em');

    return (
        <>
            <div style={{ width: '16em' }}>
                <div data-testid="sized" style={{ height, display: 'flex' }}>
                    {/* Always a new child, as it is for anything that isn't plain text. */}
                    <RestrictedHeightText as="section"><span>{text}</span></RestrictedHeightText>
                </div>
            </div>
            <button onClick={() => setRenders(renders => renders + 1)}>Render again</button>
            <button onClick={() => setText(shortText)}>Shorten</button>
            <button onClick={() => setText(longText)}>Lengthen</button>
            <button onClick={() => setHeight('3em')}>Shrink the space</button>
        </>
    );
};

const meta: Meta<typeof Example> = {
    title: 'common-ui/Restricted Height Text',
    component: Example,
};

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
    play: async ({ canvasElement }) => {
        const canvas = within(canvasElement);
        const click = (name: string) => userEvent.click(canvas.getByRole('button', { name }));
        const inner = canvasElement.querySelector<HTMLElement>('section > div')!;
        const getSize = () => parseFloat(inner.style.fontSize || '1');

        await document.fonts.ready;
        const originalSize = getSize();
        await expect(originalSize).toBeLessThan(1);

        // Count how often it measures, as each time makes the browser lay the page out again.
        let measurements = 0;
        Object.defineProperty(inner, 'scrollHeight', {
            configurable: true,
            get(this: HTMLElement) {
                measurements++;
                return Object.getOwnPropertyDescriptor(Element.prototype, 'scrollHeight')!.get!.call(this);
            },
        });

        // Rendering the same content again keeps its size, without measuring.
        await click('Render again');
        await expect(measurements).toBe(0);
        await expect(getSize()).toBe(originalSize);

        // Different content is fitted afresh, whether it now fits or no longer does.
        await click('Shorten');
        await expect(measurements).toBeGreaterThan(0);
        await expect(getSize()).toBe(1);

        await click('Lengthen');
        await expect(getSize()).toBe(originalSize);

        // So is the same content, in a different amount of space.
        await click('Shrink the space');
        await waitFor(() => expect(getSize()).toBeLessThan(originalSize));
    },
};
