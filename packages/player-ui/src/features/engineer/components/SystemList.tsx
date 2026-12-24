import { IArray } from '@colyseus/react';
import { SystemCardChoice } from 'common-data/features/cards/types/CardDefinition';
import { ShipSystem } from 'common-data/features/ships/types/ShipSystem';
import { isHullSystemTile } from 'common-data/features/space/types/GameObjectInfo';
import { ComponentProps, FC, useState } from 'react';
import { CardDropTarget } from 'src/features/cardui/components/CardDropTarget';
import { ActiveCardInfo } from 'src/features/cardui/components/DragCardProvider';
import { canSpendCard } from 'src/features/cardui/utils/cardTraits';
import { getUpcomingDraws } from '../utils/getUpcomingDraws';
import { RepairIndicator } from './RepairIndicator';
import { ShieldInfo } from './ShieldBar';
import { HullSystemInfo, System, SystemInfo } from './System';
import { SystemCards, SystemCardsDialog } from './SystemCardsDialog';
import styles from './SystemList.module.css';

type TileInfo = (SystemInfo | HullSystemInfo) & SystemCards;

type Props = {
    systems: IArray<TileInfo>;
    repairCapacity: number;
    maxRepairCapacity: number;
    /** The system one of whose cards is being chosen, and which of them can be (see the Expedite and Triage cards). Keep it once that's done, so the dialog's contents don't change as it fades out. */
    choice: { system: ShipSystem; choosing: SystemCardChoice } | null;
    isChoosing: boolean;
    setChoosing: (choosing: boolean) => void;
    onChooseCard: (cardId: number) => void;
};

/** Whether the card being dragged can be spent on repairs: it adds capacity for the power it costs, so one that costs nothing can't. Nor can the capacity itself. Mirrors the server's `EngineerState.playCard`. */
const canRepairWith = (card: ActiveCardInfo) => !card.isAlternateDrag && (card.cost ?? 0) > 0 && canSpendCard({ type: card.cardType, extraTraits: card.extraTraits });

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

type TileCardsDialogProps = Pick<ComponentProps<typeof SystemCardsDialog>, 'isOpen' | 'setOpen' | 'choosing' | 'onChooseCard'> & { tile: TileInfo };

const TileCardsDialog: FC<TileCardsDialogProps> = ({ tile, ...props }) => (
    <SystemCardsDialog
        {...props}
        system={tile.system}
        health={tile}
        shield={getShieldInfo(tile)}
        power={tile.power}
        shieldReinforced={tile.effects?.some(effect => effect.type === 'shieldReinforced') === true}
        hand={tile.hand}
        deck={tile.deck}
    />
);

export const SystemList = (props: Props) => {
    // Kept once the dialog closes, so its contents don't change as it fades out.
    const [cardsSystem, setCardsSystem] = useState<ShipSystem | null>(null);
    const [isViewingCards, setViewingCards] = useState(false);
    const viewedSystem = props.systems.find(system => system.system === cardsSystem);
    const choosingSystem = props.systems.find(system => system.system === props.choice?.system);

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
                        label={system.system}
                    >
                        <System
                            {...system}
                            shield={getShieldInfo(system)}
                            upcomingDraws={system.system === 'reactor' ? getUpcomingDraws(system.deck) : undefined}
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
                    label="Repair capacity"
                    canAcceptCard={canRepairWith}
                >
                    <RepairIndicator value={props.repairCapacity} max={props.maxRepairCapacity} />
                </CardDropTarget>
            </ul>

            {viewedSystem && <TileCardsDialog tile={viewedSystem} isOpen={isViewingCards} setOpen={setViewingCards} />}

            {choosingSystem && (
                <TileCardsDialog
                    tile={choosingSystem}
                    isOpen={props.isChoosing}
                    setOpen={props.setChoosing}
                    choosing={props.choice?.choosing}
                    onChooseCard={props.onChooseCard}
                />
            )}
        </>
    );
};
