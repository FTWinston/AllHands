import { SystemEffectCategory } from 'common-data/features/ships/types/SystemEffectDefinition';
import { Cooldown } from 'common-data/types/Cooldown';
import { RadialProgress } from 'common-ui/components/RadialProgress';
import { classNames } from 'common-ui/utils/classNames';
import { ComponentType } from 'react';
import styles from './EffectIndicator.module.css';

type Props = {
    name: string;
    category: SystemEffectCategory;
    image: ComponentType<{ className?: string }>;
    progress?: Cooldown | null;
    level?: number;
};

/** What's inside an effect's outline: its icon, its level if it has one, and how much of its time has gone. */
export const EffectSymbol = ({ name, category, image: Image, progress, level }: Props) => (
    <>
        <Image className={styles.icon} />

        {level && (
            <span className={classNames(styles.level, level >= 10 ? styles.wideLevel : undefined)}>{level}</span>
        )}

        <RadialProgress
            className={styles.progress}
            progress={progress}
            title={`${name} progress`}
            // The shape of a bad effect's outline.
            cutCorners={category === SystemEffectCategory.Negative ? '35cqw' : undefined}
        />
    </>
);
