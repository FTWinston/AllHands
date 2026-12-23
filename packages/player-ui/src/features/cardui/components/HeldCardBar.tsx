import { Button } from 'common-ui/components/Button';
import { getCardDefinition } from 'common-ui/features/cards/utils/getUiCardDefinition';
import { FC, useEffect, useId, useRef } from 'react';
import { ActiveCardInfo, useOverTargetId, useTapToPlay } from './DragCardProvider';
import styles from './HeldCardBar.module.css';

type Props = {
    card: ActiveCardInfo;
};

function getPrompt(card: ActiveCardInfo) {
    if (card.isAlternateDrag) {
        return 'Choose a system to repair';
    }

    switch (card.targetType) {
        case 'location': return 'Choose where';
        case 'ship': return 'Choose near which ship';
        case 'system': return 'Choose a system';
        default: return 'Choose a target';
    }
}

/** Shown over the foot of the hand once a card has been picked up by tapping, to say that its target comes next, and let it be put back. */
export const HeldCardBar: FC<Props> = ({ card }) => {
    const { release, playOn } = useTapToPlay();
    const chosenTargetId = useOverTargetId();
    const promptId = useId();
    const ref = useRef<HTMLDivElement>(null);

    // Has a screen reader say what to do next, and a keyboard carry on from here.
    useEffect(() => ref.current?.focus({ preventScroll: true }), [card]);

    const name = card.isAlternateDrag ? null : (card.definition ?? getCardDefinition(card.cardType)).name;

    // On a map, pressing somewhere first shows what the card would do there.
    const { targetType } = card;
    const isOnMap = targetType === 'location' || targetType === 'ship';

    return (
        <div ref={ref} className={styles.bar} role="group" aria-labelledby={promptId} tabIndex={-1}>
            <div id={promptId} className={styles.text}>
                {name && <span className={styles.name}>{name}</span>}
                {' '}
                <span>{getPrompt(card)}</span>
            </div>

            {isOnMap && (
                <Button
                    palette="good"
                    disabled={chosenTargetId === null}
                    onClick={() => chosenTargetId !== null && playOn(card, chosenTargetId, { targetType }, ref.current!)}
                >
                    Play here
                </Button>
            )}
            <Button palette="grey" onClick={() => release()}>Cancel</Button>
        </div>
    );
};
