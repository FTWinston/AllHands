import { weapon } from 'content/systems/tactical/cards/tacticalCards.engine';
import { defineEngineCards } from 'engine/content/EngineContent';
import { cards as sharedCards } from './lastShuttleOutCards.shared';

export const cards = defineEngineCards(sharedCards, {
    gridCannon: weapon('gridCannon'),
});
