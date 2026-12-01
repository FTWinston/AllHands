import { getSideAspect } from 'common-data/features/ships/types/SystemSide';
import { RelationshipType } from 'common-data/features/space/types/RelationshipType';
import crewStyles from 'common-ui/CrewColors.module.css';
import { HelmInfluences as Component } from './HelmInfluences';
import { TacticalTarget } from './TacticalTarget';
import type { Meta, StoryObj } from '@storybook/react-vite';

const meta: Meta<typeof Component> = {
    title: 'player-ui/Tactical/Helm Influences',
    component: Component,
    args: {
        currentTargetId: 'target1',
    },
    // The badges are laid over the target panel's drawing, so show them there.
    render: args => (
        <ul className={crewStyles.tactical}>
            <TacticalTarget
                id="target1"
                name="Enemy Ship"
                faction="raiders"
                relationship={RelationshipType.Hostile}
                motion={[{ time: 0, x: 100, y: 100, angle: 0 }]}
                appearance="swallowtail-interceptor"
                targetNumber={1}
                totalTargets={3}
                subTargets={[{ id: 'helm', system: 'helm', aspect: getSideAspect('stern') }, { id: 'tactical', system: 'tactical', aspect: getSideAspect('bow') }]}
                overlay={<Component {...args} />}
            />
        </ul>
    ),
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

/** Several at once, which wrap over the drawing without reaching the sub-targets below. */
export const Everything: Story = {
    args: { accuracy: 20, evasionIgnoredId: 'target1', attackRunPower: 1, workedSideTargetId: 'target1', workedSide: 'port', workedSideAccuracy: 15 },
};
