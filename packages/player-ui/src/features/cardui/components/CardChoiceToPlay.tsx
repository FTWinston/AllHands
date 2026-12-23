import { Snapshot } from '@colyseus/react';
import { CardType } from 'common-data/features/cards/utils/cardDefinitions';
import { Button } from 'common-ui/components/Button';
import { classNames } from 'common-ui/utils/classNames';
import { FC, useId, useState } from 'react';
import { usePromptFocus } from 'src/hooks/usePromptFocus';
import { moveBetweenCards } from '../utils/moveBetweenCards';
import styles from './CardChoiceToPlay.module.css';
import { useActiveCard } from './DragCardProvider';
import { DraggableCard } from './DraggableCard';

type Props = {
    cardId: number;
    cardTypes: Snapshot<CardType[]>;
    availablePower: number;
    onCancel: () => void;
};

export const CardChoiceToPlay: FC<Props> = ({ cardId, cardTypes, availablePower, onCancel }) => {
    const activeCard = useActiveCard();
    const titleId = useId();
    const [root, setRoot] = useState<HTMLElement | null>(null);
    usePromptFocus(root);

    return (
        // eslint-disable-next-line jsx-a11y/no-noninteractive-element-interactions -- Only listens to the keyboard on behalf of what's in it.
        <div
            ref={setRoot}
            tabIndex={-1}
            role="group"
            aria-labelledby={titleId}
            className={classNames(styles.choiceRoot, activeCard ? styles.choiceRootActive : null)}
            onKeyDown={(event) => {
                moveBetweenCards(event);

                // While one of the cards is held, this only puts that card back.
                if (event.key === 'Escape' && !activeCard) {
                    onCancel();
                }
            }}
        >
            <h2 id={titleId} className={styles.title}>Play one card:</h2>
            <div
                className={styles.cards}
                style={{
                    // @ts-expect-error CSS custom property
                    '--numCards': cardTypes.length,
                }}
            >
                {cardTypes.map((cardType, index) => (
                    <DraggableCard
                        key={cardType}
                        id={cardId}
                        elementId={`${cardId}-choice${index}`}
                        type={cardType}
                        availablePower={availablePower}
                        index={index}
                        className={styles.card}
                    />
                ))}
            </div>

            <Button onClick={onCancel} className={styles.cancelButton}>Cancel</Button>
        </div>
    );
};
