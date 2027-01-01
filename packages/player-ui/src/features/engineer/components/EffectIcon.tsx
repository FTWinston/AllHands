import { SystemEffectCategory, SystemEffectInstance } from 'common-data/features/ships/types/SystemEffectDefinition';
import colorPalettes from 'common-ui/ColorPalette.module.css';
import { classNames } from 'common-ui/utils/classNames';
import { getSystemEffectDefinition } from 'common-ui/utils/getUiSystemEffectDefinition.js';
import { getEffectPalette } from '../utils/getEffectPalette';
import styles from './EffectIndicator.module.css';
import { EffectSymbol } from './EffectSymbol';

type Props = {
    className?: string;
    effect: SystemEffectInstance;
    /** Leaves out the effect's level, which covers most of a small icon. */
    hideLevel?: boolean;
};

/** An effect as `EffectIndicator` shows it, but only to look at, for somewhere that's already a button or that says what the effect is beside it. */
export const EffectIcon = ({ className, effect, hideLevel }: Props) => {
    const definition = getSystemEffectDefinition(effect.type);

    return (
        <span
            className={classNames(
                styles.effect,
                styles.iconOnly,
                colorPalettes[getEffectPalette(definition.category)],
                definition.category === SystemEffectCategory.Negative ? styles.negative : undefined,
                className
            )}
            aria-hidden={true}
        >
            <EffectSymbol
                name={definition.name}
                category={definition.category}
                image={definition.image}
                progress={effect.progress}
                level={definition.usesLevels && !hideLevel ? effect.level : undefined}
            />
        </span>
    );
};
