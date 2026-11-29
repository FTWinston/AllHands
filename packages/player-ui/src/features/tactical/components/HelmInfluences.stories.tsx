import { HelmInfluences as Component } from './HelmInfluences';
import type { Meta, StoryObj } from '@storybook/react-vite';

const meta: Meta<typeof Component> = {
    title: 'player-ui/Tactical/Helm Influences',
    component: Component,
    args: {
        currentTargetId: 'target1',
    },
};

export default meta;
type Story = StoryObj<typeof meta>;

export const HoldingSteady: Story = {
    args: { accuracy: 20 },
};

export const EvasivePattern: Story = {
    args: { accuracy: -25 },
};

export const ShadowingFromBehind: Story = {
    args: { evasionIgnoredId: 'target1' },
};

/** Shadowing a ship other than the one shown, so it isn't listed. */
export const ShadowingAnotherShip: Story = {
    args: { evasionIgnoredId: 'target2' },
};

export const AttackRun: Story = {
    args: { attackRunPower: 1 },
};

/** Working the target's port side (see Work the Angle), from off that side, so shots at the systems there are more accurate. */
export const WorkingPortSide: Story = {
    args: { workedSideTargetId: 'target1', workedSide: 'port', workedSideAccuracy: 15 },
};

export const Everything: Story = {
    args: { accuracy: -25, evasionIgnoredId: 'target1', attackRunPower: 1 },
};
