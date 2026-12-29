import { useCallback } from 'react';
import { useStableOrderedTargets } from 'src/hooks/useStableOrderedTargets';
import { StationProps, useStation } from 'src/hooks/useStation';
import { useViewer } from 'src/hooks/useViewer';
import { NonEncounterDisplay } from '../nonEncounter/components/NonEncounterDisplay';
import { LongRangeSensorList } from './components/LongRangeSensorList';
import { ScienceDisplay } from './components/ScienceDisplay';

export const Science = (props: StationProps) => {
    const station = useStation(props, 'science');
    const targets = useStableOrderedTargets(station?.objects, station?.ship);
    const viewer = useViewer(props, station?.ship);

    const closeRevealedSystem = useCallback(() => {
        props.room.send('closeScan');
    }, [props.room]);

    const unmountDeflectorModifier = useCallback(() => {
        props.room.send('unmountDeflector', { slot: 'modifier' });
    }, [props.room]);

    const unmountDeflectorSubstance = useCallback(() => {
        props.room.send('unmountDeflector', { slot: 'substance' });
    }, [props.room]);

    const unmountDeflectorDelivery = useCallback(() => {
        props.room.send('unmountDeflector', { slot: 'delivery' });
    }, [props.room]);

    if (!station) {
        return <div>Unable to load</div>;
    }

    const { ship, system: scienceState } = station;

    // Outside an encounter, long range sensors show what the next destinations hold, instead of the usual display.
    if (station.isOutsideEncounter) {
        return (
            <NonEncounterDisplay {...station.nonEncounterProps}>
                {station.phase === 'map' && <LongRangeSensorList destinations={scienceState.destinations} />}
            </NonEncounterDisplay>
        );
    }

    return (
        <ScienceDisplay
            {...station.headerProps}
            cards={scienceState.hand}
            targets={targets}
            scannedShipId={scienceState.scannedShipId}
            systemOrderByTarget={scienceState.systemOrderByTarget}
            identifiedVulnerability={scienceState.identifiedVulnerability}
            weakPoint={scienceState.weakPoint}
            canFindVulnerability={scienceState.canFindVulnerability}
            scannedHelm={scienceState.scannedHelm}
            scannedTactical={scienceState.scannedTactical}
            scannedScience={scienceState.scannedScience}
            scannedEngineer={scienceState.scannedEngineer}
            scannedHull={ship.scannedHull ?? null}
            modifierSlot={scienceState.modifierSlotCard?.type ?? null}
            substanceSlot={scienceState.substanceSlotCard?.type ?? null}
            deliverySlot={scienceState.deliverySlotCard?.type ?? null}
            deflectorCard={scienceState.deflectorCard}
            deflectorCooldown={scienceState.deflectorCooldown}
            power={scienceState.powerLevel}
            playCard={station.playCard}
            viewer={viewer}
            contactLabels={ship.contactLabels as Partial<Record<string, string>> | undefined}
            insight={scienceState.insight}
            ghostExposedTime={scienceState.ghostExposedTime}
            closeRevealedSystem={closeRevealedSystem}
            unmountDeflectorDelivery={unmountDeflectorDelivery}
            unmountDeflectorModifier={unmountDeflectorModifier}
            unmountDeflectorSubstance={unmountDeflectorSubstance}
        />
    );
};
