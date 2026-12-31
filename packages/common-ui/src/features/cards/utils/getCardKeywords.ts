import { SystemEffectType } from 'common-data/features/ships/utils/systemEffectDefinitions';
import { Keyword } from '../components/Keyword';
import { CardDescription } from '../types/UICardDefinition';
import { findElementProps } from './findElementProps';

/** The status effects that a card's text names with `Keyword`, each once, in order. */
export const getCardKeywords = (description: CardDescription['description']): SystemEffectType[] => [...new Set(findElementProps(description, Keyword).map(({ effect }) => effect))];
