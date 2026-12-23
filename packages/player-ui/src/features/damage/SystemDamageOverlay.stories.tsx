import { useState } from 'react';
import { expect, userEvent, within } from 'storybook/test';
import { isDamageInterferenceOn, setDamageInterference } from './damageInterferenceSetting';
import { SystemDamageOverlay as Component } from './SystemDamageOverlay';
import type { Meta, StoryObj } from '@storybook/react-vite';

/** How bright the overlay's flash is getting, or null when it isn't flashing. Leaves out animations and transitions that are from CSS. */
const getFlashPeak = (canvasElement: HTMLElement) => {
    const animations = canvasElement.getAnimations({ subtree: true }).filter(animation => !('animationName' in animation) && !('transitionProperty' in animation));
    const opacities = animations.flatMap(animation => (animation.effect as KeyframeEffect).getKeyframes().map(({ opacity }) => Number(opacity)));
    return opacities.length > 0 ? Math.max(...opacities) : null;
};

/** Sets whether there's interference while a story is shown, then puts it back, as it's remembered. */
const withInterference = (on: boolean) => () => {
    const wasOn = isDamageInterferenceOn();
    setDamageInterference(on);
    return () => setDamageInterference(wasOn);
};

const meta: Meta<typeof Component> = {
    title: 'player-ui/System Damage Overlay',
    component: Component,
    parameters: {
        layout: 'fullscreen',
        docs: {
            description: {
                component: 'Laid over a station while its system is damaged. Its flash was measured as safe for people with photosensitivity, at any rate of hits.',
            },
        },
    },
    beforeEach: withInterference(true),
    args: {
        damage: 0.2,
        damagedCards: 2,
    },
    render: ({ damage, damagedCards = 0 }) => {
        // Act out a deck of cards being damaged and sold.
        const [damaged, setDamaged] = useState(damagedCards);
        const [total, setTotal] = useState(Math.round(damagedCards / damage));

        return (
            <main style={{ padding: '4em 2em' }}>
                <p>
                    {`${damaged} of ${total} cards damaged`}
                </p>
                <button onClick={() => setDamaged(damaged => Math.min(damaged + 1, total))}>Damage a card</button>
                <button onClick={() => setTotal(total => Math.max(total - 1, damaged))}>Sell an undamaged card</button>
                <Component damage={damaged / total} damagedCards={damaged} />
            </main>
        );
    },
};

export default meta;
type Story = StoryObj<typeof meta>;

/** It flashes when a card is damaged, but not when losing an undamaged card leaves more of the deck damaged. */
export const Flash: Story = {
    play: async ({ canvasElement }) => {
        const canvas = within(canvasElement);
        await userEvent.click(canvas.getByRole('button', { name: 'Sell an undamaged card' }));
        await expect(canvas.getByText('2 of 9 cards damaged')).toBeInTheDocument();
        await expect(getFlashPeak(canvasElement)).toBeNull();

        await userEvent.click(canvas.getByRole('button', { name: 'Damage a card' }));
        await expect(getFlashPeak(canvasElement)).toBe(0.6);
    },
};

/** With interference turned off, a damaged system still shows that it's been hit, but with a slower, dimmer swell, and nothing keeps moving. */
export const WithoutInterference: Story = {
    beforeEach: withInterference(false),
    play: async ({ canvasElement }) => {
        await expect(canvasElement.getAnimations({ subtree: true })).toEqual([]);
        await userEvent.click(within(canvasElement).getByRole('button', { name: 'Damage a card' }));
        await expect(getFlashPeak(canvasElement)).toBe(0.35);
    },
};

/** A wrecked system, at its most distorted. */
export const Wrecked: Story = {
    args: {
        damage: 1,
        damagedCards: 10,
    },
};
