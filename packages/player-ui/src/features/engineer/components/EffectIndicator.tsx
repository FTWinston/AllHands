import { SystemEffectCategory } from 'common-data/features/ships/types/SystemEffectDefinition';
import { SystemSide } from 'common-data/features/ships/types/SystemSide';
import { Cooldown } from 'common-data/types/Cooldown';
import { EffectLevelContext } from 'common-ui/components/EffectLevelContext';
import { InfoPopup } from 'common-ui/components/InfoPopup';
import { classNames } from 'common-ui/utils/classNames';
import { ComponentType, JSX } from 'react';
import { getEffectPalette } from '../utils/getEffectPalette';
import styles from './EffectIndicator.module.css';
import { EffectSymbol } from './EffectSymbol';

type Props = {
    name: string;
    description: JSX.Element;
    category: SystemEffectCategory;
    image: ComponentType<{ className?: string }>;
    className?: string;
    hidden?: boolean;
    progress?: Cooldown | null;
    level?: number;
    /** Leaves the effect's level off its icon, where it would cover most of a small one. It's still in the effect's name and description. */
    hideLevel?: boolean;
    /** Which side of the ship the effect's system is on, if any. */
    side?: SystemSide | null;
    /** Whether it's on a ship that's being scanned, rather than the crew's own. */
    isOtherShip?: boolean;
};

export const EffectIndicator = (props: Props) => {
    const title = `${props.name}${props.level ? ` (${props.level})` : ''}`;

    return (
        <EffectLevelContext.Provider value={{ level: props.level ?? 1, category: props.category, side: props.side, isOtherShip: props.isOtherShip }}>
            <InfoPopup
                className={classNames(styles.effect, props.category === SystemEffectCategory.Negative ? styles.negative : undefined, props.hidden ? styles.hidden : undefined, props.className)}
                name={title}
                ariaLabel={`${props.name}${props.level ? ` ${props.level}` : ''}`}
                description={props.description}
                palette={getEffectPalette(props.category)}
            >
                <EffectSymbol name={props.name} category={props.category} image={props.image} progress={props.progress} level={props.hideLevel ? undefined : props.level} />
            </InfoPopup>
        </EffectLevelContext.Provider>
    );
};
