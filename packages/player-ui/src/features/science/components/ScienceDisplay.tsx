import { Snapshot } from '@colyseus/react';
import { CardInstance } from 'common-data/features/cards/types/CardInstance';
import { CardTargetType } from 'common-data/features/cards/types/CardTargetType';
import { CardType, EnemyTargetedCardType } from 'common-data/features/cards/utils/cardDefinitions';
import { GameObjectInfo, RelationshipViewer, ScannedEngineerInfo, ScannedHelmInfo, ScannedHullInfo, ScannedScienceInfo, ScannedSystemOrderInfo, ScannedTacticalInfo, WeakPointInfo } from 'common-data/features/space/types/GameObjectInfo';
import { Cooldown } from 'common-data/types/Cooldown';
import { Screen } from 'common-ui/components/Screen';
import crewStyles from 'common-ui/CrewColors.module.css';
import { ComponentProps, useCallback } from 'react';
import { CardUI } from 'src/features/cardui/components/CardUI';
import { useRootClassName } from 'src/hooks/useRootClassName';
import { CrewHeader } from '../../header';
import { getScienceCardProblem } from '../utils/getScienceCardProblem';
import { DeflectorDisplay } from './DeflectorDisplay';
import { GhostNotice } from './GhostNotice';
import { InsightMeter } from './InsightMeter';
import { ScienceTargetList } from './ScienceTargetList';

type Props = Omit<ComponentProps<typeof CrewHeader>, 'crew' | 'handSize'> & {
    power: number;
    playCard: (cardId: number, cardType: CardType, targetType: CardTargetType, targetId: string) => void;
    cards: Snapshot<CardInstance[]>;
    targets: Snapshot<GameObjectInfo[]>;
    scannedShipId: string | null;
    systemOrderByTarget: Partial<Record<string, ScannedSystemOrderInfo>>;
    /** The deflector that would best open up the system being scanned, as its card, if science has found a vulnerability there. */
    identifiedVulnerability: EnemyTargetedCardType | null;
    /** The weak point on that system, if a deflector has made one. */
    weakPoint?: Snapshot<WeakPointInfo> | null;
    /** Whether the system being scanned has a vulnerability left to find. */
    canFindVulnerability?: boolean;
    scannedHelm: Snapshot<ScannedHelmInfo> | null;
    scannedTactical: Snapshot<ScannedTacticalInfo> | null;
    scannedScience: Snapshot<ScannedScienceInfo> | null;
    scannedEngineer: Snapshot<ScannedEngineerInfo> | null;
    /** The hull of the ship being scanned, if any. */
    scannedHull: ScannedHullInfo | null;
    modifierSlot: CardType | null;
    substanceSlot: CardType | null;
    deliverySlot: CardType | null;
    deflectorCard: Snapshot<CardInstance>;
    /** The time after firing the deflector in which it can't be fired again, or null when it's ready. */
    deflectorCooldown?: Cooldown | null;
    viewer: RelationshipViewer;
    /** What the crew calls each contact, by object id. */
    contactLabels?: Partial<Record<string, string>>;
    /** How much Insight science holds, which some of its cards spend. */
    insight: number;
    /** The game time at which science last found a sensor ghost where it expected a ship, or 0 if it never has. */
    ghostExposedTime?: number;
    closeRevealedSystem: () => void;
    unmountDeflectorModifier: () => void;
    unmountDeflectorSubstance: () => void;
    unmountDeflectorDelivery: () => void;
};

export const ScienceDisplay = (props: Props) => {
    const {
        cards, playCard, targets, scannedShipId, systemOrderByTarget, modifierSlot, substanceSlot, deliverySlot,
        deflectorCard, deflectorCooldown, viewer, contactLabels, scannedHelm, scannedTactical, scannedScience, scannedEngineer, scannedHull, identifiedVulnerability,
        weakPoint, canFindVulnerability = true,
        insight, ghostExposedTime, closeRevealedSystem, ...headerProps
    } = props;

    useRootClassName(crewStyles.science);

    const isScanningShip = scannedShipId !== null;
    const scannedSystem = scannedHelm ? 'helm' : scannedTactical ? 'tactical' : scannedScience ? 'science' : scannedEngineer ? 'engineer' : null;
    const isScanningSystem = isScanningShip && scannedSystem !== null;

    const hasVulnerabilities = canFindVulnerability || identifiedVulnerability !== null;
    const weakPointBonus = weakPoint?.damageBonus ?? 0;

    const getCardProblem = useCallback(
        (card: Snapshot<CardInstance>) => getScienceCardProblem(card, { insight, isScanningShip, isScanningSystem, hasVulnerabilities, weakPointBonus }),
        [insight, isScanningShip, isScanningSystem, hasVulnerabilities, weakPointBonus]
    );

    return (
        <Screen>
            <CardUI
                playCard={playCard}
                cardHand={cards}
                availablePower={headerProps.power}
                getCardProblem={getCardProblem}
            >
                <CrewHeader
                    crew="science"
                    {...headerProps}
                />

                <InsightMeter insight={insight} />

                <GhostNotice exposedTime={ghostExposedTime ?? 0} />

                <ScienceTargetList
                    targets={targets}
                    scannedShipId={scannedShipId}
                    systemOrderByTarget={systemOrderByTarget}
                    canFindVulnerability={canFindVulnerability}
                    scannedHelm={scannedHelm}
                    scannedTactical={scannedTactical}
                    scannedScience={scannedScience}
                    scannedEngineer={scannedEngineer}
                    scannedHull={scannedHull}
                    viewer={viewer}
                    contactLabels={contactLabels}
                    closeRevealedSystem={closeRevealedSystem}
                />

                <DeflectorDisplay
                    modifierSlot={modifierSlot}
                    substanceSlot={substanceSlot}
                    deliverySlot={deliverySlot}
                    deflectorCard={deflectorCard}
                    cooldown={deflectorCooldown}
                    scannedSystem={scannedSystem}
                    vulnerability={identifiedVulnerability}
                    weakPoint={weakPoint}
                    availablePower={headerProps.power}
                    unmountModifier={props.unmountDeflectorModifier}
                    unmountSubstance={props.unmountDeflectorSubstance}
                    unmountDelivery={props.unmountDeflectorDelivery}
                />
            </CardUI>
        </Screen>
    );
};
