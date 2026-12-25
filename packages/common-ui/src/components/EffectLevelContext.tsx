import { SystemEffectCategory } from 'common-data/features/ships/types/SystemEffectDefinition';
import { SystemSide } from 'common-data/features/ships/types/SystemSide';
import { createContext, FC, useContext } from 'react';
import styles from './EffectLevelContext.module.css';

export type EffectLevelContextValue = {
    level: number;
    category: SystemEffectCategory;
    /** Which side of the ship the system that the effect is on is, if any. */
    side?: SystemSide | null;
};

export const EffectLevelContext = createContext<EffectLevelContextValue | undefined>(undefined);

function getClassNameForCategory(category: SystemEffectCategory | null | undefined): string {
    if (category === SystemEffectCategory.Positive) {
        return styles.positive;
    }
    if (category === SystemEffectCategory.Negative) {
        return styles.negative;
    }
    return styles.neutral;
}

export const EffectLevel: FC = () => {
    const ctx = useContext(EffectLevelContext);
    const level = ctx?.level ?? 1;
    return (
        <strong className={getClassNameForCategory(ctx?.category)}>
            {level}
        </strong>
    );
};

const sideNames: Record<SystemSide, string> = {
    bow: 'bow',
    port: 'port side',
    starboard: 'starboard side',
    stern: 'stern',
};

/** The side of the ship that the effect's system is on, to go after "the ship's". */
export const EffectSide: FC = () => {
    const ctx = useContext(EffectLevelContext);
    return (
        <strong className={getClassNameForCategory(ctx?.category)}>
            {ctx?.side ? sideNames[ctx.side] : 'side'}
        </strong>
    );
};
