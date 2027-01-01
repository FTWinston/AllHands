import { SystemEffectCategory } from 'common-data/features/ships/types/SystemEffectDefinition';
import { SystemSide } from 'common-data/features/ships/types/SystemSide';
import { createContext, FC, PropsWithChildren, useContext } from 'react';
import styles from './EffectLevelContext.module.css';

export type EffectLevelContextValue = {
    level: number;
    category: SystemEffectCategory;
    /** Which side of the ship the system that the effect is on is, if any. */
    side?: SystemSide | null;
    /** Whether the effect is on another ship, which science is scanning, rather than the crew's own. */
    isOtherShip?: boolean;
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

/** What a crew can do about an effect on their own ship, which is left out of its description when it's on another. */
export const EffectAdvice: FC<PropsWithChildren> = ({ children }) => useContext(EffectLevelContext)?.isOtherShip ? null : children;

/** The side of the ship that the effect's system is on, to go after "the ship's". */
export const EffectSide: FC = () => {
    const ctx = useContext(EffectLevelContext);
    return (
        <strong className={getClassNameForCategory(ctx?.category)}>
            {ctx?.side ? sideNames[ctx.side] : 'side'}
        </strong>
    );
};
