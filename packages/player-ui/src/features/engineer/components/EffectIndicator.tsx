import { SystemEffectCategory } from 'common-data/features/ships/types/SystemEffectDefinition';
import { SystemSide } from 'common-data/features/ships/types/SystemSide';
import { Cooldown } from 'common-data/types/Cooldown';
import { EffectLevelContext } from 'common-ui/components/EffectLevelContext';
import { InfoPopup } from 'common-ui/components/InfoPopup';
import { RadialProgress } from 'common-ui/components/RadialProgress';
import { classNames } from 'common-ui/utils/classNames';
import { ComponentType, JSX } from 'react';
import styles from './EffectIndicator.module.css';

type Props = {
    name: string;
    description: JSX.Element;
    category: SystemEffectCategory;
    image: ComponentType<{ className?: string }>;
    className?: string;
    hidden?: boolean;
    progress?: Cooldown | null;
    level?: number;
    /** Which side of the ship the effect's system is on, if any. */
    side?: SystemSide | null;
};

function getPaletteForCategory(category: SystemEffectCategory): 'good' | 'grey' | 'danger' {
    if (category === SystemEffectCategory.Neutral) {
        return 'grey';
    }
    return category === SystemEffectCategory.Positive ? 'good' : 'danger';
}

export const EffectIndicator = (props: Props) => {
    const Image = props.image;

    const title = `${props.name}${props.level ? ` (${props.level})` : ''}`;

    return (
        <EffectLevelContext.Provider value={{ level: props.level ?? 1, category: props.category, side: props.side }}>
            <InfoPopup
                className={classNames(styles.effect, props.category === SystemEffectCategory.Negative ? styles.negative : undefined, props.hidden ? styles.hidden : undefined, props.className)}
                name={title}
                ariaLabel={`${props.name}${props.level ? ` ${props.level}` : ''}`}
                description={props.description}
                palette={getPaletteForCategory(props.category)}
            >
                <Image className={styles.icon} />

                {props.level && (
                    <span className={classNames(styles.level, props.level >= 10 ? styles.wideLevel : undefined)}>{props.level}</span>
                )}

                <RadialProgress
                    className={styles.progress}
                    progress={props.progress}
                    title={`${props.name} progress`}
                />
            </InfoPopup>
        </EffectLevelContext.Provider>
    );
};
