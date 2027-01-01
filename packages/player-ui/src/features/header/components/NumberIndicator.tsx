import { Cooldown } from 'common-data/types/Cooldown';
import { InfoPopup } from 'common-ui/components/InfoPopup';
import { RadialProgress } from 'common-ui/components/RadialProgress';
import { ColorPalette } from 'common-ui/types/ColorPalette';
import { classNames } from 'common-ui/utils/classNames';
import { FC, JSX } from 'react';
import styles from './NumberIndicator.module.css';

type Props = {
    name: string;
    description: JSX.Element;
    value: number;
    icon: FC<{ className: string }>;
    generation?: Cooldown | null;
    className?: string;
    palette?: ColorPalette;
    /** What the ring around the indicator is of, for screen readers. Defaults to the indicator's name followed by "generation". */
    generationTitle?: string;
    /** Has the ring start full and drain, rather than start empty and fill. */
    generationDrains?: boolean;
    /** Names the button, where the icon and value alone don't say what it is. */
    ariaLabel?: string;
};

const drain = (fraction: number) => 1 - fraction;

export const NumberIndicator: FC<Props> = (props) => {
    const Icon = props.icon;

    return (
        <InfoPopup
            className={classNames(styles.indicatorRoot, props.className)}
            palette={props.palette}
            ariaLabel={props.ariaLabel}
            name={props.name}
            description={props.description}
        >
            <div className={styles.indicator}>
                <Icon className={styles.icon} />

                <div className={styles.value}>
                    {props.value}
                </div>
            </div>

            {props.generation && (
                <RadialProgress
                    className={styles.progress}
                    progress={props.generation}
                    visualAdjustment={props.generationDrains ? drain : undefined}
                    cutCorners="1em"
                    title={props.generationTitle ?? `${props.name} generation`}
                />
            )}
        </InfoPopup>
    );
};
