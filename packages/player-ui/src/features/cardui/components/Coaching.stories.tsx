import { RelationshipType } from 'common-data/features/space/types/RelationshipType';
import { EngineerDisplay } from 'src/features/engineer/components/EngineerDisplay';
import { UI as EngineerUI } from 'src/features/engineer/components/EngineerDisplay.stories';
import { HelmDisplay } from 'src/features/helm/components/HelmDisplay';
import { ScienceDisplay } from 'src/features/science/components/ScienceDisplay';
import { UI as ScienceUI } from 'src/features/science/components/ScienceDisplay.stories';
import { TacticalDisplay } from 'src/features/tactical/components/TacticalDisplay';
import { UI as TacticalUI } from 'src/features/tactical/components/TacticalDisplay.stories';
import { setViewport } from 'src/utils/setViewport';
import { expect, fn, waitFor, within } from 'storybook/test';
import type { Meta, StoryObj } from '@storybook/react-vite';
import type { CardType } from 'common-data/features/cards/utils/cardDefinitions';
import type { CoachingInfo } from 'common-data/features/space/types/CoachingInfo';
import type { RelationshipViewer } from 'common-data/features/space/types/GameObjectInfo';
import type { ComponentProps } from 'react';

/** A hint for one crew member, above their hand, with the card that it's about standing out. */
const meta: Meta = {
    title: 'player-ui/Coaching',
    parameters: {
        layout: 'fullscreen',
    },
    beforeEach: async () => {
        await setViewport(390, 844);
    },
};

export default meta;
type Story = StoryObj;

/** Checks that the hint is all on the screen, above the hand and clear of what's above it, and that only the card it's about stands out. */
async function expectHint(canvasElement: HTMLElement, { text, cardType }: CoachingInfo) {
    const canvas = within(canvasElement);
    const status = canvas.getByText(text).parentElement!;
    await expect(status).toHaveAttribute('role', 'status');

    const banner = status.getBoundingClientRect();
    await expect(banner.left).toBeGreaterThanOrEqual(0);
    await expect(banner.right).toBeLessThanOrEqual(window.innerWidth);

    const cards = [...canvas.getByRole('group', { name: 'Hand' }).querySelectorAll<HTMLElement>('[data-card]')];
    await waitFor(() => {
        for (const card of cards) {
            expect(card.getBoundingClientRect().top).toBeGreaterThan(banner.bottom - 16);
        }
    }, { timeout: 3_000 });

    const outlined = cards.filter(card => getComputedStyle(card.parentElement!, '::after').content !== 'none').map(card => card.dataset.card);
    await expect(outlined).toEqual(cardType ? [cardType] : []);
}

const viewer: RelationshipViewer = { shipId: null, faction: 'player', relations: { raiders: RelationshipType.Hostile } };

const hint = (text: string, cardType: CardType | null = null): CoachingInfo => ({ text, cardType });

const renderHelm = (props: Pick<ComponentProps<typeof HelmDisplay>, 'cards' | 'coaching'>) => (
    <HelmDisplay
        power={5}
        deckSize={8}
        onPause={fn()}
        center={[{ time: 0, x: 0, y: 0, angle: 0 }]}
        objects={{}}
        viewer={{ shipId: 'playerShip', faction: 'player', relations: {} }}
        cancelManeuver={fn()}
        weaponEffectsRef={{ current: [] }}
        playCard={fn()}
        {...props}
    />
);

const helmHint = hint('Drag Slow & Steady onto Marker A', 'slowAndSteady');
export const Helm: Story = {
    render: () => renderHelm({ cards: [{ id: 1, type: 'slowAndSteady' }], coaching: helmHint }),
    play: ({ canvasElement }) => expectHint(canvasElement, helmHint),
};

const engineerHint = hint('Drag Aux Power onto Helm: more power, faster flying', 'auxPower');
export const Engineer: Story = {
    render: () => <EngineerDisplay {...EngineerUI.args as ComponentProps<typeof EngineerDisplay>} cards={[{ id: 1, type: 'auxPower' }]} coaching={engineerHint} />,
    play: ({ canvasElement }) => expectHint(canvasElement, engineerHint),
};

const scienceHint = hint('Drag Passive Scan onto Marker A, then find a system', 'passiveScan');
export const Science: Story = {
    render: () => <ScienceDisplay {...ScienceUI.args as ComponentProps<typeof ScienceDisplay>} viewer={viewer} cards={[{ id: 1, type: 'passiveScan' }]} coaching={scienceHint} />,
    play: ({ canvasElement }) => expectHint(canvasElement, scienceHint),
};

/** The longest of the tutorial's hints, about one of two cards. */
const tacticalHint = hint('Load the array into a slot, then drop Power Cell on it until it\'s full. Fire at the target\'s helm once science has found it', 'laserArray');
const renderTactical = () => <TacticalDisplay {...TacticalUI.args as ComponentProps<typeof TacticalDisplay>} viewer={viewer} cards={[{ id: 1, type: 'laserArray' }, { id: 2, type: 'powerCell' }]} coaching={tacticalHint} />;
export const Tactical: Story = {
    render: renderTactical,
    play: ({ canvasElement }) => expectHint(canvasElement, tacticalHint),
};

export const OnASmallPhone: Story = {
    ...Tactical,
    beforeEach: async () => {
        await setViewport(320, 568);
    },
};

const unattachedHint = hint('Your full deck is unlocked. New cards arrive over time');
export const AboutNoCard: Story = {
    render: () => renderHelm({ cards: [{ id: 1, type: 'lockOn' }, { id: 2, type: 'slowAndSteady' }, { id: 3, type: 'zigZag' }, { id: 4, type: 'orbit' }], coaching: unattachedHint }),
    play: ({ canvasElement }) => expectHint(canvasElement, unattachedHint),
};
