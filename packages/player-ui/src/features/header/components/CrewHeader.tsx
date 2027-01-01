import { CrewRoleName } from 'common-data/features/ships/types/CrewRole';
import { helmSpeedPerSparePower } from 'common-data/features/ships/utils/powerLevel';
import { Cooldown } from 'common-data/types/Cooldown';
import { Button } from 'common-ui/components/Button';
import { default as AntimatterIcon } from 'common-ui/icons/antimatter.svg?react';
import { SystemIcon } from 'common-ui/icons/systems';
import { classNames } from 'common-ui/utils/classNames';
import { FC, ReactNode } from 'react';
import { CardDropTarget } from 'src/features/cardui/components/CardDropTarget';
import { ActiveCardInfo, discardTargetId } from 'src/features/cardui/components/DragCardProvider';
import { canDiscardCard } from 'src/features/cardui/utils/cardTraits';
import { DeckView } from 'src/features/deck/components/DeckView';
import { DeckViewModel } from 'src/features/deck/types/DeckViewModel';
import { default as DrawIcon } from '../assets/card-draw.svg?react';
import { default as PowerIcon } from '../assets/power.svg?react';
import styles from './CrewHeader.module.css';
import { CrewMenu } from './CrewMenu';
import { NumberIndicator } from './NumberIndicator';

type Props = {
    crew: CrewRoleName;
    onPause: () => void;
    /** Omitted outside an encounter, where no cards are played and antimatter is shown instead. During one, it shows e.g. reactor damage lowering a system's baseline power. */
    power?: number;
    deckSize: number;
    /** The ship's antimatter, shown to every crew member at a station, where it's spent. */
    antimatter?: number;
    cardGeneration?: Cooldown | null;
    /** Outside an encounter, the deck indicator becomes a button that opens this "my deck" view. During one, it is a discard target. */
    deckView?: DeckViewModel | null;
    /** Indicators particular to this station, shown before the shared ones. */
    extraIndicators?: ReactNode;
};

// Kept outside the component so that it never changes.
const acceptsDiscard = ({ cardType, extraTraits }: ActiveCardInfo) => canDiscardCard({ type: cardType, extraTraits });

export const CrewHeader: FC<Props> = (props) => {
    return (
        <div className={styles.crewHeader} data-crew-header>
            <div className={styles.title}>
                <CrewMenu onPause={props.onPause} />

                <SystemIcon system={props.crew} className={styles.titleIcon} />
                <h1 className={styles.titleText}>
                    {props.crew}
                </h1>
            </div>

            <div className={styles.indicators}>
                {props.extraIndicators}

                {props.power !== undefined && (
                    <NumberIndicator
                        value={props.power}
                        icon={PowerIcon}
                        name="Power"
                        ariaLabel={`Power ${props.power}`}
                        description={(
                            <>
                                You can play cards whose cost is not higher than this value. Power
                                {' '}
                                <PowerIcon />
                                {' '}
                                is not consumed by playing cards, and is controlled by the engineer.
                                {props.crew === 'helm' && ` Each level above a maneuver's cost makes it ${helmSpeedPerSparePower}% faster.`}
                            </>
                        )}
                    />
                )}

                {props.antimatter !== undefined && (
                    <NumberIndicator
                        value={props.antimatter}
                        icon={AntimatterIcon}
                        name="Antimatter"
                        ariaLabel={`Antimatter ${props.antimatter}`}
                        description={(
                            <>
                                Antimatter
                                {' '}
                                <AntimatterIcon />
                                {' '}
                                is shared by the whole crew. It is gained by winning encounters and selling cards, and spent on cards at stations.
                            </>
                        )}
                    />
                )}

                {props.deckView
                    ? (
                        <Button
                            className={classNames(styles.deckButton, props.deckView.isOpen ? styles.deckButtonPressed : null)}
                            aria-pressed={props.deckView.isOpen}
                            title="My deck"
                            aria-label={`My deck: ${props.deckSize} ${props.deckSize === 1 ? 'card' : 'cards'}`}
                            onClick={() => props.deckView!.setOpen(!props.deckView!.isOpen)}
                        >
                            <DrawIcon className={styles.deckButtonIcon} />
                            <span className={styles.deckButtonValue}>{props.deckSize}</span>
                        </Button>
                    )
                    : (
                        <CardDropTarget id={discardTargetId} label="Discard" targetType="any" canAcceptCard={acceptsDiscard} className={styles.deckIndicator}>
                            <NumberIndicator
                                value={props.deckSize}
                                icon={DrawIcon}
                                name="Deck"
                                ariaLabel={`Deck, ${props.deckSize} ${props.deckSize === 1 ? 'card' : 'cards'}`}
                                description={(
                                    <>
                                        Discard a card to return it to the bottom of your deck. Tap the card for a button that does so, or drag it here.
                                    </>
                                )}
                                generation={props.cardGeneration}
                                generationTitle="Time until next draw"
                            />
                        </CardDropTarget>
                    )}
            </div>

            {props.deckView && <DeckView {...props.deckView} />}
        </div>
    );
};
