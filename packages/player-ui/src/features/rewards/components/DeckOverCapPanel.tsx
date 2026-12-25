import { Snapshot } from '@colyseus/react';
import { CardInstance } from 'common-data/features/cards/types/CardInstance';
import { cardSellPrice } from 'common-data/features/ships/utils/antimatter';
import { Button } from 'common-ui/components/Button';
import { default as AntimatterIcon } from 'common-ui/icons/antimatter.svg?react';
import { classNames } from 'common-ui/utils/classNames';
import { FC } from 'react';
import cardGridStyles from 'src/features/cardui/components/CardGrid.module.css';
import { GridCard } from 'src/features/cardui/components/GridCard';
import shopStyles from 'src/features/shop/components/ShopPanel.module.css';
import styles from './RewardPanels.module.css';

type Props = {
    /** The crew member's whole deck, with the cards they gained most recently at the end. */
    deckCards: Snapshot<CardInstance[]>;
    maxDeckSize: number;
    sellDeckCard: (cardId: number) => void;
};

/**
 * Shown when a card this crew member gained took their deck over its cap. They sell cards, new or old, until it's back down to the cap,
 * and the ship can't move on until they have.
 */
export const DeckOverCapPanel: FC<Props> = ({ deckCards, maxDeckSize, sellDeckCard }) => {
    const excess = deckCards.length - maxDeckSize;

    return (
        <section className={classNames(shopStyles.panel, styles.overCap, cardGridStyles.scale)} aria-label="Deck over capacity">
            <h2 className={shopStyles.title}>Deck over capacity</h2>

            <p className={shopStyles.instructions}>
                {`Your deck holds ${maxDeckSize} cards. Sell ${excess === 1 ? 'one' : excess} of these, new or old, for ${cardSellPrice} antimatter each. Your newest cards are at the bottom.`}
                <strong className={styles.blocked}>The ship can&apos;t move on until you do.</strong>
            </p>

            <ul className={classNames(cardGridStyles.grid, cardGridStyles.centred)} aria-label="Deck cards">
                {deckCards.map(card => (
                    <li key={card.id} className={cardGridStyles.item}>
                        <GridCard
                            card={card}
                            action={(
                                <Button
                                    palette="energy"
                                    onClick={() => sellDeckCard(card.id)}
                                    aria-label={`Sell for ${cardSellPrice} antimatter`}
                                    endIcon={<AntimatterIcon />}
                                >
                                    {`Sell for ${cardSellPrice}`}
                                </Button>
                            )}
                        />
                    </li>
                ))}
            </ul>
        </section>
    );
};
