import { useCallback } from 'react';
import { StationProps, useStation } from 'src/hooks/useStation';
import { NonEncounterDisplay } from '../nonEncounter/components/NonEncounterDisplay';
import { EngineerDisplay } from './components/EngineerDisplay';
import type { ShipSystem } from 'common-data/features/ships/types/ShipSystem';

export const Engineer = (props: StationProps) => {
    const station = useStation(props, 'engineer');

    const repair = useCallback((system: ShipSystem) => {
        props.room.send('repair', { system });
    }, [props.room]);

    if (!station) {
        return <div>Unable to load</div>;
    }

    if (station.isOutsideEncounter) {
        return <NonEncounterDisplay {...station.nonEncounterProps} />;
    }

    const { system: engineerState } = station;

    return (
        <EngineerDisplay
            {...station.headerProps}
            cards={engineerState.hand}
            coaching={engineerState.coaching}
            systems={engineerState.systems}
            repairCapacity={engineerState.repairCapacity}
            maxRepairCapacity={engineerState.maxRepairCapacity}
            repair={repair}
            power={engineerState.powerLevel}
            playCard={station.playCard}
        />
    );
};
