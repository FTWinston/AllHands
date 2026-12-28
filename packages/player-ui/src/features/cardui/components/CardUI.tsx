import { Snapshot } from '@colyseus/react';
import { ChoiceCardDefinition } from 'common-data/features/cards/types/CardDefinition';
import { CardInstance } from 'common-data/features/cards/types/CardInstance';
import { CardTargetType } from 'common-data/features/cards/types/CardTargetType';
import { CardType } from 'common-data/features/cards/utils/cardDefinitions';
import { getCardDefinition } from 'common-ui/features/cards/utils/getUiCardDefinition';
import { resolveParameter } from 'common-ui/types/resolveParameters';
import { FC, PropsWithChildren, useCallback, useState } from 'react';
import { isCardDamaged } from '../utils/cardTraits';
import { CardChoiceToPlay } from './CardChoiceToPlay';
import { CardDropTarget } from './CardDropTarget';
import { CardHand } from './CardHand';
import { CoachingBanner } from './CoachingBanner';
import { DragCardProvider } from './DragCardProvider';
import { HandSpace } from './HandSpace';
import type { CoachingInfo } from 'common-data/features/space/types/CoachingInfo';

type Props = PropsWithChildren<{
    availablePower: number;
    playCard: (cardId: number, cardType: CardType, targetType: CardTargetType, targetId: string) => void;
    cardHand: Snapshot<CardInstance[]>;
    onAlternateDrop?: (targetId: string) => void;
    /**
     * Determines whether a given card in the hand should be visually highlighted, e.g. to indicate that
     * playing it would have some notable effect. Different consumers of CardUI can supply their own logic here.
     */
    isCardHighlighted?: (card: Snapshot<CardInstance>) => boolean;
    /**
     * Says why a given card in the hand can't be played now, in a few words, for reasons other than its cost, e.g. needing something to target. Null if it can be.
     * A card that can't be is outlined in red, gives the reason once it's zoomed in, and is refused straight away if played (though it can still be discarded). Omitted, every card can be.
     */
    getCardProblem?: (card: Snapshot<CardInstance>) => string | null;
    /** A hint for this crew member, shown above the hand. Any card that it's about stands out. */
    coaching?: CoachingInfo | null;
    /** Whether the children carry on behind the hand, as a map does, so a hint can go over them too. */
    isBehindHand?: boolean;
}>;

type ChoiceInfo = {
    choiceCardId: number;
    options: Snapshot<CardType[]>;
};

/**
 * The full UI for displaying and interacting with a hand of cards.
 * Any CardDropTarget components these cards should interact with should be nested within this component.
 */
export const CardUI: FC<Props> = ({ playCard, cardHand, availablePower, children, onAlternateDrop, isCardHighlighted, getCardProblem, coaching, isBehindHand }) => {
    const [playChoice, setPlayChoice] = useState<ChoiceInfo | null>(null);

    // The card can be discarded or damaged while choosing, and then there's nothing left to choose for.
    const choiceCard = cardHand.find(card => card.id === playChoice?.choiceCardId);
    if (playChoice && (!choiceCard || isCardDamaged(choiceCard))) {
        setPlayChoice(null);
    }

    const dropCard = useCallback((cardId: number, cardType: CardType, targetType: CardTargetType, targetId: string) => {
        if (targetType === 'choice') {
            const choiceCardDefinition = getCardDefinition(cardType) as Snapshot<ChoiceCardDefinition>;

            // Only show the choice if the player has enough power to do so.
            const cost = resolveParameter('cost', choiceCardDefinition.parameters, cardHand.find(card => card.id === cardId)?.modifiers);
            if (availablePower >= cost) {
                setPlayChoice({
                    choiceCardId: cardId,
                    options: choiceCardDefinition.cards,
                });
            }
        } else {
            setPlayChoice(null);
            playCard(cardId, cardType, targetType, targetId);
        }
    }, [playCard, availablePower, cardHand]);

    return (
        <DragCardProvider onCardDropped={dropCard} onAlternateDrop={onAlternateDrop}>
            <CardDropTarget
                id="noTarget"
                targetType="no-target"
            />
            <CardDropTarget
                id="choiceTarget"
                targetType="choice"
            />

            {children}

            <CoachingBanner coaching={coaching} overlaid={isBehindHand} />

            <HandSpace />

            {playChoice && (
                <CardChoiceToPlay
                    cardId={playChoice.choiceCardId}
                    cardTypes={playChoice.options}
                    availablePower={availablePower}
                    onCancel={() => setPlayChoice(null)}
                />
            )}

            <CardHand
                cards={cardHand}
                availablePower={availablePower}
                shiftDown={!!playChoice}
                isCardHighlighted={isCardHighlighted}
                getCardProblem={getCardProblem}
                coachedCardType={coaching?.cardType}
            />
        </DragCardProvider>
    );
};
