import { RelationshipType } from 'common-data/features/space/types/RelationshipType';
import { getCardDefinition } from 'common-ui/features/cards/utils/getUiCardDefinition';
import { PausedBar } from 'src/components/PausedBar';
import { EngineerDisplay } from 'src/features/engineer/components/EngineerDisplay';
import { UI as EngineerUI } from 'src/features/engineer/components/EngineerDisplay.stories';
import { HelmDisplay } from 'src/features/helm/components/HelmDisplay';
import { GameLobbyDisplay } from 'src/features/lobby/GameLobbyDisplay';
import { SoloCrewNoRole } from 'src/features/lobby/GameLobbyDisplay.stories';
import { ScienceDisplay } from 'src/features/science/components/ScienceDisplay';
import { UI as ScienceUI } from 'src/features/science/components/ScienceDisplay.stories';
import { TacticalDisplay } from 'src/features/tactical/components/TacticalDisplay';
import { UI as TacticalUI } from 'src/features/tactical/components/TacticalDisplay.stories';
import { PauseContext } from 'src/hooks/usePaused';
import { setViewport } from 'src/utils/setViewport';
import { expect, fn, userEvent, waitFor, within } from 'storybook/test';
import type { Meta, StoryObj } from '@storybook/react-vite';
import type { CardType } from 'common-data/features/cards/utils/cardDefinitions';
import type { ComponentProps } from 'react';

const playCard = fn();
const repair = fn();
const onRoleChange = fn();
const resume = fn();

/** Playing cards without dragging them: tapping a card zooms it in, with buttons to play or discard it, and then its target is tapped. */
const meta: Meta = {
    title: 'player-ui/Tap To Play',
    parameters: {
        layout: 'fullscreen',
    },
    beforeEach: async () => {
        await setViewport(390, 844);
        [playCard, repair, onRoleChange, resume].forEach(mock => mock.mockClear());
    },
};

export default meta;
type Story = StoryObj;

const getCard = (canvasElement: HTMLElement, type: CardType) =>
    within(canvasElement).getAllByText(getCardDefinition(type).name).map(name => name.closest<HTMLElement>('[aria-roledescription="draggable"]')).find(card => card !== null)!;

/** Taps a card in the hand, and then one of its buttons. */
async function tapCard(canvasElement: HTMLElement, type: CardType, action = 'Play') {
    await userEvent.click(getCard(canvasElement, type));
    await userEvent.click(within(canvasElement).getByRole('button', { name: new RegExp(`^${action} ${getCardDefinition(type).name}`) }));
}

const tactical = (props: Partial<ComponentProps<typeof TacticalDisplay>> = {}) => (
    <TacticalDisplay
        {...TacticalUI.args as ComponentProps<typeof TacticalDisplay>}
        viewer={{ shipId: null, faction: 'player', relations: { raiders: RelationshipType.Hostile } }}
        playCard={playCard}
        {...props}
    />
);

/** A weapon goes in whichever slot is tapped, and everywhere it can go is a button that's named. */
export const LoadingAWeapon: Story = {
    render: () => tactical(),
    play: async ({ canvasElement }) => {
        const canvas = within(canvasElement);
        await tapCard(canvasElement, 'laserCannon');
        await expect(canvas.getByRole('group', { name: 'Laser Cannon Choose a target' })).toHaveFocus();
        await expect(canvas.getByRole('button', { name: 'Discard' })).toBeInTheDocument();
        await expect(canvas.queryByRole('button', { name: /Enemy Ship 1/ })).toBeNull();
        await expect(playCard).not.toHaveBeenCalled();

        await userEvent.click(canvas.getByRole('button', { name: 'Weapon slot 1' }));
        await expect(playCard.mock.calls).toEqual([[1, 'laserCannon', 'weapon-slot', 'slot1']]);
        await expect(canvas.queryByRole('group', { name: /Choose a target/ })).toBeNull();
        await expect(canvas.getByRole('group', { name: 'Hand' })).toHaveFocus();
    },
};

/** Tapping a loaded weapon offers to fire it, and then the ship on screen can be tapped, or something on it. */
export const FiringAWeapon: Story = {
    render: () => tactical({ targets: TacticalUI.args!.targets!.slice(3, 4) }),
    play: async ({ canvasElement }) => {
        const canvas = within(canvasElement);
        await tapCard(canvasElement, 'laserArray', 'Fire');
        await userEvent.click(canvas.getByRole('button', { name: 'Enemy Ship 4' }));
        await expect(playCard).toHaveBeenLastCalledWith(5, 'laserArray', 'enemy', 'target4');

        await tapCard(canvasElement, 'laserArray', 'Fire');
        await expect(canvas.queryByRole('button', { name: 'Discard' })).toBeNull();
        await userEvent.click(canvas.getByRole('button', { name: /, on Enemy Ship 4/ }));
        await expect(playCard).toHaveBeenLastCalledWith(5, 'laserArray', 'enemy', expect.stringMatching(/^target4:/));
    },
};

/** A card can be put back once it's been picked up, or discarded instead. */
export const CancellingAndDiscarding: Story = {
    render: () => tactical(),
    play: async ({ canvasElement }) => {
        const canvas = within(canvasElement);
        await tapCard(canvasElement, 'laserCannon');
        await userEvent.click(canvas.getByRole('button', { name: 'Cancel' }));
        await expect(canvas.queryByRole('group', { name: /Choose a target/ })).toBeNull();

        await tapCard(canvasElement, 'laserCannon');
        await userEvent.keyboard('{Escape}');
        await expect(canvas.queryByRole('group', { name: /Choose a target/ })).toBeNull();
        await expect(playCard).not.toHaveBeenCalled();

        await tapCard(canvasElement, 'laserCannon', 'Discard');
        await expect(playCard.mock.calls).toEqual([[1, 'laserCannon', 'any', 'discard']]);
    },
};

/** Everything can be done from a keyboard. */
export const KeyboardOnly: Story = {
    render: () => (
        <EngineerDisplay
            {...EngineerUI.args as ComponentProps<typeof EngineerDisplay>}
            cards={[{ id: 2, type: 'auxPower' }]}
            repairCapacity={2}
            playCard={playCard}
            repair={repair}
        />
    ),
    play: async ({ canvasElement }) => {
        const canvas = within(canvasElement);
        const tabTo = async (name: string | RegExp) => {
            for (let i = 0; i < 40; i++) {
                await userEvent.tab();
                if (canvas.queryAllByRole('button', { name }).includes(document.activeElement as HTMLElement)) {
                    return;
                }
            }
            throw new Error(`Couldn't tab to ${name}`);
        };

        await tabTo(/^Aux Power 0/);
        await userEvent.keyboard('{Enter}');
        await expect(canvas.getByRole('button', { name: new RegExp(`^Play ${getCardDefinition('auxPower').name}`) })).toHaveFocus();
        await userEvent.keyboard('{Enter}');
        await tabTo('helm');
        await userEvent.keyboard('{Enter}');
        await expect(playCard.mock.calls).toEqual([[2, 'auxPower', 'system', 'helm']]);

        await tabTo(/Repair capacity/);
        await userEvent.keyboard(' ');
        await expect(canvas.getByRole('group', { name: 'Choose a system to repair' })).toHaveFocus();
        await tabTo('hull');
        await userEvent.keyboard(' ');
        await expect(repair.mock.calls).toEqual([['hull']]);
    },
};

/** Some cards are a choice of others, one of which is then played in the same way. */
export const ChoosingACard: Story = {
    render: () => (
        <EngineerDisplay
            {...EngineerUI.args as ComponentProps<typeof EngineerDisplay>}
            cards={[{ id: 1, type: 'swapSystems' }]}
            power={5}
            playCard={playCard}
        />
    ),
    play: async ({ canvasElement }) => {
        const canvas = within(canvasElement);
        await tapCard(canvasElement, 'swapSystems');
        await expect(await canvas.findByText('Play one card:')).toBeInTheDocument();
        await tapCard(canvasElement, 'swapHorizontal');
        await userEvent.click(canvas.getByRole('button', { name: 'helm' }));
        await expect(playCard.mock.calls).toEqual([[1, 'swapHorizontal', 'system', 'helm']]);
        await expect(canvas.queryByText('Play one card:')).toBeNull();
    },
};

const helm = (props: Partial<ComponentProps<typeof HelmDisplay>> = {}) => (
    <HelmDisplay
        cards={[{ id: 1, type: 'strafe' }, { id: 2, type: 'slowAndSteady' }]}
        power={5}
        deckSize={8}
        onPause={fn()}
        center={[{ time: 0, x: 0, y: 0, angle: 0 }]}
        objects={{}}
        viewer={{ shipId: 'playerShip', faction: 'player', relations: {} }}
        cancelManeuver={fn()}
        weaponEffectsRef={{ current: [] }}
        playCard={playCard}
        {...props}
    />
);

/** Tapping the map first shows the path that would be flown, and tapping there again flies it. */
export const FlyingAManeuver: Story = {
    render: () => helm(),
    play: async ({ canvasElement }) => {
        const canvas = within(canvasElement);
        await tapCard(canvasElement, 'strafe');
        await expect(canvas.getByRole('button', { name: 'Play here' })).toBeDisabled();

        const map = canvas.getByRole('application');
        const tapCell = (cell: string) => userEvent.click(map.querySelector(`[data-cell="${cell}"]`)!);
        await tapCell('1.500,0.866');
        await expect(within(map).getByRole('status')).toHaveTextContent('1 hex ahead right');
        await tapCell('1.500,-0.866');
        await expect(within(map).getByRole('status')).toHaveTextContent('1 hex ahead left');
        await expect(playCard).not.toHaveBeenCalled();

        await tapCell('1.500,-0.866');
        await expect(playCard.mock.calls).toEqual([[1, 'strafe', 'location', '1.500,-0.866']]);
    },
};

/** On the map, the arrow keys choose a hexagon. It can't be one that the card can't reach. */
export const FlyingWithArrowKeys: Story = {
    render: () => helm(),
    play: async ({ canvasElement }) => {
        const canvas = within(canvasElement);
        await tapCard(canvasElement, 'strafe');
        const map = canvas.getByRole('application');
        const status = within(map).getByRole('status');
        map.focus();
        await userEvent.keyboard('{ArrowUp}');
        await expect(status).toHaveTextContent('1 hex left');
        await userEvent.keyboard('{ArrowDown}{ArrowDown}{ArrowDown}');
        await expect(status).toHaveTextContent('hexes right');
        await userEvent.keyboard('{ArrowDown}{ArrowDown}{ArrowDown}{ArrowDown}{ArrowDown}{ArrowDown}{ArrowDown}{ArrowDown}');
        await userEvent.keyboard('{Enter}');

        await expect(playCard).toHaveBeenCalledTimes(1);
        const [x, y] = (playCard.mock.calls[0][3] as string).split(',').map(Number);
        const { maxDistance } = getCardDefinition('strafe') as { maxDistance?: number };
        await expect(Math.hypot(x, y)).toBeLessThanOrEqual(maxDistance!);
    },
};

/** Scan cards have several places they can go, which only show once one has been picked up. */
export const Scanning: Story = {
    render: () => (
        <ScienceDisplay
            {...ScienceUI.args as ComponentProps<typeof ScienceDisplay>}
            modifierSlot={null}
            substanceSlot={null}
            insight={0}
            viewer={{ shipId: null, faction: 'player', relations: { raiders: RelationshipType.Hostile } }}
            playCard={playCard}
        />
    ),
    play: async ({ canvasElement }) => {
        const canvas = within(canvasElement);
        await tapCard(canvasElement, 'passiveScan');
        await userEvent.click(canvas.getByRole('button', { name: 'Find vulnerability' }));
        await expect(playCard.mock.calls).toEqual([[1, 'passiveScan', 'scan', 'vuln/target1/helm']]);
    },
};

/** Roles are claimed the same way. */
export const ClaimingARole: Story = {
    render: () => <GameLobbyDisplay {...SoloCrewNoRole.args as ComponentProps<typeof GameLobbyDisplay>} helmOccupied onRoleChange={onRoleChange} />,
    play: async ({ canvasElement }) => {
        const canvas = within(canvasElement);
        const [helmCard, tacticalCard] = canvasElement.querySelectorAll<HTMLElement>('[aria-roledescription="draggable"]');

        // Someone else has this one.
        await userEvent.click(helmCard);
        await expect(canvas.queryByRole('button', { name: /^Play / })).toBeNull();

        await userEvent.click(tacticalCard);
        await userEvent.click(canvas.getByRole('button', { name: /^Play / }));
        await expect(onRoleChange).toHaveBeenCalledTimes(1);
    },
};

/** While the game is paused, cards can still be read, but not played. Anyone can resume it. */
export const Paused: Story = {
    render: () => (
        <PauseContext.Provider value={{ canAct: false, resume }}>
            {tactical()}
            <PausedBar />
        </PauseContext.Provider>
    ),
    play: async ({ canvasElement }) => {
        const canvas = within(canvasElement);
        await userEvent.click(getCard(canvasElement, 'laserCannon'));
        await waitFor(() => expect(canvas.getByRole('button', { name: /^Play Laser Cannon/ })).toBeDisabled());
        await userEvent.click(canvas.getByRole('button', { name: 'Resume' }));
        await expect(resume).toHaveBeenCalledTimes(1);
    },
};
