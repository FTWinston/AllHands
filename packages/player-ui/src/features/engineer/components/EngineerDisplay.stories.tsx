import { Snapshot } from '@colyseus/react';
import { CardInstance } from 'common-data/features/cards/types/CardInstance';
import { ExtraTraitType } from 'common-data/features/cards/types/ExtraTraitType';
import { SystemEffectInstance } from 'common-data/features/ships/types/SystemEffectDefinition';
import { Cooldown } from 'common-data/types/Cooldown';
import { getCardDefinition } from 'common-ui/features/cards/utils/getUiCardDefinition';
import { ComponentProps, useCallback, useEffect, useRef, useState } from 'react';
import { setViewport } from 'src/utils/setViewport';
import { expect, fireEvent, fn, userEvent, waitFor, within } from 'storybook/test';
import { EngineerDisplay as Component } from './EngineerDisplay';
import healthBarStyles from './HealthBar.module.css';
import systemStyles from './System.module.css';
import type { SystemCards } from './SystemCardsDialog';
import type { Meta, StoryObj } from '@storybook/react-vite';

const noCards = { hand: [], deck: [] };

const helmCards = {
    hand: [{ id: 101, type: 'zigZag' }],
    deck: [
        { id: 102, type: 'slowAndSteady' },
        { id: 103, type: 'strafe', extraTraits: { damaged: ExtraTraitType.Normal } },
        { id: 104, type: 'pivot' },
        { id: 105, type: 'sweep', extraTraits: { expendable: ExtraTraitType.Normal } },
    ],
} satisfies SystemCards;

// A hull with every common card type, with an emitter and a bare hull card damaged: 75 shield capacity.
const hullCards = {
    hand: [],
    deck: (['hullShieldEmitter', 'hullShieldTuningEnergy', 'hullShieldEmitter', 'hullBare', 'hullShieldEmitter', 'hullShieldTuningTorpedo'] as const)
        .flatMap(type => [type, type])
        .map((type, index) => index === 4 || index === 6
            ? { id: 201 + index, type, extraTraits: { damaged: ExtraTraitType.Normal } }
            : { id: 201 + index, type }),
} satisfies SystemCards;

/** Rerouted, split and damaged cards among the next 4, which its tile shows, and ones beyond that, which it doesn't. */
const reactorCards = {
    hand: [],
    deck: [
        { id: 301, type: 'reactorPowerHull' },
        { id: 302, type: 'reactorPowerHelm', extraTraits: { reroutedTactical: ExtraTraitType.RemoveOnPlay } },
        { id: 303, type: 'reactorPowerScience', extraTraits: { splitTactical: ExtraTraitType.RemoveOnPlay } },
        { id: 304, type: 'reactorPowerEngineer', extraTraits: { damaged: ExtraTraitType.Normal } },
        { id: 305, type: 'reactorPowerReactor' },
        { id: 306, type: 'reactorPowerTactical' },
    ],
} satisfies SystemCards;

const meta: Meta<typeof Component> = {
    title: 'player-ui/Engineer/UI',
    component: Component,
    parameters: {
        layout: 'fullscreen',
    },
    includeStories: /^[A-Z]/,
    args: {
        onPause: fn(),
    },
    render: (args) => {
        const { cards, expendCard, cardGeneration } = useFakePowerAndCards({
            ...args,
            cards: args.cards || [],
            createCard: (id: number) => ({
                id,
                type: 'auxPower',
            }),
        });

        return (
            <Component
                {...args}
                cardGeneration={cardGeneration}
                deckSize={18}
                cards={cards}
                playCard={(cardId, targetType, targetId) => {
                    console.log(`dropped card ${cardId} on ${targetType} ${targetId}`);
                    expendCard(cardId);
                }}
            />
        );
    },
};

export default meta;
type Story = StoryObj<typeof meta>;

type UseFakeCardGenerationArgs = {
    power: number;
    handSize: number;
    generateCard?: () => void;
};

export const useFakeCardGeneration = (args: UseFakeCardGenerationArgs) => {
    const [handSize, setHandSize] = useState(args.handSize);
    const justChanged = useRef(false);
    const generateCard = args.generateCard;

    const { power } = args;

    const [cardGeneration, setCardGeneration] = useState<Cooldown | undefined>(undefined);

    const shouldGenerateCard = handSize < 5;

    useEffect(() => {
        justChanged.current = true;

        const adjustGeneration = () => {
            if (shouldGenerateCard) {
                setCardGeneration({ startTime: Date.now(), endTime: Date.now() + 5000 });
                if (!justChanged.current) {
                    setHandSize(handSize => Math.min(handSize + 1, 5));
                    generateCard?.();
                }
            } else {
                setCardGeneration(undefined);
            }

            justChanged.current = false;
        };

        adjustGeneration();

        const interval = setInterval(adjustGeneration, 5000);

        return () => clearInterval(interval);
    }, [shouldGenerateCard, generateCard]);

    const checkPowerAndRemoveCard = (powerCost: number) => {
        if (power >= powerCost) {
            setHandSize(handSize => Math.max(0, handSize - 1));
            return true;
        }

        return false;
    };

    return { checkPowerAndRemoveCard, handSize, cardGeneration };
};

type UseFakePowerAndCardsArgs = Omit<UseFakeCardGenerationArgs, 'handSize'> & {
    cards: Snapshot<CardInstance[]>;
    createCard: (id: number) => Snapshot<CardInstance>;
};

export const useFakePowerAndCards = (args: UseFakePowerAndCardsArgs) => {
    const [cards, setCards] = useState(args.cards);

    const createCard = args.createCard;
    const nextCardId = useRef(10);

    const generateCard = useCallback(() => {
        setCards(cards => [
            ...cards,
            createCard(nextCardId.current++),
        ]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    const fakeCardGenerationArgs = {
        ...args,
        generateCard,
    };

    const { checkPowerAndRemoveCard, ...cardGenerationResults } = useFakeCardGeneration({ ...fakeCardGenerationArgs, handSize: cards.length });

    const expendCard = useCallback((cardId: number) => {
        setCards((cards) => {
            const playedCard = cards.find(c => c.id === cardId);
            const cost = playedCard ? getCardDefinition(playedCard.type).parameters.cost : 0;
            if (playedCard && cost && checkPowerAndRemoveCard(cost)) {
                return cards.filter(card => card !== playedCard);
            }
            return cards;
        });
    }, [checkPowerAndRemoveCard]);

    return {
        ...cardGenerationResults,
        cards,
        expendCard,
    };
};

export const UI: Story = {
    args: {
        cards: [
            {
                id: 1,
                type: 'auxPower',
            },
            {
                id: 2,
                type: 'auxPower',
            },
            {
                id: 3,
                type: 'auxPower',
            },
        ],
        systems: [
            {
                system: 'hull',
                ...(hullCards),
                health: 10,
                maxHealth: 12,
                stabilised: 0,
                damaged: 2,
                critical: 0,
                shield: 62,
                maxShield: 75,
                power: 3,
                generating: true,
                effects: [
                    {
                        type: 'shieldTunedEnergy',
                        progress: { startTime: Date.now(), endTime: Date.now() + 12000 },
                    },
                    {
                        type: 'auxPower',
                        progress: { startTime: Date.now(), endTime: Date.now() + 30000 },
                    },
                    {
                        type: 'reducedPower',
                        progress: { startTime: Date.now(), endTime: Date.now() + 20000 },
                    },
                    {
                        type: 'disruptGeneration',
                        progress: { startTime: Date.now(), endTime: Date.now() + 10000 },
                    },
                ],
            },
            {
                system: 'reactor',
                ...(reactorCards),
                // Lots of cards, with a single damaged and a single critically damaged one, so their counts are wider than their sections.
                health: 16,
                maxHealth: 18,
                stabilised: 4,
                damaged: 1,
                critical: 1,
                power: 5,
                generating: false,
                effects: [
                    {
                        type: 'reducedPower',
                        progress: { startTime: Date.now(), endTime: Date.now() + 20000 },
                    },
                ],
            },
            {
                system: 'helm',
                ...(helmCards),
                health: 3,
                maxHealth: 4,
                stabilised: 0,
                damaged: 1,
                critical: 0,
                power: 5,
                generating: false,
            },
            {
                system: 'science',
                ...(noCards),
                health: 4,
                maxHealth: 8,
                stabilised: 3,
                damaged: 0,
                critical: 4,
                power: 5,
                generating: false,
                effects: [
                    {
                        type: 'reducedPower',
                        progress: { startTime: Date.now(), endTime: Date.now() + 30000 },
                    },
                    {
                        type: 'disruptGeneration',
                        progress: { startTime: Date.now(), endTime: Date.now() + 10000 },
                    },
                    {
                        type: 'auxPower',
                        progress: { startTime: Date.now(), endTime: Date.now() + 30000 },
                    },
                    {
                        type: 'feedback',
                        progress: { startTime: Date.now(), endTime: Date.now() + 20000 },
                    },
                    {
                        type: 'redlining',
                        progress: { startTime: Date.now(), endTime: Date.now() + 10000 },
                    },
                    {
                        type: 'shieldFocus',
                        progress: { startTime: Date.now(), endTime: Date.now() + 30000 },
                    },
                    {
                        type: 'shieldReduced',
                        progress: { startTime: Date.now(), endTime: Date.now() + 20000 },
                    },
                    {
                        type: 'resetting',
                        progress: { startTime: Date.now(), endTime: Date.now() + 10000 },
                    },
                ],
            },
            {
                system: 'tactical',
                ...(noCards),
                health: 8,
                maxHealth: 8,
                stabilised: 0,
                damaged: 0,
                critical: 0,
                power: 5,
                generating: false,
                effects: [
                    {
                        type: 'auxPower',
                        progress: { startTime: Date.now(), endTime: Date.now() + 30000 },
                    },
                    {
                        type: 'reducedPower',
                        progress: { startTime: Date.now(), endTime: Date.now() + 20000 },
                    },
                    {
                        type: 'disruptGeneration',
                        progress: { startTime: Date.now(), endTime: Date.now() + 10000 },
                    },
                    {
                        type: 'feedback',
                        progress: { startTime: Date.now(), endTime: Date.now() + 10000 },
                    },
                    {
                        type: 'redlining',
                        progress: { startTime: Date.now(), endTime: Date.now() + 20000 },
                    },
                    {
                        type: 'shieldFocus',
                        progress: { startTime: Date.now(), endTime: Date.now() + 10000 },
                    },
                ],
            },
            {
                system: 'engineer',
                ...(noCards),
                health: 0,
                maxHealth: 8,
                stabilised: 0,
                damaged: 3,
                critical: 5,
                power: 5,
                generating: false,
                effects: [
                    {
                        type: 'reducedPower',
                        progress: { startTime: Date.now(), endTime: Date.now() + 30000 },
                    },
                    {
                        type: 'redlining',
                        progress: { startTime: Date.now(), endTime: Date.now() + 20000 },
                    },
                    {
                        type: 'disruptGeneration',
                        progress: { startTime: Date.now(), endTime: Date.now() + 10000 },
                    },
                    {
                        type: 'auxPower',
                        progress: { startTime: Date.now(), endTime: Date.now() + 10000 },
                    },
                    {
                        type: 'feedback',
                        progress: { startTime: Date.now(), endTime: Date.now() + 10000 },
                    },
                ],
            },
        ],
        repairCapacity: 12,
        maxRepairCapacity: 12,
        power: 5,
    },
};

/** What's at the middle of the element, as a tap there would find it. */
function elementAtMiddleOf(element: Element) {
    const rect = element.getBoundingClientRect();
    return element.ownerDocument.elementFromPoint(rect.left + rect.width / 2, rect.top + rect.height / 2);
}

/** Badges, which stick out of the tile's corners. */
const isOnEdge = (element: Element) => !!element.closest(`.${systemStyles.badge}`);

/**
 * Every tile's contents fit it, and tapping its health opens its cards, as the cards button covers the tile.
 * Its effects, which are buttons too, open their own descriptions instead. Its badges let taps through, to the cards button where they're on the tile.
 */
const expectTilesFitAndOpenCards = async (canvasElement: HTMLElement, width: number, height: number) => {
    if (await setViewport(width, height)) {
        await expect(canvasElement.ownerDocument.defaultView!.innerWidth).toBe(width);
    }

    // Effects slide into place as they're added.
    const { CSSTransition } = canvasElement.ownerDocument.defaultView as unknown as { CSSTransition: typeof Animation };
    await Promise.all(canvasElement.ownerDocument.getAnimations().filter(animation => animation instanceof CSSTransition).map(animation => animation.finished));

    for (const system of ['hull', 'reactor', 'helm', 'science', 'tactical', 'engineer']) {
        const cardsButton = canvasElement.querySelector(`button[aria-label="View ${system} cards"]`)!;
        const tile = cardsButton.closest('h2')!.parentElement!;

        const edge = tile.getBoundingClientRect();
        const overhanging = [...tile.querySelectorAll('*')]
            .filter(element => !isOnEdge(element))
            .map(element => ({ element, rect: element.getBoundingClientRect() }))
            .filter(({ rect }) => rect.left < edge.left - 1 || rect.top < edge.top - 1 || rect.right > edge.right + 1 || rect.bottom > edge.bottom + 1)
            .map(({ element }) => `${element.tagName}.${element.getAttribute('class')}`);
        await expect(overhanging, `${system} tile's contents overhanging it`).toEqual([]);

        for (const image of [...tile.querySelectorAll('[role="img"]')].filter(element => !isOnEdge(element))) {
            await expect(elementAtMiddleOf(image), `${image.getAttribute('aria-label')} on the ${system} tile`).toBe(cardsButton);
        }

        // The damage that can be repaired is beneath its section, even when it's very narrow (one card of 18), and wider than it.
        const repairable = tile.querySelector(`.${healthBarStyles.repairable}`);
        const damagedSection = tile.querySelector(`.${healthBarStyles.damaged}`);
        await expect(!!repairable, `${system} tile showing damage that can be repaired`).toBe(!!damagedSection);
        if (repairable && damagedSection) {
            const number = repairable.getBoundingClientRect();
            const section = damagedSection.getBoundingClientRect();
            await expect(number.left <= section.right && number.right >= section.left, `${system} tile's damage that can be repaired beneath its section`).toBe(true);
        }

        for (const badge of tile.querySelectorAll(`.${systemStyles.badge}`)) {
            await expect(getComputedStyle(badge).pointerEvents, `${badge.getAttribute('aria-label')} on the ${system} tile`).toBe('none');
        }

        // Lots of effects overlap one another, so another effect might be on top, but not the cards button.
        const effects = [...tile.querySelectorAll('button')].filter(button => button !== cardsButton);
        for (const other of effects) {
            const tapped = elementAtMiddleOf(other)?.closest('button');
            if (effects.length <= 6) {
                await expect(tapped, `${other.textContent} on the ${system} tile`).toBe(other);
            } else {
                await expect(tapped && tile.contains(tapped) && tapped !== cardsButton, `${other.textContent} on the ${system} tile`).toBe(true);
            }
        }
    }
};

/** On every tile, each effect has at least 24px to tap, and none of them overlap one another, or the health above. */
const expectEffectsClear = (canvasElement: HTMLElement) => {
    const overlap = (a: DOMRect, b: DOMRect) => Math.min(a.right, b.right) - Math.max(a.left, b.left) > 0.5
        && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 0.5;

    for (const list of canvasElement.querySelectorAll(`.${systemStyles.effects}`)) {
        const effects = [...list.querySelectorAll('button')].map(button => ({ button, rect: button.getBoundingClientRect() }));
        const health = [...list.parentElement!.querySelectorAll(`.${systemStyles.stats} *`)].map(element => element.getBoundingClientRect());

        for (const { button, rect } of effects) {
            expect(Math.min(rect.width, rect.height), button.ariaLabel!).toBeGreaterThanOrEqual(24);
            expect(effects.filter(other => other.button !== button && overlap(other.rect, rect)), `overlapping ${button.ariaLabel}`).toEqual([]);
            expect(health.filter(other => overlap(other, rect)), `health overlapping ${button.ariaLabel}`).toEqual([]);
        }
    }
};

/** The hull's tile has shields too, as dots along its border and a number. */
export const PhoneWidth: Story = {
    ...UI,
    play: ({ canvasElement }) => expectTilesFitAndOpenCards(canvasElement, 390, 844),
};

/** The shortest phone. */
export const ShortPhone: Story = {
    ...UI,
    play: ({ canvasElement }) => expectTilesFitAndOpenCards(canvasElement, 320, 568),
};

export const Tablet: Story = {
    ...UI,
    play: ({ canvasElement }) => expectTilesFitAndOpenCards(canvasElement, 768, 1024),
};

/** A window that's wider than it's tall has an upright screen in the middle of it. */
export const WideWindow: Story = {
    ...UI,
    play: ({ canvasElement }) => expectTilesFitAndOpenCards(canvasElement, 1200, 900),
};

/** Good, bad and neutral effects, some of them with levels. */
const mixedEffects: SystemEffectInstance[] = [
    { type: 'feedback', level: 3, progress: null },
    { type: 'auxPower', level: 1, progress: null },
    { type: 'disruptGeneration', level: 12, progress: null },
    { type: 'distributePowerGain', level: 2, progress: null },
    { type: 'reducedPower', level: 1, progress: null },
    { type: 'shieldScrambled', level: 5, progress: null },
    { type: 'drawPowerGain', level: 4, progress: null },
    { type: 'irradiated', level: 9, progress: null },
];

/** Every tile has the same number of effects, which go in two rows once there are too many to tap in one, clear of one another and of everything else on the tile. */
export const EffectCounts: StoryObj<ComponentProps<typeof Component> & { effectCount: number }> = {
    args: {
        ...UI.args,
        effectCount: 8,
    },
    argTypes: {
        effectCount: { control: { type: 'range', min: 0, max: mixedEffects.length } },
    },
    render: ({ effectCount, ...args }) => (
        <Component
            {...args}
            deckSize={18}
            systems={args.systems.map(system => ({ ...system, effects: mixedEffects.slice(0, effectCount) }))}
        />
    ),
    play: async ({ canvasElement }) => {
        await expectTilesFitAndOpenCards(canvasElement, 320, 568);
        expectEffectsClear(canvasElement);
    },
};

/** The most that fit in a single row. */
export const FourEffects: typeof EffectCounts = {
    ...EffectCounts,
    args: { ...EffectCounts.args, effectCount: 4 },
};

/** The fewest that need two rows, and an odd number, so the second isn't full. */
export const FiveEffects: typeof EffectCounts = {
    ...EffectCounts,
    args: { ...EffectCounts.args, effectCount: 5 },
};

/** The reactor's tile says which systems its next 4 cards are for, including any that have been rerouted, split or damaged. */
export const UpcomingDraws: Story = {
    ...UI,
    play: async ({ canvasElement }) => {
        const tile = canvasElement.querySelector('button[aria-label="View reactor cards"]')!.closest('li')!;
        await expect(within(tile).getByRole('img', { name: /^Next to draw/ }))
            .toHaveAccessibleName('Next to draw: hull; tactical (rerouted); science and tactical; none, as a card for engineer is damaged');
        await expect(within(canvasElement).getAllByRole('img', { name: /^Next to draw/ })).toHaveLength(1);
    },
};

/** How far, in pixels, everything sliding in the reactor's row of upcoming draws starts and ends from its own place. */
const getSlides = (row: HTMLElement) => row.getAnimations({ subtree: true })
    // Their colours change too, which are CSS transitions.
    .filter(animation => !('transitionProperty' in animation))
    .map(animation => (animation.effect as KeyframeEffect).getKeyframes().map(({ transform }) => transform === 'none' ? 0 : parseFloat((transform as string).replace('translateX(', ''))));

/** The properties of CSS transitions in the reactor's row of upcoming draws that change a little each frame, rather than in one step. */
const getFadingProperties = (row: HTMLElement) => row.getAnimations({ subtree: true })
    .flatMap(animation => 'transitionProperty' in animation && animation.effect!.getTiming().duration !== 0 ? [animation.transitionProperty] : []);

/** The reactor draws a card every second, so the rest move up its queue. */
export const UpcomingDrawsMoving: Story = {
    ...UI,
    render: function Render(args) {
        const [deck, setDeck] = useState<SystemCards['deck']>(reactorCards.deck);

        useEffect(() => {
            const interval = setInterval(() => setDeck(([drawn, ...rest]) => [...rest, { id: drawn.id, type: drawn.type }]), 1000);
            return () => clearInterval(interval);
        }, []);

        return <Component {...args} deckSize={18} systems={args.systems.map(system => system.system === 'reactor' ? { ...system, deck } : system)} />;
    },
    play: async ({ canvasElement }) => {
        const row = within(canvasElement).getByRole('img', { name: /^Next to draw/ });

        // All four, including the one that's new, move up a place, as the one that's been drawn moves out.
        let slides: number[][] = [];
        await waitFor(() => {
            slides = getSlides(row);
            return expect(slides).toHaveLength(5);
        }, { timeout: 3000, interval: 20 });
        const [[place]] = slides;
        await expect(place).toBeGreaterThan(0);
        await expect(slides).toEqual([[place, 0], [place, 0], [place, 0], [place, 0], [0, -place]]);

        // Their colours change too, but fading those would mean styling and painting every frame, unlike the slide.
        await expect(getFadingProperties(row)).toEqual([]);

        // It's gone once it's out.
        await waitFor(() => expect(getSlides(row)).toEqual([]), { timeout: 900, interval: 20 });
        await expect(row.querySelector('[aria-hidden="true"]:not(svg)')!.children).toHaveLength(4);
    },
};

/** With reduced motion preferred, they're in their new places straight away. */
export const UpcomingDrawsReducedMotion: Story = {
    ...UpcomingDrawsMoving,
    beforeEach: () => {
        const { matchMedia } = window;
        window.matchMedia = query => query === '(prefers-reduced-motion: reduce)' ? { ...matchMedia.call(window, query), matches: true } : matchMedia.call(window, query);
        return () => {
            window.matchMedia = matchMedia;
        };
    },
    play: async ({ canvasElement }) => {
        const row = within(canvasElement).getByRole('img', { name: /^Next to draw: hull/ });
        await waitFor(() => expect(row).toHaveAccessibleName(/^Next to draw: tactical/), { timeout: 3000, interval: 20 });
        await expect(getSlides(row)).toEqual([]);
    },
};

/** One card has been split to every system, so its icons are as small as they get. */
export const UpcomingDrawsSplitToAll: Story = {
    ...UI,
    args: {
        ...UI.args,
        systems: UI.args!.systems!.map(system => system.system !== 'reactor' ? system : {
            ...system,
            deck: [
                { id: 301, type: 'reactorPowerHull', extraTraits: { splitReactor: ExtraTraitType.RemoveOnPlay, splitHelm: ExtraTraitType.RemoveOnPlay, splitScience: ExtraTraitType.RemoveOnPlay, splitTactical: ExtraTraitType.RemoveOnPlay, splitEngineer: ExtraTraitType.RemoveOnPlay } },
                ...reactorCards.deck.slice(1),
            ],
        }),
    },
    play: ({ canvasElement }) => expectTilesFitAndOpenCards(canvasElement, 320, 568),
};

/** Repair capacity that's been picked up can be put back, and focus stays on it. It can't be spent on itself. */
export const PuttingRepairBack: Story = {
    ...UI,
    play: async ({ canvasElement }) => {
        const canvas = within(canvasElement);
        const repair = canvas.getByRole('button', { name: /^Repair capacity/ });
        await expect(repair).not.toHaveAttribute('aria-roledescription');
        repair.focus();
        await userEvent.keyboard('{Enter}');
        await expect(canvas.getByRole('button', { name: 'helm' })).toBeInTheDocument();
        await expect(canvas.getAllByRole('button', { name: /^Repair capacity/ })).toEqual([repair]);

        await userEvent.keyboard('{Escape}');
        await expect(canvas.queryByRole('button', { name: 'helm' })).toBeNull();
        await expect(repair).toHaveFocus();
    },
};

/** Dropping Expedite on a system opens that system's deck, and it's only played once a card is chosen there. Closing that keeps the card. */
export const Expedite: Story = {
    ...UI,
    args: {
        ...UI.args,
        cards: [{ id: 1, type: 'expedite' }],
        playCard: fn(),
    },
    render: args => <Component {...args} deckSize={18} />,
    play: async ({ args, canvasElement }) => {
        const page = within(canvasElement.ownerDocument.body);
        const helmTile = canvasElement.querySelector('button[aria-label="View helm cards"]')!.closest('li')!;

        const dropOnHelm = async () => {
            // Once it's been dropped, it's also shown where it was dropped for a moment.
            const card = (await page.findByText('Expedite', undefined, { timeout: 5_000 })).closest('[data-card]')!;
            const middleOf = (element: Element) => {
                const rect = element.getBoundingClientRect();
                return { clientX: rect.left + rect.width / 2, clientY: rect.top + rect.height / 2 };
            };
            const pointer = { isPrimary: true, button: 0, pointerId: 1 };
            const nextFrame = () => new Promise(resolve => setTimeout(resolve, 100));

            await fireEvent.pointerDown(card, { ...pointer, ...middleOf(card) });
            await fireEvent.pointerMove(canvasElement.ownerDocument, { ...pointer, clientX: 0, clientY: 0 });
            await nextFrame();
            await fireEvent.pointerMove(canvasElement.ownerDocument, { ...pointer, ...middleOf(helmTile) });
            await nextFrame();
            await fireEvent.pointerUp(canvasElement.ownerDocument, { ...pointer, ...middleOf(helmTile) });
            // dnd-kit ignores clicks for the first 50ms after a drop.
            await nextFrame();
        };

        await dropOnHelm();
        await expect(await page.findByText('Choose helm\'s next card')).toBeInTheDocument();
        await userEvent.click(page.getByRole('button', { name: 'Close' }));
        await expect(args.playCard).not.toHaveBeenCalled();

        await dropOnHelm();
        const deck = await page.findByRole('list', { name: 'Deck' });
        const pivot = deck.children[2] as HTMLElement;
        (pivot.querySelector('[tabindex="0"]') as HTMLElement).focus();
        await userEvent.click(within(pivot).getByRole('button', { name: 'Draw next', hidden: true }));

        await expect(args.playCard).toHaveBeenCalledTimes(1);
        await expect(args.playCard).toHaveBeenCalledWith(1, 'expedite', 'system', 'helm:104');
    },
};
