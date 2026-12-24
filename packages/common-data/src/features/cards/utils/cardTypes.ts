import { cardDefinitions, type CardType } from './cardDefinitions';

/** Every type of card there is. */
export const cardTypes = Object.keys(cardDefinitions) as readonly CardType[];
