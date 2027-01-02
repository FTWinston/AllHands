import { ExtraTraitType } from 'common-data/features/cards/types/ExtraTraitType';
import { RelationshipType } from 'common-data/features/space/types/RelationshipType';
import { getCardDefinition } from 'common-ui/features/cards/utils/getUiCardDefinition';
import { sounds } from 'common-ui/features/sound/sounds';
import { ComponentProps, useState } from 'react';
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
import { CardRefusalContext } from 'src/hooks/useCardRefused';
import { PauseContext } from 'src/hooks/usePaused';
import { setViewport } from 'src/utils/setViewport';
import { expect, fireEvent, fn, spyOn, userEvent, waitFor, within } from 'storybook/test';
import type { Snapshot } from '@colyseus/react';
import type { Meta, StoryObj } from '@storybook/react-vite';
import type { CardInstance } from 'common-data/features/cards/types/CardInstance';
import type { CardType } from 'common-data/features/cards/utils/cardDefinitions';
import type { SubTargetInfo } from 'common-data/features/space/types/GameObjectInfo';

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
    canvasElement.querySelector<HTMLElement>(`[data-card="${type}"]`)!;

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

/** Its laser array is charged, with the only target just ahead, in its arc and range. */
const readyToFire = {
    slots: TacticalUI.args!.slots!.map(slot => slot.card ? { ...slot, charge: 4, hasBeenFullyCharged: true } : slot),
    targets: [{ ...TacticalUI.args!.targets![3], motion: [{ time: 0, x: 3, y: 0, angle: 0 }] }],
};

/** A weapon goes in whichever slot is tapped, and everywhere it can go is a button that's named. */
export const LoadingAWeapon: Story = {
    render: () => tactical(),
    play: async ({ canvasElement }) => {
        const canvas = within(canvasElement);
        await tapCard(canvasElement, 'laserCannon');
        await expect(canvas.getByRole('group', { name: 'Laser Cannon Choose a target, or a weapon to charge' })).toHaveFocus();
        await expect(canvas.getByRole('button', { name: 'Discard' })).toBeInTheDocument();
        await expect(canvas.queryByRole('button', { name: /Enemy Ship 1/ })).toBeNull();
        await expect(playCard).not.toHaveBeenCalled();

        await userEvent.click(canvas.getByRole('button', { name: 'Weapon slot 1' }));
        await expect(playCard.mock.calls).toEqual([[1, 'laserCannon', 'weapon-slot', 'slot1']]);
        await expect(canvas.queryByRole('group', { name: /Choose a target/ })).toBeNull();
        await expect(canvas.getByRole('group', { name: 'Hand' })).toHaveFocus();
    },
};

/** A card that builds Lock goes on the ship on screen, or on a weapon to charge it, which shows how much charge it would add. What's on the ship can't be chosen, as it's for the whole of it. */
export const PlayingALockCard: Story = {
    render: () => tactical({
        ...readyToFire,
        slots: [{ id: 'slot1', modified: true, hasBeenFullyCharged: false, charge: 2, card: { id: 5, type: 'laserCannon' } }],
        cards: [{ id: 1, type: 'holdFire' }, { id: 2, type: 'acquireLock' }, { id: 3, type: 'alphaStrike' }],
    }),
    play: async ({ canvasElement }) => {
        const canvas = within(canvasElement);
        await tapCard(canvasElement, 'acquireLock');
        await expect(canvas.queryByRole('button', { name: /, on Enemy Ship 4/ })).toBeNull();
        await userEvent.click(canvas.getByRole('button', { name: 'Enemy Ship 4, hostile' }));
        await expect(playCard).toHaveBeenLastCalledWith(2, 'acquireLock', 'enemy', 'target4');

        // With no Lock, there's nothing to play this on.
        await tapCard(canvasElement, 'alphaStrike');
        await expect(canvas.getByRole('group', { name: 'Alpha Strike Choose a weapon to charge' })).toBeInTheDocument();
        await expect(canvas.queryByRole('button', { name: 'Enemy Ship 4, hostile' })).toBeNull();
        await userEvent.click(canvas.getByRole('button', { name: 'Cancel' }));

        await tapCard(canvasElement, 'holdFire');
        await expect(canvas.getByRole('group', { name: 'Hold Fire Choose a target, or a weapon to charge' })).toHaveFocus();
        await expect(canvasElement.querySelectorAll('[class*="blockPreview"]')).toHaveLength(2);
        await userEvent.click(canvas.getByRole('button', { name: 'Charge Laser Cannon, weapon slot 1, by 2' }));
        await expect(playCard).toHaveBeenLastCalledWith(1, 'holdFire', 'any', 'charge:slot1');
        await expect(canvasElement.querySelector('[class*="blockPreview"]')).toBeNull();
    },
};

/** Tapping a loaded weapon offers to fire it, and then the ship on screen can be tapped, or something on it. */
export const FiringAWeapon: Story = {
    render: () => tactical(readyToFire),
    play: async ({ canvasElement }) => {
        const canvas = within(canvasElement);
        await tapCard(canvasElement, 'laserArray', 'Fire');
        await userEvent.click(canvas.getByRole('button', { name: 'Enemy Ship 4, hostile' }));
        await expect(playCard).toHaveBeenLastCalledWith(5, 'laserArray', 'enemy', 'target4');

        await tapCard(canvasElement, 'laserArray', 'Fire');
        await expect(canvas.queryByRole('button', { name: 'Discard' })).toBeNull();
        await userEvent.click(canvas.getByRole('button', { name: /, on Enemy Ship 4/ }));
        await expect(playCard).toHaveBeenLastCalledWith(5, 'laserArray', 'enemy', expect.stringMatching(/^target4:/));
    },
};

/** A Tractor Beam that's holding a ship can't be fired again. A card spent to keep it going can be put anywhere on its slot, as with a weapon that's charging. */
export const KeepingATractorBeamGoing: Story = {
    render: () => tactical({
        ...readyToFire,
        slots: [{ id: 'slot1', modified: false, hasBeenFullyCharged: true, charge: 5, card: { id: 5, type: 'tractorBeam' }, activeTargetId: 'target4' }],
    }),
    play: async ({ canvasElement }) => {
        const canvas = within(canvasElement);
        await expect(canvas.getByText('Holding for 5s')).toBeInTheDocument();
        await userEvent.click(getCard(canvasElement, 'tractorBeam'));
        await expect(canvas.getByRole('button', { name: 'Fire Tractor Beam, already firing' })).toHaveAttribute('aria-disabled', 'true');

        await tapCard(canvasElement, 'laserCannon');
        const slot = canvas.getByRole('button', { name: /^Charge Tractor Beam, weapon slot 1/ });
        await expect(slot).toContainElement(getCard(canvasElement, 'tractorBeam'));
        await userEvent.click(slot);
        await expect(playCard.mock.calls).toEqual([[1, 'laserCannon', 'any', 'charge:slot1']]);
    },
};

/** A weapon that can't fire says why, and its button does nothing. */
export const WeaponThatCantFire: Story = {
    render: () => tactical({ ...readyToFire, slots: TacticalUI.args!.slots }),
    play: async ({ canvasElement }) => {
        const canvas = within(canvasElement);
        await tapCard(canvasElement, 'laserArray', 'Fire');
        await expect(canvas.getByText('Not charged')).toBeInTheDocument();
        await expect(canvas.queryByRole('group', { name: /Choose a target/ })).toBeNull();
    },
};

/** Something on the ship that can no longer be aimed at shrinks away, and can't be tapped while it does. */
export const LosingATarget: Story = {
    render: function Render() {
        const [subTargets, setSubTargets] = useState<SubTargetInfo[]>([{ id: 'helm', system: 'helm', aspect: null }, { id: 'tactical', system: 'tactical', aspect: null }]);

        return (
            <>
                {tactical({ ...readyToFire, subTargetsByTarget: { target4: { subTargets } } })}
                <button style={{ position: 'absolute', top: 0 }} onClick={() => setSubTargets([subTargets[1]])}>Lose the engines</button>
            </>
        );
    },
    play: async ({ canvasElement }) => {
        const canvas = within(canvasElement);
        await tapCard(canvasElement, 'laserArray', 'Fire');
        const [engines] = canvas.getAllByRole('button', { name: /, on Enemy Ship 4/ });

        await fireEvent.click(canvas.getByRole('button', { name: 'Lose the engines' }));
        await waitFor(() => expect(engines).not.toHaveAttribute('role', 'button'), { interval: 10 });
        await expect(engines).toBeInTheDocument();
        await expect(engines.getAnimations()).not.toHaveLength(0);

        await waitFor(() => expect(engines).not.toBeInTheDocument());
        await expect(canvas.getAllByRole('button', { name: /, on Enemy Ship 4/ })).toHaveLength(1);
    },
};

/** A card can be put back once it's been picked up, which leaves it zoomed in, or discarded instead. */
export const CancellingAndDiscarding: Story = {
    render: () => tactical(),
    play: async ({ canvasElement }) => {
        const canvas = within(canvasElement);
        await tapCard(canvasElement, 'laserCannon');
        await userEvent.click(canvas.getByRole('button', { name: 'Cancel' }));
        await expect(canvas.queryByRole('group', { name: /Choose a target/ })).toBeNull();
        await expect(getCard(canvasElement, 'laserCannon')).toHaveFocus();

        await tapCard(canvasElement, 'laserCannon');
        await userEvent.keyboard('{Escape}');
        await expect(canvas.queryByRole('group', { name: /Choose a target/ })).toBeNull();
        await expect(getCard(canvasElement, 'laserCannon')).toHaveFocus();
        await expect(canvas.getByRole('button', { name: 'Play Laser Cannon' })).toBeInTheDocument();
        await userEvent.keyboard('{Escape}');
        await expect(canvas.queryByRole('button', { name: 'Play Laser Cannon' })).toBeNull();
        await expect(playCard).not.toHaveBeenCalled();

        await tapCard(canvasElement, 'laserCannon', 'Discard');
        await expect(playCard.mock.calls).toEqual([[1, 'laserCannon', 'any', 'discard']]);
    },
};

/** A finger can slip further than the browser allows a tap to, but not as far as it takes to drag a card. */
export const SlippingWhileTapping: Story = {
    render: () => tactical(),
    play: async ({ canvasElement }) => {
        const card = getCard(canvasElement, 'laserCannon');
        const touch = { isPrimary: true, button: 0, pointerId: 1, pointerType: 'touch' };
        const { left, top } = card.getBoundingClientRect();
        const slideUp = async (distance: number) => {
            await fireEvent.pointerDown(card, { ...touch, clientX: left + 20, clientY: top + 20 });
            await fireEvent.pointerMove(card, { ...touch, clientX: left + 20, clientY: top + 20 - distance });
            await fireEvent.pointerUp(card, { ...touch, clientX: left + 20, clientY: top + 20 - distance });
            await fireEvent.touchEnd(card);
        };

        await slideUp(130);
        await expect(card).not.toHaveFocus();
        await slideUp(60);
        await expect(card).toHaveFocus();
        await expect(within(canvasElement).getByRole('button', { name: 'Play Laser Cannon' })).toBeInTheDocument();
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
        // Unlike a real Tab key, userEvent's gets stuck on anything that's inert.
        const tab = () => {
            const stops = [...canvasElement.querySelectorAll<HTMLElement>('button, [tabindex="0"]')].filter(stop => stop.tabIndex >= 0 && !stop.closest('[inert]'));
            const isNext = (stop: HTMLElement) => document.activeElement!.compareDocumentPosition(stop) & Node.DOCUMENT_POSITION_FOLLOWING;
            (stops.find(isNext) ?? stops[0]).focus();
        };
        const tabTo = async (name: string | RegExp) => {
            for (let i = 0; i < 40; i++) {
                tab();
                if (canvas.queryAllByRole('button', { name }).includes(document.activeElement as HTMLElement)) {
                    return;
                }
            }
            throw new Error(`Couldn't tab to ${name}`);
        };

        await tabTo(/^Aux Power Costs 0 power/);
        await userEvent.keyboard('{Enter}');
        await expect(canvas.getByRole('button', { name: new RegExp(`^Play ${getCardDefinition('auxPower').name}`) })).toHaveFocus();
        await userEvent.keyboard('{Enter}');
        // What's usually pressed in a target waits while it's a button itself.
        const viewCards = canvasElement.querySelector('[aria-label="View helm cards"]')!;
        await expect(viewCards.closest('[inert]')).not.toBeNull();
        await tabTo('helm');
        await userEvent.keyboard('{Enter}');
        await expect(viewCards.closest('[inert]')).toBeNull();
        await expect(playCard.mock.calls).toEqual([[2, 'auxPower', 'system', 'helm']]);

        await tabTo(/Repair capacity/);
        await userEvent.keyboard(' ');
        await expect(canvas.getByRole('group', { name: 'Choose a system to repair' })).toHaveFocus();
        await tabTo('hull');
        await userEvent.keyboard(' ');
        await expect(repair.mock.calls).toEqual([['hull']]);
    },
};

/** The arrow keys go straight from card to card, without stopping at each one's buttons. */
export const ArrowKeysBetweenCards: Story = {
    render: () => helm({ cards: [{ id: 1, type: 'strafe' }, { id: 2, type: 'slowAndSteady' }, { id: 3, type: 'pivot' }] }),
    play: async ({ canvasElement }) => {
        const canvas = within(canvasElement);
        const press = (keys: string) => userEvent.keyboard(keys);
        const hand = canvas.getByRole('group', { name: 'Hand' });

        // From the hand itself, which has focus once a card's been played.
        hand.focus();
        await press('{ArrowRight}');
        await expect(getCard(canvasElement, 'strafe')).toHaveFocus();
        await press('{ArrowRight}');
        await expect(getCard(canvasElement, 'slowAndSteady')).toHaveFocus();
        await expect(canvas.getByRole('button', { name: /^Play Slow/ })).toBeInTheDocument();
        await expect(canvas.queryByRole('button', { name: 'Play Strafe' })).toBeNull();

        // From one of a card's buttons.
        await press('{Enter}');
        await expect(canvas.getByRole('button', { name: /^Play Slow/ })).toHaveFocus();
        await press('{ArrowRight}');
        await expect(getCard(canvasElement, 'pivot')).toHaveFocus();

        // Around from one end to the other, and back.
        await press('{ArrowRight}');
        await expect(getCard(canvasElement, 'strafe')).toHaveFocus();
        await press('{ArrowLeft}');
        await expect(getCard(canvasElement, 'pivot')).toHaveFocus();

        // Alt and an arrow is the browser's.
        await press('{Alt>}{ArrowLeft}{/Alt}');
        await expect(getCard(canvasElement, 'pivot')).toHaveFocus();

        // A card that's just been played is on its way out, so it's skipped.
        await press('{ArrowRight}{Enter}');
        await userEvent.click(canvas.getByRole('button', { name: 'Discard Strafe' }));
        await expect(hand).toHaveFocus();
        await press('{ArrowRight}');
        await expect(getCard(canvasElement, 'slowAndSteady')).toHaveFocus();
    },
};

/** Some cards are a choice of others, one of which is then played in the same way. The choice takes focus, in place of the hand, until it's made or cancelled. */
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
        const hand = canvas.getByRole('group', { name: 'Hand' });
        await waitFor(() => expect(canvas.getByRole('group', { name: 'Play one card:' })).toHaveFocus());
        await expect(hand).toHaveAttribute('inert');

        // Still out of reach after a dialog has covered it.
        await userEvent.click(canvas.getByRole('button', { name: 'View helm cards' }));
        const page = within(canvasElement.ownerDocument.body);
        await userEvent.click(await page.findByRole('button', { name: /close/i }));
        await waitFor(() => expect(page.queryByRole('dialog')).toBeNull());
        await expect(hand).toHaveAttribute('inert');

        canvas.getByRole('group', { name: 'Play one card:' }).focus();
        await userEvent.keyboard('{Escape}');
        await waitFor(() => expect(hand).toHaveFocus());
        await expect(canvas.queryByText('Play one card:')).toBeNull();

        await tapCard(canvasElement, 'swapSystems');
        await expect(await canvas.findByText('Play one card:')).toBeInTheDocument();

        // The arrow keys move between the choices too, but don't leave them for the hand.
        const choices = canvas.getByRole('group', { name: 'Play one card:' });
        const choiceCards = [...choices.querySelectorAll<HTMLElement>('[data-card]')];
        await waitFor(() => expect(choices).toHaveFocus());
        for (const card of [...choiceCards, choiceCards[0]]) {
            await userEvent.keyboard('{ArrowRight}');
            await expect(card).toHaveFocus();
        }

        await tapCard(canvasElement, 'swapHorizontal');
        await userEvent.click(canvas.getByRole('button', { name: 'helm' }));
        await expect(playCard.mock.calls).toEqual([[1, 'swapHorizontal', 'system', 'helm']]);
        await expect(canvas.queryByText('Play one card:')).toBeNull();
    },
};

/** While choosing, the card that offers the choice can be discarded to make room for another, or damaged. Then there's nothing left to choose for. */
export const LosingTheChoice: Story = {
    render: function Render() {
        const [cards, setCards] = useState<Snapshot<CardInstance[]>>([{ id: 1, type: 'swapSystems' }]);

        return (
            <>
                <EngineerDisplay
                    {...EngineerUI.args as ComponentProps<typeof EngineerDisplay>}
                    cards={cards}
                    power={5}
                    playCard={playCard}
                />
                <div style={{ position: 'absolute', top: 0 }}>
                    <button onClick={() => setCards([{ id: 2, type: 'swapSystems' }])}>Replace the card</button>
                    <button onClick={() => setCards([{ id: 2, type: 'swapSystems', extraTraits: { damaged: ExtraTraitType.Negative } }])}>Damage the card</button>
                </div>
            </>
        );
    },
    play: async ({ canvasElement }) => {
        const canvas = within(canvasElement);

        for (const loss of ['Replace the card', 'Damage the card']) {
            await waitFor(() => expect(canvasElement.querySelectorAll('[data-card="swapSystems"]')).toHaveLength(1));
            await tapCard(canvasElement, 'swapSystems');
            await expect(canvas.getByRole('group', { name: 'Hand' })).toHaveAttribute('inert');

            await fireEvent.click(canvas.getByRole('button', { name: loss }));
            await expect(canvas.queryByText('Play one card:')).toBeNull();
            await expect(canvas.getByRole('group', { name: 'Hand' })).not.toHaveAttribute('inert');
        }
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

/** A card that can't be played says why, though playing it is still offered, as that can change at any moment. */
export const UnaffordableCard: Story = {
    render: () => helm({ power: 0 }),
    play: async ({ canvasElement }) => {
        const canvas = within(canvasElement);
        await userEvent.click(getCard(canvasElement, 'strafe'));
        await expect(canvas.getByText('Not enough power')).toBeInTheDocument();
        await expect(canvas.getByRole('button', { name: 'Play Strafe, not enough power' })).toBeInTheDocument();
    },
};

/** Stands in for the server refusing a card. */
let refuse: (cardId: number) => void;
const listenForRefusals = (listener: (cardId: number) => void) => {
    refuse = listener;
    return () => {};
};

/** An engineer whose cards the server can refuse, with a button to take the first of them away. */
const RefusableEngineer = ({ power }: { power: number }) => {
    const [cards, setCards] = useState<Snapshot<CardInstance[]>>([{ id: 1, type: 'fabricate' }, { id: 2, type: 'runQuiet' }]);

    return (
        <CardRefusalContext.Provider value={listenForRefusals}>
            <EngineerDisplay
                {...EngineerUI.args as ComponentProps<typeof EngineerDisplay>}
                cards={cards}
                power={power}
                playCard={playCard}
            />
            <button style={{ position: 'absolute', top: 0 }} onClick={() => setCards(cards.slice(1))}>Lose a card</button>
        </CardRefusalContext.Provider>
    );
};

async function playOnHelm(canvasElement: HTMLElement, type: CardType) {
    await tapCard(canvasElement, type);
    await userEvent.click(within(canvasElement).getByRole('button', { name: 'helm' }));
}

/** How many of a card are on screen: one in the hand, and another where it was played for as long as that shows. */
const countCards = (canvasElement: HTMLElement, type: CardType) => within(canvasElement).queryAllByText(getCardDefinition(type).name).length;

/** Whether a card is kept out of sight in the hand, as it was just played. */
const isHidden = (canvasElement: HTMLElement, type: CardType) => getCard(canvasElement, type).hasAttribute('data-just-played');

/** What screen readers have been told, politely. */
const getAnnouncement = (canvasElement: HTMLElement) => within(canvasElement).getAllByRole('status').map(status => status.textContent).join('');

/** A card is shown being played without waiting for the server. If the server then refuses it, it's back in the hand at once, and can be played again. */
export const RefusedByTheServer: Story = {
    render: () => <RefusableEngineer power={5} />,
    play: async ({ canvasElement }) => {
        const refused = spyOn(sounds, 'refused');
        const stopPlayedSound = fn();
        spyOn(sounds, 'cardPlayed').mockReturnValue(stopPlayedSound);

        await playOnHelm(canvasElement, 'fabricate');
        await expect(isHidden(canvasElement, 'fabricate')).toBe(true);
        await expect(countCards(canvasElement, 'fabricate')).toBe(2);
        await expect(getAnnouncement(canvasElement)).toBe('');

        refuse(1);
        await waitFor(() => expect(isHidden(canvasElement, 'fabricate')).toBe(false));
        await expect(countCards(canvasElement, 'fabricate')).toBe(1);
        await expect(stopPlayedSound).toHaveBeenCalledTimes(1);
        await expect(refused).toHaveBeenCalledTimes(1);
        await expect(getAnnouncement(canvasElement)).toBe('Couldn\'t use Fabricate');

        // Played again straight away, it's shown being played afresh, and what was said is cleared, so that it's announced again if it's refused again.
        await playOnHelm(canvasElement, 'fabricate');
        await expect(isHidden(canvasElement, 'fabricate')).toBe(true);
        await expect(countCards(canvasElement, 'fabricate')).toBe(2);
        await expect(getAnnouncement(canvasElement)).toBe('');

        refuse(1);
        await waitFor(() => expect(getAnnouncement(canvasElement)).toBe('Couldn\'t use Fabricate'));
        await expect(isHidden(canvasElement, 'fabricate')).toBe(false);
        await expect(refused).toHaveBeenCalledTimes(2);

        // Being refused has no effect on a card played since.
        await playOnHelm(canvasElement, 'fabricate');
        await playOnHelm(canvasElement, 'runQuiet');
        refuse(1);
        await waitFor(() => expect(getAnnouncement(canvasElement)).toBe('Couldn\'t use Fabricate'));
        await expect(isHidden(canvasElement, 'runQuiet')).toBe(true);
        await expect(countCards(canvasElement, 'runQuiet')).toBe(2);
    },
};

/** The card can have left the hand before the server refuses it, such as by being damaged or discarded. Then there's nothing to put back, but it still wasn't played. */
export const RefusedAfterLeavingTheHand: Story = {
    render: () => <RefusableEngineer power={5} />,
    play: async ({ canvasElement }) => {
        const canvas = within(canvasElement);
        const refused = spyOn(sounds, 'refused');

        await playOnHelm(canvasElement, 'fabricate');
        await fireEvent.click(canvas.getByRole('button', { name: 'Lose a card' }));
        await waitFor(() => expect(getCard(canvasElement, 'fabricate')).toBeNull());

        refuse(1);
        await waitFor(() => expect(getAnnouncement(canvasElement)).toBe('Couldn\'t use Fabricate'));
        await expect(refused).toHaveBeenCalledTimes(1);
        await expect(countCards(canvasElement, 'fabricate')).toBe(0);
        await expect(getCard(canvasElement, 'runQuiet')).toBeInTheDocument();
    },
};

/** A card that the phone can tell will be refused is said to be as it's played, so it isn't said again once the server agrees. */
export const RefusedAsExpected: Story = {
    render: () => <RefusableEngineer power={0} />,
    play: async ({ canvasElement }) => {
        const refused = spyOn(sounds, 'refused');

        await playOnHelm(canvasElement, 'fabricate');
        await expect(playCard).toHaveBeenCalledTimes(1);
        await expect(refused).toHaveBeenCalledTimes(1);

        refuse(1);
        await expect(refused).toHaveBeenCalledTimes(1);
        await expect(getAnnouncement(canvasElement)).toBe('');
        await expect(isHidden(canvasElement, 'fabricate')).toBe(false);
    },
};

/** Drift needs Momentum, whatever the power. */
export const BlockedCard: Story = {
    render: () => helm({ cards: [{ id: 1, type: 'drift' }], momentumLevel: 0 }),
    play: async ({ canvasElement }) => {
        const canvas = within(canvasElement);
        await userEvent.click(getCard(canvasElement, 'drift'));
        await expect(canvas.getByText('Needs 1 Momentum')).toBeInTheDocument();
        await expect(canvas.getByRole('button', { name: 'Play Drift, needs 1 momentum' })).toBeInTheDocument();
    },
};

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
        await userEvent.click(canvas.getByRole('button', { name: 'Find the helm vulnerability' }));
        await expect(playCard.mock.calls).toEqual([[1, 'passiveScan', 'scan', 'target/target1/1']]);
    },
};

/** Each of the deflector's slots takes a card with that part of an effect. The server only knows them by these names, which its own tests (in ScienceState.test.ts) use too. */
export const LoadingTheDeflector: Story = {
    render: () => (
        <ScienceDisplay
            {...ScienceUI.args as ComponentProps<typeof ScienceDisplay>}
            deliverySlot={null}
            viewer={{ shipId: null, faction: 'player', relations: { raiders: RelationshipType.Hostile } }}
            cards={[{ id: 1, type: 'phasedBurstScan' }, { id: 2, type: 'tetryonScan' }]}
            playCard={playCard}
        />
    ),
    play: async ({ canvasElement }) => {
        const canvas = within(canvasElement);

        await tapCard(canvasElement, 'phasedBurstScan');
        await expect(canvas.queryByRole('button', { name: 'Projector substance' })).toBeNull();
        await userEvent.click(canvas.getByRole('button', { name: 'Projector modifier' }));
        await tapCard(canvasElement, 'phasedBurstScan');
        await userEvent.click(canvas.getByRole('button', { name: 'Projector delivery' }));
        await tapCard(canvasElement, 'tetryonScan');
        await userEvent.click(canvas.getByRole('button', { name: 'Projector substance' }));

        await expect(playCard.mock.calls).toEqual([
            [1, 'phasedBurstScan', 'scan', 'deflector/modifier'],
            [1, 'phasedBurstScan', 'scan', 'deflector/delivery'],
            [2, 'tetryonScan', 'scan', 'deflector/substance'],
        ]);
    },
};

/** Roles are claimed the same way. */
export const ClaimingARole: Story = {
    render: () => <GameLobbyDisplay {...SoloCrewNoRole.args as ComponentProps<typeof GameLobbyDisplay>} helmOccupied onRoleChange={onRoleChange} />,
    play: async ({ canvasElement }) => {
        const canvas = within(canvasElement);
        const [helmCard, tacticalCard] = canvasElement.querySelectorAll<HTMLElement>('[data-card]');

        // Someone else has this one.
        await userEvent.click(helmCard);
        await expect(canvas.queryByRole('button', { name: /^Claim / })).toBeNull();
        await expect(within(helmCard).getByText('Someone else has taken this role.')).toBeInTheDocument();

        await userEvent.click(tacticalCard);
        await userEvent.click(canvas.getByRole('button', { name: /^Claim / }));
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
        await waitFor(() => expect(canvas.getByRole('button', { name: /^Play Laser Cannon/ })).toHaveAttribute('aria-disabled', 'true'));
        await userEvent.click(canvas.getByRole('button', { name: 'Resume' }));
        await expect(resume).toHaveBeenCalledTimes(1);
    },
};
