import { CardType, cardDefinitions } from 'common-data/features/cards/utils/cardDefinitions';
import { isValidElement, ReactNode } from 'react';
import { describe, expect, it } from 'vitest';
import { getSystemEffectDefinition } from '../../../utils/getUiSystemEffectDefinition';
import { Keyword } from '../components/Keyword';
import { Parameter } from '../components/Parameter';
import { Trait } from '../components/Trait';
import { findElementProps } from './findElementProps';
import { getCardDefinition } from './getUiCardDefinition';

/** The words of a description, leaving out what its components show. */
function getPlainText(node: ReactNode): string {
    if (typeof node === 'string') {
        return node;
    }

    if (Array.isArray(node)) {
        return node.map(child => getPlainText(child as ReactNode)).join('');
    }

    return isValidElement(node) ? getPlainText((node.props as { children?: ReactNode }).children) : '';
}

describe('getUiCardDefinition', () => {
    const allCardTypes = Object.keys(cardDefinitions) as CardType[];

    it.each(allCardTypes)('%s description displays the correct traits', (cardType) => {
        const uiDef = getCardDefinition(cardType);
        const expectedTraits = uiDef.traits ?? [];

        const displayedTraits = findElementProps(uiDef.description, Trait)
            .filter(props => props.external !== true)
            .map(props => props.trait);

        expect(displayedTraits).toEqual(expectedTraits);
    });

    // One that isn't there would be shown as 0.
    it.each(allCardTypes)('%s description only displays parameters the card has', (cardType) => {
        const uiDef = getCardDefinition(cardType);

        const missing = findElementProps(uiDef.description, Parameter)
            .map(props => props.name)
            .filter(name => !(name in uiDef.parameters));

        expect(missing).toEqual([]);
    });

    it.each(allCardTypes)('%s description only uses keywords that are explained', (cardType) => {
        const unexplained = findElementProps(getCardDefinition(cardType).description, Keyword)
            .map(props => props.effect)
            .filter(effect => !getSystemEffectDefinition(effect).keyword);

        expect(unexplained).toEqual([]);
    });

    // Tractor Beam's only mention is of the held ship's Momentum, and it has plenty of traits to explain already.
    it.each(allCardTypes.filter(cardType => cardType !== 'tractorBeam'))('%s description uses Keyword wherever it mentions Lock or Momentum', (cardType) => {
        // Lock On is a card.
        expect(getPlainText(getCardDefinition(cardType).description)).not.toMatch(/\bMomentum\b|\bLock\b(?! On)/);
    });
});
