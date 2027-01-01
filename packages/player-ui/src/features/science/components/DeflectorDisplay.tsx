import { Snapshot } from '@colyseus/react';
import { DefaultDeflectorEffectDelivery, DefaultDeflectorEffectModifier, DefaultDeflectorEffectSubstance } from 'common-data/features/cards/types/CardDefinition';
import { CardInstance } from 'common-data/features/cards/types/CardInstance';
import { CardType } from 'common-data/features/cards/utils/cardDefinitions';
import { Cooldown } from 'common-data/types/Cooldown';
import { RadialProgress } from 'common-ui/components/RadialProgress';
import { CardDisplay } from 'common-ui/features/cards/components/CardDisplay';
import { getCardDefinition } from 'common-ui/features/cards/utils/getUiCardDefinition';
import { resolveParameter } from 'common-ui/types/resolveParameters';
import { classNames } from 'common-ui/utils/classNames';
import { DraggableCard } from 'src/features/cardui/components/DraggableCard';
import styles from './DeflectorDisplay.module.css';
import { DeflectorSlot } from './DeflectorSlot';

type Props = {
    modifierSlot: CardType | null;
    substanceSlot: CardType | null;
    deliverySlot: CardType | null;
    deflectorCard: Snapshot<CardInstance>;
    /** The time after firing the deflector in which it can't be fired again, shown in place of its card, or null when it's ready. */
    cooldown?: Cooldown | null;
    availablePower: number;
    unmountModifier: () => void;
    unmountSubstance: () => void;
    unmountDelivery: () => void;
};

// Typed so these can't drift from the effect the engine uses for an empty slot.
const defaultModifier: DefaultDeflectorEffectModifier = 'Modulated';
const defaultSubstance: DefaultDeflectorEffectSubstance = 'Graviton';
const defaultDelivery: DefaultDeflectorEffectDelivery = 'Field';

export const DeflectorDisplay = (props: Props) => {
    const { modifierSlot, substanceSlot, deliverySlot, deflectorCard, cooldown, availablePower, unmountModifier, unmountSubstance, unmountDelivery } = props;

    const deflectorCardDefinition = getCardDefinition(deflectorCard.type);
    const deflectorCardCost = resolveParameter('cost', deflectorCardDefinition.parameters, deflectorCard.modifiers);

    const wireClassName = (slot: CardType | null) => classNames(styles.wire, slot ? styles.wireFilled : null);

    return (
        <section className={styles.deflectorDisplay} aria-label="Projector">
            <h2 className={styles.title}>Projector</h2>

            <div className={styles.body}>
                <div className={styles.slots}>
                    <DeflectorSlot cardType={modifierSlot} slot="modifier" label="Modifier" emptyEffectLabel={defaultModifier} onClose={unmountModifier} />
                    <DeflectorSlot cardType={substanceSlot} slot="substance" label="Substance" emptyEffectLabel={defaultSubstance} onClose={unmountSubstance} />
                    <DeflectorSlot cardType={deliverySlot} slot="delivery" label="Delivery" emptyEffectLabel={defaultDelivery} onClose={unmountDelivery} />
                </div>

                {/* Each socket feeds into the card it builds, drawn like a route on the sector map. */}
                <svg className={styles.wires} aria-hidden="true" viewBox="0 0 26 202" preserveAspectRatio="none">
                    <path className={wireClassName(modifierSlot)} d="M0 31H6Q12 31 12 37V95Q12 101 18 101H26" />
                    <path className={wireClassName(substanceSlot)} d="M0 101H26" />
                    <path className={wireClassName(deliverySlot)} d="M0 171H6Q12 171 12 165V107Q12 101 18 101H26" />
                </svg>

                <div className={styles.deflectorCard}>
                    {cooldown
                        ? (
                            <div className={styles.cooldown}>
                                <div className={styles.cooldownRing}>
                                    <RadialProgress progress={cooldown} title="Projector cooling down" backgroundColor="var(--space)" />
                                </div>
                                <span className={styles.cooldownLabel} aria-hidden="true">Cooling down</span>
                            </div>
                        )
                        : (
                            <>
                                {/* A copy stays behind while the card is dragged, as the deflector keeps it. */}
                                <div className={styles.copy} aria-hidden="true">
                                    <CardDisplay
                                        {...deflectorCardDefinition}
                                        className={styles.card}
                                        modifiers={deflectorCard.modifiers}
                                        sufficientPower={availablePower >= deflectorCardCost}
                                    />
                                </div>
                                <DraggableCard
                                    className={styles.card}
                                    index={0}
                                    id={deflectorCard.id}
                                    type={deflectorCard.type}
                                    modifiers={deflectorCard.modifiers}
                                    availablePower={availablePower}
                                    targetType="enemy"
                                    discardable={false}
                                />
                            </>
                        )}
                </div>
            </div>
        </section>
    );
};
