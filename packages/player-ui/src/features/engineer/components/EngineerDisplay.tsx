import { Snapshot, IArray } from '@colyseus/react';
import { SystemCardChoice } from 'common-data/features/cards/types/CardDefinition';
import { CardInstance } from 'common-data/features/cards/types/CardInstance';
import { CardTargetType } from 'common-data/features/cards/types/CardTargetType';
import { CardType } from 'common-data/features/cards/utils/cardDefinitions';
import { ShipSystem } from 'common-data/features/ships/types/ShipSystem';
import { Screen } from 'common-ui/components/Screen';
import crewStyles from 'common-ui/CrewColors.module.css';
import { getCardDefinition } from 'common-ui/features/cards/utils/getUiCardDefinition';
import { ComponentProps, useCallback, useState } from 'react';
import { CardUI } from 'src/features/cardui/components/CardUI';
import { useRootClassName } from 'src/hooks/useRootClassName';
import { CrewHeader } from '../../header';
import { HullSystemInfo, SystemInfo } from './System';
import { SystemCards } from './SystemCardsDialog';
import { SystemList } from './SystemList';
import type { CoachingInfo } from 'common-data/features/space/types/CoachingInfo';

type Props = Omit<ComponentProps<typeof CrewHeader>, 'crew' | 'handSize'> & {
    power: number;
    playCard: (cardId: number, cardType: CardType, targetType: CardTargetType, targetId: string) => void;
    repair: (system: ShipSystem) => void;
    cards: Snapshot<CardInstance[]>;
    /** A hint for this crew member, if there is one. */
    coaching?: CoachingInfo | null;
    systems: IArray<(SystemInfo | HullSystemInfo) & SystemCards>;
    repairCapacity: number;
    maxRepairCapacity: number;
};

/** A card that has been dropped on a system, but isn't played until one of that system's cards is chosen for it. */
type PendingChoice = {
    cardId: number;
    cardType: CardType;
    system: ShipSystem;
    choosing: SystemCardChoice;
};

export const EngineerDisplay = (props: Props) => {
    const { cards, coaching, systems, playCard, repair, repairCapacity, maxRepairCapacity, ...headerProps } = props;

    useRootClassName(crewStyles.engineer);

    // Kept once the choice is made or cancelled, so that the dialog's contents don't change as it fades out.
    const [choice, setChoice] = useState<PendingChoice | null>(null);
    const [isChoosing, setChoosing] = useState(false);

    const playOrChoose = useCallback((cardId: number, cardType: CardType, targetType: CardTargetType, targetId: string) => {
        const definition = getCardDefinition(cardType);
        if (targetType === 'system' && definition.targetType === 'system' && definition.choosesCard) {
            setChoice({ cardId, cardType, system: targetId as ShipSystem, choosing: definition.choosesCard });
            setChoosing(true);
        } else {
            playCard(cardId, cardType, targetType, targetId);
        }
    }, [playCard]);

    const chooseCard = (chosenCardId: number) => {
        if (choice) {
            playCard(choice.cardId, choice.cardType, 'system', `${choice.system}:${chosenCardId}`);
        }
        setChoosing(false);
    };

    return (
        <Screen>
            <CardUI
                playCard={playOrChoose}
                cardHand={cards}
                availablePower={headerProps.power}
                coaching={coaching}
                onAlternateDrop={targetId => repair(targetId as ShipSystem)}
            >
                <CrewHeader
                    crew="engineer"
                    {...headerProps}
                />

                <SystemList
                    systems={systems}
                    repairCapacity={repairCapacity}
                    maxRepairCapacity={maxRepairCapacity}
                    choice={choice}
                    // If the card has left the hand meanwhile, there's nothing left to choose for.
                    isChoosing={isChoosing && cards.some(card => card.id === choice?.cardId)}
                    setChoosing={setChoosing}
                    onChooseCard={chooseCard}
                />
            </CardUI>
        </Screen>
    );
};
