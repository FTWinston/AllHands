import { SystemEffectCategory } from 'common-data/features/ships/types/SystemEffectDefinition';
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
};

function getPaletteForCategory(category: SystemEffectCategory): 'good' | 'grey' | 'danger' {
    if (category === SystemEffectCategory.Neutral) {
        return 'grey';
    }
    return category === SystemEffectCategory.Positive ? 'good' : 'danger';
}

function getArrowClass(category: SystemEffectCategory) {
    if (category === SystemEffectCategory.Neutral) {
        return undefined;
    }
    return category === SystemEffectCategory.Positive ? styles.positive : styles.negative;
}

export const EffectIndicator = (props: Props) => {
    const Image = props.image;

    const title = `${props.name}${props.level ? ` (${props.level})` : ''}`;

    return (
        <EffectLevelContext.Provider value={{ level: props.level ?? 1, category: props.category }}>
            <InfoPopup
                className={classNames(styles.effect, getArrowClass(props.category), props.hidden ? styles.hidden : undefined, props.className)}
                name={title}
                ariaLabel={`${props.name}${props.level ? ` ${props.level}` : ''}`}
                description={props.description}
                palette={getPaletteForCategory(props.category)}
            >
                <Image className={styles.icon} />

                {props.level && (
                    <span className={styles.level}>{props.level}</span>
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
