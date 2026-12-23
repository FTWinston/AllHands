import { cardDefinitions, CardType } from 'common-data/features/cards/utils/cardDefinitions';
import { expect } from 'storybook/test';
import { Card } from './Card';
import type { Meta, StoryObj } from '@storybook/react-vite';

const cardTypes = Object.keys(cardDefinitions) as CardType[];

/** The smallest a card's text should have to shrink to, in pixels, to fit on the card once it's zoomed in. */
const smallestText = 12;

/** Browsers don't all lay text out quite the same, so a card this close to the smallest size could be either side of it. */
const leeway = 0.25;

/** Cards whose text is still too long. Take one off once it's been shortened, and don't add any more. */
const tooLong = new Set<CardType>([
    'hullVolatileEmitter', 'slowAndSteady', 'punchIt', 'overdrive', 'juke', 'snapRoll', 'drift', 'patternAlpha', 'patternBeta', 'patternGamma',
    'broadside', 'lockOn', 'standOff', 'holdFast', 'whipRound', 'orbit', 'interpose', 'shadow', 'workTheAngleBow', 'workTheAnglePort',
    'workTheAngleStarboard', 'pirouette', 'attackRun', 'capacitorBypass', 'steadyFire', 'photonicCannon', 'acquireLock', 'calledShot', 'alphaStrike',
    'siegeLance', 'tractorBeam', 'logicBomb', 'tetryonScan', 'coherentTetryonScan', 'coherentChronitonScan', 'invertedAntiprotonScan',
    'phasedChronitonScan', 'sensorGhost', 'focusShields', 'autoDestruct', 'paintTarget',

    // What the deflector fires. These are put together from its parts, so shortening a phrase in deflectors.ui.tsx shortens many of them.
    'deflectorPhasedAntiprotonBeam', 'deflectorPhasedAntiprotonBurst', 'deflectorPhasedAntiprotonField', 'deflectorPhasedTetryonBeam',
    'deflectorPhasedTetryonPulse', 'deflectorPhasedTetryonBurst', 'deflectorPhasedTetryonField', 'deflectorPhasedChronitonBurst',
    'deflectorPhasedChronitonField', 'deflectorPhasedPolaronField', 'deflectorCoherentAntiprotonBeam', 'deflectorCoherentAntiprotonBurst',
    'deflectorCoherentAntiprotonField', 'deflectorCoherentTetryonBeam', 'deflectorCoherentTetryonPulse', 'deflectorCoherentTetryonBurst',
    'deflectorCoherentTetryonField', 'deflectorCoherentChronitonBeam', 'deflectorCoherentChronitonBurst', 'deflectorCoherentChronitonField',
    'deflectorCoherentGravitonField', 'deflectorCoherentPolaronBeam', 'deflectorCoherentPolaronBurst', 'deflectorCoherentPolaronField',
    'deflectorInvertedAntiprotonField', 'deflectorInvertedTetryonBeam', 'deflectorInvertedTetryonBurst', 'deflectorInvertedTetryonField',
    'deflectorInvertedChronitonBeam', 'deflectorInvertedChronitonBurst', 'deflectorInvertedChronitonField', 'deflectorInvertedGravitonField',
    'deflectorModulatedAntiprotonBeam', 'deflectorModulatedAntiprotonBurst', 'deflectorModulatedAntiprotonField', 'deflectorModulatedTetryonBeam',
    'deflectorModulatedTetryonPulse', 'deflectorModulatedTetryonBurst', 'deflectorModulatedTetryonField', 'deflectorModulatedChronitonBeam',
    'deflectorModulatedChronitonBurst', 'deflectorModulatedChronitonField', 'deflectorModulatedGravitonField', 'deflectorModulatedPolaronBeam',
    'deflectorModulatedPolaronBurst', 'deflectorModulatedPolaronField',
]);

/** How big each card's text is, once it's been shrunk to fit. */
const getTextSizes = (canvasElement: HTMLElement) => cardTypes.map((type) => {
    const text = canvasElement.querySelector(`[data-type="${type}"] [class*="_description_"] > *`)!;
    return { type, size: parseFloat(getComputedStyle(text).fontSize) };
});

const meta: Meta = {
    title: 'common-ui/features/cards/Card Text Size',
    parameters: {
        // Checking every card at once is slow enough to time out, and other stories check them.
        a11y: { test: 'off' },
        docs: {
            description: {
                component: 'Every card there is, as big as it gets when zoomed in on a phone, to check that none has so much text that it\'s too small to read.',
            },
        },
    },
};

export default meta;

export const EveryCard: StoryObj = {
    render: () => (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5em' }}>
            {cardTypes.map(type => <div key={type} data-type={type}><Card type={type} /></div>)}
        </div>
    ),
    play: async ({ canvasElement }) => {
        // Text is shrunk to fit again once its font has loaded.
        await document.fonts.ready;
        await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));

        const sizes = getTextSizes(canvasElement);
        const describe = ({ type, size }: { type: CardType; size: number }) => `${type}: ${size.toFixed(1)}px`;

        // If this fails, shorten the card's text (see content/README.md).
        await expect(sizes.filter(({ type, size }) => size < smallestText - leeway && !tooLong.has(type)).map(describe)).toEqual([]);

        // If this fails, the card isn't too long any more, so take it off the list above.
        await expect(sizes.filter(({ type, size }) => size > smallestText + leeway && tooLong.has(type)).map(describe)).toEqual([]);
    },
};
