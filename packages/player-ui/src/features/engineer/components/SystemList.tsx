import { IArray } from '@colyseus/react';
import { ShipSystem } from 'common-data/features/ships/types/ShipSystem';
import { isHullSystemTile } from 'common-data/features/space/types/GameObjectInfo';
import { useState } from 'react';
import { CardDropTarget } from 'src/features/cardui/components/CardDropTarget';
import { ActiveCardInfo, useActiveCard } from 'src/features/cardui/components/DragCardProvider';
import { canSpendCard } from 'src/features/cardui/utils/cardTraits';
import { RepairIndicator } from './RepairIndicator';
import { ShieldInfo } from './ShieldBar';
import { HullSystemInfo, System, SystemInfo } from './System';
import { SystemCards, SystemCardsDialog } from './SystemCardsDialog';
import styles from './SystemList.module.css';

type Props = {
    systems: IArray<(SystemInfo | HullSystemInfo) & SystemCards>;
    repairCapacity: number;
    maxRepairCapacity: number;
};

/** Whether the card being dragged can be spent on repairs: it adds capacity for the power it costs, so one that costs nothing can't. Mirrors the server's `EngineerState.playCard`. */
const canRepairWith = (card: ActiveCardInfo) => (card.cost ?? 0) > 0 && canSpendCard({ type: card.cardType, extraTraits: card.extraTraits });

/** The hull's shields. Undefined for other systems. */
function getShieldInfo(system: SystemInfo & SystemCards): ShieldInfo | undefined {
    if (!isHullSystemTile(system)) {
        return undefined;
    }

    return {
        level: system.shield,
        max: system.maxShield,
    };
}

export const SystemList = (props: Props) => {
    const activeCard = useActiveCard();
    const isAlternateDrag = activeCard?.isAlternateDrag === true;

    // Kept once the dialog closes, so its contents don't change as it fades out.
    const [cardsSystem, setCardsSystem] = useState<ShipSystem | null>(null);
    const [isViewingCards, setViewingCards] = useState(false);
    const viewedSystem = props.systems.find(system => system.system === cardsSystem);

    return (
        <>
            <ul className={styles.list}>
                {props.systems.map(system => (
                    <CardDropTarget
                        render="li"
                        className={styles.itemWrapper}
                        key={system.system}
                        targetType="system"
                        id={system.system}
                    >
                        <System
                            {...system}
                            shield={getShieldInfo(system)}
                            onViewCards={() => {
                                setCardsSystem(system.system);
                                setViewingCards(true);
                            }}
                        />
                    </CardDropTarget>
                ))}

                <CardDropTarget
                    render="li"
                    className={styles.repairWrapper}
                    targetType="system"
                    id="repair"
                    canAcceptCard={canRepairWith}
                    disabled={isAlternateDrag}
                >
                    <RepairIndicator value={props.repairCapacity} max={props.maxRepairCapacity} />
                </CardDropTarget>
            </ul>

            {viewedSystem && (
                <SystemCardsDialog
                    system={viewedSystem.system}
                    health={viewedSystem}
                    shield={getShieldInfo(viewedSystem)}
                    power={viewedSystem.power}
                    shieldReinforced={viewedSystem.effects?.some(effect => effect.type === 'shieldReinforced') === true}
                    hand={viewedSystem.hand}
                    deck={viewedSystem.deck}
                    isOpen={isViewingCards}
                    setOpen={setViewingCards}
                />
            )}
        </>
    );
};
