import { getShopCardPrice } from 'common-data/features/ships/utils/antimatter';
import { Button } from 'common-ui/components/Button';
import { getNodeKindLabel, getShopLabel } from 'common-ui/features/sectors/utils/sectorLabels';
import { default as AntimatterIcon } from 'common-ui/icons/antimatter.svg?react';
import { classNames } from 'common-ui/utils/classNames';
import { FC } from 'react';
import cardGridStyles from 'src/features/cardui/components/CardGrid.module.css';
import { GridCard } from 'src/features/cardui/components/GridCard';
import styles from './ShopPanel.module.css';
import type { ShopModel } from '../types/ShopModel';

/**
 * A station's shop, shown on the crew member's display throughout their stay: cards to buy for antimatter, which go to the bottom of their deck.
 * Each card's price depends on its rarity. The ship's antimatter is shown in the crew header.
 */
export const ShopPanel: FC<ShopModel> = ({ stationKind, cards, antimatter, buyCard }) => {
    const canAffordAny = cards.some(card => antimatter >= getShopCardPrice(card.type));

    return (
        <section className={classNames(styles.panel, cardGridStyles.scale)} aria-label="Buy cards">
            <h2 className={styles.title}>Buy cards</h2>

            <p className={styles.instructions}>
                {`${getShopLabel(stationKind)} are available to buy at this ${getNodeKindLabel(stationKind).toLowerCase()}. Choose a card to buy it. Bought cards go to the bottom of your deck.`}
                {!canAffordAny && cards.length > 0 && (
                    <strong className={styles.blocked}>You don&apos;t have enough antimatter to buy any.</strong>
                )}
            </p>

            {cards.length > 0
                ? (
                    <ul className={classNames(cardGridStyles.grid, cardGridStyles.centred)} aria-label="Cards for sale">
                        {cards.map((card) => {
                            const price = getShopCardPrice(card.type);

                            return (
                                <li key={card.id} className={cardGridStyles.item}>
                                    {/* Its button only shows once it's focused, as it would otherwise be covered by the zoomed-in card. */}
                                    <GridCard
                                        card={card}
                                        action={(
                                            <Button
                                                palette="good"
                                                disabled={antimatter < price}
                                                onClick={() => buyCard(card.id)}
                                                aria-label={`Buy for ${price} antimatter`}
                                                endIcon={<AntimatterIcon />}
                                            >
                                                {`Buy for ${price}`}
                                            </Button>
                                        )}
                                    />
                                </li>
                            );
                        })}
                    </ul>
                )
                : <p className={styles.soldOut}>Sold out.</p>}
        </section>
    );
};
