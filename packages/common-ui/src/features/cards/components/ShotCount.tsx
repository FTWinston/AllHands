import { getShotsPerLoad } from 'common-data/features/space/utils/weaponShots';
import { FC, useContext } from 'react';
import { classNames } from '../../../utils/classNames';
import { CardParametersContext } from './Parameter';
import styles from './Parameter.module.css';

/**
 * In a weapon card's description: how many shots a full load gives it, worked out from its total charge and charge per shot.
 * Shown like a parameter, marked as increased or decreased if a modifier has changed it.
 */
export const ShotCount: FC = () => {
    const { parameters, modifiers } = useContext(CardParametersContext);

    const resolve = (name: string, withModifiers: boolean) => {
        const base = parameters?.[name];
        return (typeof base === 'number' ? base : 0) + (withModifiers ? modifiers?.[name] ?? 0 : 0);
    };

    const getShots = (withModifiers: boolean) => getShotsPerLoad({
        totalCharge: resolve('totalCharge', withModifiers),
        chargePerShot: resolve('chargePerShot', withModifiers),
    });

    const shots = getShots(true);
    const baseShots = getShots(false);

    let modifierClass: string | undefined;
    if (shots < baseShots) {
        modifierClass = styles.decreased;
    } else if (shots > baseShots) {
        modifierClass = styles.increased;
    }

    return (
        <span className={classNames(styles.parameter, modifierClass)}>
            {shots}
        </span>
    );
};
