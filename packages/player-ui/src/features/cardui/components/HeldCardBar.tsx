import { Button } from 'common-ui/components/Button';
import { getCardDefinition } from 'common-ui/features/cards/utils/getUiCardDefinition';
import { FC } from 'react';
import { ChoiceBar } from './ChoiceBar';
import { ActiveInfo, useOverTargetId, useTapToPlay } from './DragCardProvider';

type Props = {
    card: ActiveInfo;
};

function getPrompt(card: ActiveInfo, { findTarget, canSpend }: Pick<ReturnType<typeof useTapToPlay>, 'findTarget' | 'canSpend'>) {
    if (card.isAlternateDrag) {
        return 'Choose a system to repair';
    }

    // Only weapons have anything to spend a card on.
    if (!card.isUnaffordable && canSpend(card)) {
        return findTarget(card, card.targetType) ? 'Choose a target, or a weapon to charge' : 'Choose a weapon to charge';
    }

    switch (card.targetType) {
        case 'location': return 'Choose where';
        case 'ship': return 'Choose near which ship';
        case 'system': return 'Choose a system';
        default: return 'Choose a target';
    }
}

/** Shown once a card in a hand, or a loaded weapon, has been picked up by tapping, as its target comes next. */
export const HeldCardBar: FC<Props> = ({ card }) => {
    const tapToPlay = useTapToPlay();
    const { release, playOn } = tapToPlay;
    const chosenTargetId = useOverTargetId();

    const name = card.isAlternateDrag ? undefined : (card.definition ?? getCardDefinition(card.cardType)).name;

    // On a map, pressing somewhere first shows what the card would do there.
    const { targetType } = card;
    const isOnMap = targetType === 'location' || targetType === 'ship';

    return (
        <ChoiceBar name={name} prompt={getPrompt(card, tapToPlay)} onCancel={() => release()}>
            {isOnMap && (
                <Button
                    palette="good"
                    disabled={chosenTargetId === null}
                    onClick={event => chosenTargetId !== null && playOn(card, chosenTargetId, { targetType }, event.currentTarget)}
                >
                    Play here
                </Button>
            )}
        </ChoiceBar>
    );
};
