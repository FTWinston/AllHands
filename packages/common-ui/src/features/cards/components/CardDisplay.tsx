import { CardParametersBase } from 'common-data/features/cards/types/CardParameters';
import { CardRarity } from 'common-data/features/cards/types/CardRarity';
import { CardTrait } from 'common-data/features/cards/types/CardTrait';
import { ExtraTraitType } from 'common-data/features/cards/types/ExtraTraitType';
import { FC, Fragment, useCallback, useContext, useMemo } from 'react';
import { RestrictedHeightText } from '../../../components/RestrictedHeightText';
import crewStyles from '../../../CrewColors.module.css';
import { default as EvasionIcon } from '../../../icons/evasion.svg?react';
import { resolveParameter } from '../../../types/resolveParameters';
import { classNames } from '../../../utils/classNames';
import { CardTargetIcon } from '../assets/cardTargetTypes';
import { UICardDefinition } from '../types/UICardDefinition';
import { getCardKeywords } from '../utils/getCardKeywords';
import { CardBase } from './CardBase';
import styles from './CardDisplay.module.css';
import { KeywordDescription } from './KeywordDescription';
import { CardParametersContext, Parameter } from './Parameter';
import { Trait } from './Trait';
import { TraitDescription } from './TraitDescription';
import traitStyles from './TraitDescription.module.css';

type Props = UICardDefinition & {
    className?: string;
    slotted?: boolean;
    disabled?: boolean;
    /** A card that can't be played just now, for a reason other than its cost: shown as normal, but with a glowing red outline. */
    blocked?: boolean;
    highlighted?: boolean;
    sufficientPower?: boolean;
    modifiers?: CardParametersBase;
    extraTraits?: Partial<Record<CardTrait, ExtraTraitType>>;
    /** When false, extra traits still affect how the card looks, but aren't listed in its description or trait descriptions. */
    listExtraTraits?: boolean;
    /** Whether to explain the card's traits, and the keywords in its text, beside it. */
    showTraitDescriptions?: boolean;
    /** How much of a slotted weapon's damage comes from tactical's power being above its cost (see `getSparePowerDamage`). Its `modifiers` have to include it. */
    powerDamage?: number;
    /** Why the card can't be played now, in a few words, shown in red above its trait descriptions, whenever they are. How the card itself looks is up to `blocked` and `sufficientPower`. */
    problem?: string | null;
};

export const CardDisplay: FC<Props> = (props) => {
    const isDamaged = props.extraTraits?.['damaged'] !== undefined || props.extraTraits?.['critical'] !== undefined;
    const listedExtraTraits = props.listExtraTraits === false ? undefined : props.extraTraits;

    const descriptionContent = useCardDescription(props, listedExtraTraits);
    const traitDescriptions = useCardTraitDescriptions(props.showTraitDescriptions, props.traits, listedExtraTraits, props.description, props.problem);

    return (
        <CardParametersContext.Provider value={{ parameters: props.parameters, modifiers: props.modifiers }}>
            <CardBase className={classNames(
                styles.card,
                crewStyles[props.system],
                props.disabled ? styles.disabled : undefined,
                props.blocked && !props.disabled ? styles.blocked : undefined,
                props.sufficientPower === false ? styles.insufficientPower : undefined,
                props.highlighted ? styles.highlighted : undefined,
                isDamaged ? styles.damaged : undefined,
                props.className)}
            >
                <div className={classNames(styles.image, props.slotted ? styles.noCutouts : styles.cutouts)} role="presentation">{props.image}</div>
                <RestrictedHeightText as="h3" className={styles.name}>
                    {props.name}
                </RestrictedHeightText>

                {props.slotted ? null : <CostStat costLabel={props.costLabel} sufficientPower={props.sufficientPower} blocked={props.blocked} />}

                {props.slotted || props.parameters['insightCost'] === undefined ? null : <InsightCost />}

                {props.slotted || props.parameters['evasion'] === undefined ? null : <EvasionStat />}

                {props.slotted ? <AccuracyStat /> : null}

                {props.slotted && props.powerDamage ? <div className={styles.powerDamage} title="From tactical power above its cost">{`+${props.powerDamage} damage`}</div> : null}

                {props.slotted ? null : <CardTargetIcon targetType={props.targetType} className={styles.targetType} />}

                {props.slotted || props.enemyOnly || props.encounterOnly ? null : <RarityMarker rarity={props.rarity ?? 'common'} />}

                <RestrictedHeightText className={styles.description} fitWidth>
                    {descriptionContent}
                </RestrictedHeightText>

                {traitDescriptions}
            </CardBase>
        </CardParametersContext.Provider>
    );
};

type CostStatProps = Pick<Props, 'costLabel' | 'sufficientPower' | 'blocked'>;

/** The power a card costs. How the card looks shows whether it can be played, so for a screen reader, this says so. */
const CostStat: FC<CostStatProps> = ({ costLabel, sufficientPower, blocked }) => {
    const { parameters, modifiers } = useContext(CardParametersContext);
    const cost = resolveParameter('cost', parameters as CardParametersBase, modifiers);
    const label = costLabel ?? `Costs ${cost} power${sufficientPower === false ? ', more than you have' : ''}${blocked ? ', can\'t be played now' : ''}`;

    return (
        <div className={styles.cost} role="img" aria-label={label}>
            <Parameter name="cost" />
        </div>
    );
};

/**
 * The Insight a card spends when played, as well as its power cost, shown on the left border just below that cost.
 * It's a lit pip like those of science's Insight meter, so the two read as the same thing.
 */
const InsightCost: FC = () => {
    const { parameters, modifiers } = useContext(CardParametersContext);
    const base = parameters?.['insightCost'];
    const insightCost = (typeof base === 'number' ? base : 0) + (modifiers?.['insightCost'] ?? 0);

    return (
        <div className={styles.insightCost} role="img" aria-label={`Costs ${insightCost} Insight`} title={`Costs ${insightCost} Insight`}>
            <Parameter name="insightCost" />
        </div>
    );
};

/** Reads a numeric card parameter, with any modifier on it, or undefined if the card doesn't have it. */
function useParameterValue(name: string): number | undefined {
    const { parameters, modifiers } = useContext(CardParametersContext);
    const base = parameters?.[name];
    return typeof base === 'number' ? base + (modifiers?.[name] ?? 0) : undefined;
}

/**
 * The evasion of a maneuver, at the foot of the left of its picture: how much less likely an enemy's shots are to hit the ship while it's flown.
 * It's shown even when it's 0, as that's what tells a card that doesn't dodge from one that does.
 */
const EvasionStat: FC = () => {
    const evasion = useParameterValue('evasion') ?? 0;
    const label = `Evasion ${evasion}%`;

    return (
        <div className={styles.evasion} role="img" aria-label={label} title={label}>
            <EvasionIcon className={styles.evasionIcon} aria-hidden="true" />
            <span>
                <Parameter name="evasion" />
                %
            </span>
        </div>
    );
};

/**
 * What a slotted weapon's modifiers do to its accuracy, at the foot of its picture, as nothing in its text says. Not shown if they don't change it.
 * This is only the weapon's own part of its chance to hit: the target's evasion isn't in it, as that's for science to find out.
 */
const AccuracyStat: FC = () => {
    const { parameters, modifiers } = useContext(CardParametersContext);
    const base = parameters?.['accuracy'];
    const accuracy = (typeof base === 'number' ? base : 0) + (modifiers?.['accuracy'] ?? 0);
    if (accuracy === 0) {
        return null;
    }

    return (
        <div className={classNames(styles.accuracy, accuracy > 0 ? styles.accuracyIncreased : styles.accuracyDecreased)}>
            {`${accuracy > 0 ? '+' : '−'}${Math.abs(accuracy)}% accuracy`}
        </div>
    );
};

const rarityLabels: Record<CardRarity, string> = {
    common: 'Common',
    uncommon: 'Uncommon',
    rare: 'Rare',
};

const rarityPips: Record<CardRarity, number> = {
    common: 1,
    uncommon: 2,
    rare: 3,
};

/** Three pips on the card's top border: one bronze one lit for a common card, two silver for an uncommon one, three gold for a rare one. */
const RarityMarker: FC<{ rarity: CardRarity }> = ({ rarity }) => (
    <div className={classNames(styles.rarity, styles[rarity])} role="img" aria-label={rarityLabels[rarity]} title={rarityLabels[rarity]}>
        {[1, 2, 3].map(pip => (
            <span key={pip} className={classNames(styles.pip, pip <= rarityPips[rarity] ? styles.lit : undefined)} />
        ))}
    </div>
);

function useCardDescription(props: Props, extraTraits: Props['extraTraits']) {
    // Memoized so that re-renders which don't change the description or extraTraits
    // (e.g. focus/highlight state changes) don't render it all again.
    return useMemo(() => (
        <>
            {props.description}

            {props.targetType === 'scan' && props.deflectorModifier && (
                <>
                    {' '}
                    <Trait trait={props.deflectorModifier} type={ExtraTraitType.Normal} />
                </>
            )}

            {props.targetType === 'scan' && props.deflectorSubstance && (
                <>
                    {' '}
                    <Trait trait={props.deflectorSubstance} type={ExtraTraitType.Normal} />
                </>
            )}

            {props.targetType === 'scan' && props.deflectorDelivery && (
                <>
                    {' '}
                    <Trait trait={props.deflectorDelivery} type={ExtraTraitType.Normal} />
                </>
            )}

            {extraTraits && (
                Object.entries(extraTraits).map(([trait, traitType]) => {
                    return /* trait === 'damaged' || trait === 'critical' ? null : */ (
                        <Fragment key={trait}>
                            {' '}
                            <Trait
                                trait={trait as CardTrait}
                                type={traitType}
                            />
                        </Fragment>
                    );
                })
            )}
        </>
        // eslint-disable-next-line react-hooks/exhaustive-deps
    ), [props.description, extraTraits, props.parameters, props.modifiers, props.targetType]);
}

function useCardTraitDescriptions(
    showTraitDescriptions: Props['showTraitDescriptions'],
    traits: Props['traits'],
    extraTraits: Props['extraTraits'],
    description: Props['description'],
    problem: Props['problem']
) {
    const keywords = useMemo(() => getCardKeywords(description), [description]);

    const traitsRef = useCallback((node: HTMLDivElement | null) => {
        if (!node) {
            return;
        }

        const updateSide = () => {
            const card = node.parentElement!.getBoundingClientRect();
            // The body rather than the window, as that's what screens are confined to (see player-ui's frame.css).
            const screen = document.body.getBoundingClientRect();
            // They're as zoomed in as the card is.
            const zoom = card.width / node.parentElement!.offsetWidth;

            node.dataset.side = 'right';
            node.style.translate = '';
            const width = node.offsetWidth * zoom + 8;

            if (card.right + width <= screen.right) {
                return;
            }

            if (card.left - width >= screen.left) {
                node.dataset.side = 'left';
                return;
            }

            // Most phones have no room for them on either side of a card in the middle. If there isn't enough above it, they cover some of its picture.
            node.dataset.side = 'above';
            const traits = node.getBoundingClientRect();
            const margin = 4;
            const x = Math.max(screen.left + margin - traits.left, Math.min(0, screen.right - margin - traits.right));
            const y = Math.max(screen.top + margin - traits.top, 0);
            node.style.translate = `${x / zoom}px ${y / zoom}px`;
        };

        updateSide();

        // A card that's just been picked out may still be on its way to where it'll be shown, however long that takes. They've barely begun to fade in by the time it arrives.
        const handleTransitionEnd = (event: TransitionEvent) => {
            if ((event.target as Node).contains(node)) {
                updateSide();
            }
        };

        document.addEventListener('transitionend', handleTransitionEnd);

        // They can get taller while they're showing, as the reason a card can't be played comes and goes.
        const resizeObserver = new ResizeObserver(updateSide);
        resizeObserver.observe(node);

        return () => {
            document.removeEventListener('transitionend', handleTransitionEnd);
            resizeObserver.disconnect();
        };
    }, []);

    return showTraitDescriptions && (
        <div ref={traitsRef} className={styles.traits}>
            {problem && <p className={classNames(traitStyles.trait, traitStyles.problem)}>{problem}</p>}
            {traits?.map(trait => (
                <TraitDescription key={trait} trait={trait} type={ExtraTraitType.Normal} />
            ))}
            {extraTraits && Object.entries(extraTraits).map(([trait, traitType]) => (
                <TraitDescription key={trait} trait={trait as CardTrait} type={traitType} />
            ))}
            {keywords.map(effect => (
                <KeywordDescription key={effect} effect={effect} />
            ))}
        </div>
    );
}
