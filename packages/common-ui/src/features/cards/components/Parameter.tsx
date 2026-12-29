import { FC, createContext, useContext } from 'react';
import { classNames } from '../../../utils/classNames';
import styles from './Parameter.module.css';

export const CardParametersContext = createContext<{
    parameters?: Partial<Record<string, number | string>>;
    modifiers?: Partial<Record<string, number>>;
}>({});

type Props = {
    name: string;
};

/** The value of one of the card's parameters, with any modifiers, and the class name to show it with. */
export function useParameter(name: string): { value: number | string; className: string | undefined } {
    const { parameters, modifiers } = useContext(CardParametersContext);

    const base = parameters?.[name] ?? 0;

    if (typeof base === 'string') {
        return { value: base, className: styles.parameter };
    }

    const modifier = modifiers?.[name] ?? 0;

    let modifierClass: string | undefined;
    if (modifier < 0) {
        modifierClass = styles.decreased;
    } else if (modifier > 0) {
        modifierClass = styles.increased;
    }

    return { value: base + modifier, className: classNames(styles.parameter, modifierClass) };
}

export const Parameter: FC<Props> = ({ name }) => {
    const { value, className } = useParameter(name);

    return <span className={className}>{value}</span>;
};
