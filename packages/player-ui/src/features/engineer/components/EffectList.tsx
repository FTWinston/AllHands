import { IArray } from '@colyseus/react';
import { SystemEffectInstance } from 'common-data/features/ships/types/SystemEffectDefinition';
import { SystemSide } from 'common-data/features/ships/types/SystemSide';
import { classNames } from 'common-ui/utils/classNames';
import { getSystemEffectDefinition } from 'common-ui/utils/getUiSystemEffectDefinition.js';
import { useArrayChanges } from 'src/hooks/useArrayChanges';
import { EffectIndicator } from './EffectIndicator';
import styles from './EffectList.module.css';

type Props = {
    className?: string;
    effects: IArray<SystemEffectInstance> | undefined;
    /** Which side of the ship the system is on, if any, as some effects depend on it. */
    side?: SystemSide | null;
    /** Whether the system is on a ship that's being scanned, rather than the crew's own. */
    isOtherShip?: boolean;
};

const getEffectType = (effect: SystemEffectInstance) => effect.type;

export const EffectList = (props: Props) => {
    const { knownItems, currentItemIds, removingItemIds } = useArrayChanges(props.effects ?? [], getEffectType);

    // Shown once any last effect has finished disappearing.
    if (knownItems.length === 0) {
        return <p className={classNames(styles.empty, props.className)}>Status nominal</p>;
    }

    // Worked out here rather than in the CSS, as only newer browsers can round numbers there.
    const columnsInTwoRows = Math.ceil(knownItems.length / 2);

    return (
        <ul
            className={classNames(styles.effects, props.className)}
            style={{ '--count': knownItems.length, '--columns-in-two-rows': columnsInTwoRows }}
        >
            {knownItems.map((effect, index) => {
                const definition = getSystemEffectDefinition(effect.type);

                return (
                    <li
                        key={effect.type}
                        className={styles.effectItem}
                        style={{ '--index': index, '--row-of-two': index < columnsInTwoRows ? 0 : 1 }}
                    >
                        <EffectIndicator
                            image={definition.image}
                            category={definition.category}
                            name={definition.name}
                            description={definition.description}
                            progress={effect.progress}
                            level={definition.usesLevels ? effect.level : undefined}
                            side={props.side}
                            isOtherShip={props.isOtherShip}
                            hidden={removingItemIds.has(effect.type) || !currentItemIds.has(effect.type)}
                        />
                    </li>
                );
            })}
        </ul>
    );
};
