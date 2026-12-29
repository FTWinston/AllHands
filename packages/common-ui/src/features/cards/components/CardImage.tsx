import { FC } from 'react';
import { classNames } from '../../../utils/classNames';
import styles from './CardImage.module.css';

type Props = {
    src: string;
    /** Flips it left to right, for a card that does the same as another, but to the other side. */
    mirrored?: boolean;
};

/** A picture that fills the top of a card, for its definition's `image`. It's only decoration, so has nothing for a screen reader. */
export const CardImage: FC<Props> = ({ src, mirrored }) => (
    <img className={classNames(styles.image, mirrored ? styles.mirrored : undefined)} src={src} alt="" draggable={false} />
);
