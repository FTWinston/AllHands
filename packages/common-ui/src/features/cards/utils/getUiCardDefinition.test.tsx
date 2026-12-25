import { CardType, cardDefinitions } from 'common-data/features/cards/utils/cardDefinitions';
import { FC, isValidElement, ReactNode } from 'react';
import { describe, expect, it } from 'vitest';
import { Parameter } from '../components/Parameter';
import { Trait } from '../components/Trait';
import { getCardDefinition } from './getUiCardDefinition';

/** Recursively walk a React element tree and collect the props of every use of the given component. */
function findProps<TProps>(node: ReactNode, component: FC<TProps>): TProps[] {
    if (Array.isArray(node)) {
        return node.flatMap(child => findProps(child, component));
    }

    if (!isValidElement(node)) {
        return [];
    }

    const { children } = node.props as { children?: ReactNode };
    const found = findProps(children, component);
    return node.type === component ? [node.props as TProps, ...found] : found;
}

describe('getUiCardDefinition', () => {
    const allCardTypes = Object.keys(cardDefinitions) as CardType[];

    it.each(allCardTypes)('%s description displays the correct traits', (cardType) => {
        const uiDef = getCardDefinition(cardType);
        const expectedTraits = uiDef.traits ?? [];

        const displayedTraits = findProps(uiDef.description, Trait)
            .filter(props => props.external !== true)
            .map(props => props.trait);

        expect(displayedTraits).toEqual(expectedTraits);
    });

    // One that isn't there would be shown as 0.
    it.each(allCardTypes)('%s description only displays parameters the card has', (cardType) => {
        const uiDef = getCardDefinition(cardType);

        const missing = findProps(uiDef.description, Parameter)
            .map(props => props.name)
            .filter(name => !(name in uiDef.parameters));

        expect(missing).toEqual([]);
    });
});
