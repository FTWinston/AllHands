import { Snapshot } from '@colyseus/react';
import { CardInstance } from 'common-data/features/cards/types/CardInstance';
import { classNames } from 'common-ui/utils/classNames';
import { FC } from 'react';
import { useArrayChanges } from 'src/hooks/useArrayChanges';
import styles from './CardHand.module.css';
import { handAttributes } from './DragCardProvider';
import { DraggableCard } from './DraggableCard';

type Props = {
    cards: Snapshot<CardInstance[]>;
    availablePower: number;
    shiftDown?: boolean;
    isCardHighlighted?: (card: Snapshot<CardInstance>) => boolean;
    getCardProblem?: (card: Snapshot<CardInstance>) => string | null;
};

const getCardId = (card: Snapshot<CardInstance>) => card.id;

export const CardHand: FC<Props> = ({ cards, availablePower, shiftDown, isCardHighlighted, getCardProblem }) => {
    const { knownItems: knownCards, currentItemIds: inHandCardIds, removingItemIds: removingCardIds } = useArrayChanges(cards, getCardId);

    return (
        <div
            {...handAttributes}
            // It's just off the screen, so a keyboard mustn't get to it.
            inert={shiftDown}
            className={classNames(styles.hand, shiftDown ? styles.handShiftedDown : null)}
            style={{
                // @ts-expect-error CSS custom property
                '--numCards': knownCards.length,
            }}
        >
            {knownCards.map((card, index) => (
                <DraggableCard
                    key={card.id}
                    id={card.id}
                    type={card.type}
                    availablePower={availablePower}
                    index={index}
                    leaving={removingCardIds.has(card.id)}
                    modifiers={card.modifiers}
                    extraTraits={card.extraTraits}
                    highlighted={isCardHighlighted?.(card)}
                    problem={getCardProblem?.(card)}
                    className={classNames(
                        styles.card,
                        removingCardIds.has(card.id) ? styles.removing : inHandCardIds.has(card.id) ? null : styles.adding
                    )}
                />
            ))}
        </div>
    );
};
