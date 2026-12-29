import { describeDistance } from 'common-data/features/space/utils/cells';
import { defineUiContent } from 'common-ui/content/UiContent';
import { Trait } from 'common-ui/features/cards/components/Trait';
import { default as ExampleIcon } from 'common-ui/icons/exampleIcon.svg?react';
import { deflectorBurstRadius, deflectorShieldDampening, getDeflectorOutcome, mapDeflectorCards, type DeflectorOutcome, type DeflectorParts } from './deflectorParts.shared';
import { deflectorsShared } from './deflectors.shared';
import type { DeflectorEffectSubstance } from 'common-data/features/cards/types/CardDefinition';

/** What a deflector's effect does to the systems (or ships) described by `where`, for each substance: to hostile ships, and inverted, to friendly ones. */
const substancePhrases: Record<DeflectorEffectSubstance, { hostile: (where: string, level: number | null) => string; friendly: (where: string, level: number | null) => string }> = {
    Antiproton: {
        hostile: (where, level) => `Raises damage to ${where} by ${level}%`,
        friendly: (where, level) => `Cuts damage to ${where} by ${level}%`,
    },
    Tetryon: {
        hostile: (where, level) => `Makes shots at ${where} ${level}% more accurate`,
        friendly: (where, level) => `Makes shots at ${where} ${level}% less accurate`,
    },
    Chroniton: {
        hostile: where => `Makes ${where} fail every other draw`,
        friendly: where => `Makes every other draw of ${where} bring an extra card`,
    },
    Polaron: {
        hostile: (where, level) => `Takes ${level} power from ${where}`,
        friendly: (where, level) => `Gives ${where} ${level} extra power`,
    },
    Graviton: {
        hostile: (where, level) => `Slows maneuvers of ${where} by ${level}%`,
        friendly: (where, level) => `Speeds up maneuvers of ${where} by ${level}%`,
    },
};

/** Which ships a deflector hits. */
function describeShips(outcome: DeflectorOutcome) {
    if (outcome.ships === 'zone') {
        return `each ${outcome.friendly ? 'friendly' : 'hostile'} ship in it`;
    }

    if (outcome.ships === 'target') {
        return outcome.friendly ? 'your ship' : 'the target';
    }

    return outcome.friendly
        ? `your ship and each friendly ship within ${describeDistance(deflectorBurstRadius)} of it`
        : `each hostile ship within ${describeDistance(deflectorBurstRadius)} of yours`;
}

/** Which systems of which ships a deflector hits. */
function describeWhere(outcome: DeflectorOutcome) {
    const ships = describeShips(outcome);

    switch (outcome.systems) {
        case 'helm':
            return ships;
        case 'all':
            return outcome.ships === 'target' ? `all ${ships}'s systems` : `every system of ${ships}`;
        case 'one':
            return outcome.friendly
                ? `one system of ${ships} (the kind scanned, if any)`
                : `one system of ${ships} (the one scanned, if any)`;
    }
}

/** What a deflector does to the shields of the ships it hits, if anything, as a sentence. */
function describeShields(outcome: DeflectorOutcome) {
    const { shields } = outcome;
    if (!shields) {
        return '';
    }

    const whose = outcome.ships === 'target' ? `${describeShips(outcome)}'s` : 'their';
    const percent = Math.round(shields.percent * 10) / 10;
    const each = outcome.ships === 'zone' ? ' each second' : '';

    return shields.restores
        ? ` Restores ${percent}% of ${whose} shields${each}.`
        : ` Drains ${percent}% of ${whose} shields${each}, and scrambles their tuning.`;
}

/** Make the first letter of a phrase lower case, so that it can carry on a sentence. */
function lowerFirst(text: string) {
    return text.charAt(0).toLowerCase() + text.slice(1);
}

/**
 * Describe what a deflector loaded with the given parts does, with its numbers, e.g. "Raises damage to all the target's systems by 20% for 15 seconds."
 * A field's is described by what it does to every ship inside it, e.g. "For 20 seconds, a field around the target raises damage to every system of each hostile ship in it by 20%."
 */
export function describeDeflector(parts: DeflectorParts) {
    const outcome = getDeflectorOutcome(parts);
    const phrases = substancePhrases[parts.substance];
    const effect = (outcome.friendly ? phrases.friendly : phrases.hostile)(describeWhere(outcome), outcome.level);
    const shields = outcome.friendly
        ? ''
        : outcome.weakenedByShields
            ? ` Shields cut it by up to ${Math.round(deflectorShieldDampening * 100)}%.`
            : ' Ignores shields.';

    if (outcome.fieldDuration !== null) {
        const around = outcome.friendly ? 'your ship' : 'the target';
        return `For ${outcome.fieldDuration / 1000} seconds, a field around ${around} ${lowerFirst(effect)}.${describeShields(outcome)}${shields}`;
    }

    return `${effect} for ${outcome.duration / 1000} seconds.${describeShields(outcome)}${shields}`;
}

export const deflectorsUi = defineUiContent({
    shared: deflectorsShared,
    // Each combination of parts' deflector card is named after its parts, and described by what they do.
    cards: mapDeflectorCards(parts => ({
        name: `${parts.modifier} ${parts.substance} ${parts.delivery}`,
        description: <>
            <Trait trait="expendable" />
            {' '}
            {describeDeflector(parts)}
        </>,
        image: <ExampleIcon />,
    })),
});
