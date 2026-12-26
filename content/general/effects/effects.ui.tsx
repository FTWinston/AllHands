import { EffectLevel } from 'common-ui/components/EffectLevelContext';
import { defineUiContent } from 'common-ui/content/UiContent';
import { default as DamagedCardIcon } from './damaged-card.svg?react';
import { default as DisruptGenerationIcon } from './disrupt-generation.svg?react';
import { effectsShared } from './effects.shared';
import { default as FeedbackIcon } from './feedback.svg?react';
import { default as ReactorBreachIcon } from './reactor-breach.svg?react';
import { default as ShieldScrambledIcon } from './shield-scrambled.svg?react';

export const effectsUi = defineUiContent({
    shared: effectsShared,
    effects: {
        shieldScrambled: {
            name: 'Shields Scrambled',
            description: <>
                The shields have been scrambled, so the next
                {' '}
                <EffectLevel />
                {' '}
                hull cards that would tune them don't.
            </>,
            image: ShieldScrambledIcon,
        },
        damagedCard: {
            name: 'Damaged Card',
            description: <>The next card due to be drawn is damaged.</>,
            image: DamagedCardIcon,
        },
        disruptGeneration: {
            name: 'Disrupted',
            description: <>
                This system is being disrupted, and will skip its next
                {' '}
                <EffectLevel />
                {' '}
                card draws.
            </>,
            image: DisruptGenerationIcon,
        },
        feedback: {
            name: 'Feedback',
            description: <>
                This system will take
                {' '}
                <EffectLevel />
                {' '}
                damage every time it draws a card.
            </>,
            image: FeedbackIcon,
        },
        reactorBreach: {
            name: 'Reactor Breach',
            description: <>The reactor has breached, and the ship will be destroyed. This can't be removed or delayed.</>,
            image: ReactorBreachIcon,
        },
    },
});
