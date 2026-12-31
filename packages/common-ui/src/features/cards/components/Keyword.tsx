import { SystemEffectType } from 'common-data/features/ships/utils/systemEffectDefinitions';
import { FC } from 'react';
import { getSystemEffectDefinition } from '../../../utils/getUiSystemEffectDefinition';
import styles from './Keyword.module.css';

export type KeywordProps = {
    /** The status effect that the card's text refers to, which must have a `keyword` description. */
    effect: SystemEffectType;
};

/**
 * The name of a status effect that a card gives or spends, such as Momentum, in the card's text. What it does is explained beside the card, along with the card's traits.
 * Unlike a trait, it says nothing about the card itself, so it's never listed as something the card is, or gained or lost by one.
 */
export const Keyword: FC<KeywordProps> = ({ effect }) => (
    <span className={styles.keyword}>{getSystemEffectDefinition(effect).name}</span>
);
