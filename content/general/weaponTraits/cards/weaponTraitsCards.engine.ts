import { CrewRoleName } from 'common-data/features/ships/types/CrewRole';
import { defineEngineCards } from 'engine/content/EngineContent';
import { cards as sharedCards, glitchDamage } from './weaponTraitsCards.shared';
import type { CardParameters } from 'common-data/features/cards/types/CardParameters';
import type { CardType } from 'common-data/features/cards/utils/cardDefinitions';
import type { CardEvaluator } from 'engine/ai/types';
import type { GameState } from 'engine/state/GameState';
import type { Ship } from 'engine/state/Ship';

/** A Glitch card's play: it damages its own station's system. */
function glitch(role: CrewRoleName) {
    return (_gameState: GameState, ship: Ship, parameters: CardParameters) => {
        ship.getSystem(role).applyDamage.invoke(parameters.damage ?? glitchDamage);
        return true;
    };
}

/** The AI plays a Glitch card to clear it from the hand, though it's worth less than anything useful. */
function glitchEvaluator(cardType: CardType): CardEvaluator {
    return card => [{
        score: 25,
        cost: card.getParameter('cost'),
        action: { kind: 'playCard', cardId: card.id, cardType, targetType: 'no-target', targetId: '' },
    }];
}

export const cards = defineEngineCards(sharedCards, {
    glitchHelm: { play: glitch('helm'), aiEvaluator: glitchEvaluator('glitchHelm') },
    glitchScience: { play: glitch('science'), aiEvaluator: glitchEvaluator('glitchScience') },
    glitchTactical: { play: glitch('tactical'), aiEvaluator: glitchEvaluator('glitchTactical') },
    glitchEngineer: { play: glitch('engineer'), aiEvaluator: glitchEvaluator('glitchEngineer') },
});
