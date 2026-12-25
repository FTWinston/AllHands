import { SystemEffectType } from 'common-data/features/ships/utils/systemEffectDefinitions';
import { Cooldown } from 'common-data/types/Cooldown';
import { Button } from 'common-ui/components/Button';
import { useState } from 'react';
import { expect, userEvent, waitFor, within } from 'storybook/test';
import { EffectList as Component } from './EffectList';
import type { Meta, StoryObj } from '@storybook/react-vite';

const meta: Meta<typeof Component> = {
    title: 'player-ui/Engineer/EffectList',
    component: Component,
};

export default meta;
type Story = StoryObj<typeof meta>;

export const EffectList: Story = {
    args: {
        effects: [
            {
                type: 'auxPower',
                progress: { startTime: Date.now(), endTime: Date.now() + 30000 } as Cooldown,
            },
            {
                type: 'feedback',
                progress: { startTime: Date.now() - 5000000, endTime: Date.now() + 5000000 } as Cooldown,
            },
        ],
    },
    render: (args) => {
        const [effects, setEffects] = useState(args.effects ?? []);
        const [nextId, setNextId] = useState((args.effects?.length ?? 0) + 1);

        return (
            <div>
                <div style={{ display: 'flex', gap: '8px', marginBottom: '16px' }}>
                    <Button onClick={() => {
                        const effectList = ['auxPower', 'feedback', 'reducedPower', 'disruptGeneration', 'redlining'];
                        const newEffect = {
                            type: effectList[nextId % effectList.length] as SystemEffectType,
                            progress: { startTime: Date.now(), endTime: Date.now() + 5000 } as Cooldown,
                        };
                        setEffects([...effects, newEffect]);
                        setNextId(nextId + 1);
                    }}
                    >
                        Add Effect
                    </Button>
                    <Button onClick={() => {
                        setEffects(() => {
                            if (effects.length === 0) {
                                return effects;
                            }
                            const idx = Math.floor(Math.random() * effects.length);
                            return effects.filter((_, i) => i !== idx);
                        });
                    }}
                    >
                        Remove Effect
                    </Button>
                </div>

                <Component
                    {...args}
                    effects={effects}
                />
            </div>
        );
    },
};

export const WithLeveledEffect: Story = {
    args: {
        effects: [
            {
                type: 'reducedPower',
                progress: null,
                level: 3,
            },
            {
                type: 'auxPower',
                progress: { startTime: Date.now(), endTime: Date.now() + 30000 } as Cooldown,
            },
        ],
    },
};

/** A weak point that a hostile deflector has made, whose description says which side of the ship it's on. */
export const WeakPoint: Story = {
    args: {
        side: 'port',
        effects: [
            {
                type: 'weakPoint',
                progress: { startTime: Date.now(), endTime: Date.now() + 20_000 } as Cooldown,
                level: 50,
            },
            {
                type: 'feedback',
                progress: { startTime: Date.now(), endTime: Date.now() + 30_000 } as Cooldown,
            },
        ],
    },
    play: async ({ canvasElement }) => {
        await userEvent.click(await within(canvasElement).findByRole('button', { name: 'Weak Point 50' }));

        const page = within(canvasElement.ownerDocument.body);
        await waitFor(() => expect(page.getByText(/opened a weak point/)).toHaveTextContent(/on the ship's port side\. .* does 50% more damage/));
    },
};
