import { FC } from 'react';
import { getSystemEffectDefinition } from '../../../utils/getUiSystemEffectDefinition';
import { KeywordProps } from './Keyword';
import styles from './TraitDescription.module.css';

/** What a keyword in a card's text means, looking just like the description of a trait. */
export const KeywordDescription: FC<KeywordProps> = ({ effect }) => {
    const { name, keyword } = getSystemEffectDefinition(effect);

    return (
        <div className={styles.trait}>
            <h3 className={styles.traitTitle}>{name}</h3>
            <div className={styles.traitDescription}>{keyword}</div>
        </div>
    );
};
