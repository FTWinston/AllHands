import { useRoomState } from '@colyseus/react';
import { FieldInfo } from 'common-data/features/space/types/FieldInfo';
import { useWeaponEffects } from 'common-ui/hooks/useWeaponEffects';
import { useCallback } from 'react';
import { StationProps, useStation } from 'src/hooks/useStation';
import { useViewer } from 'src/hooks/useViewer';
import { NonEncounterDisplay } from '../nonEncounter/components/NonEncounterDisplay';
import { HelmDisplay } from './components/HelmDisplay';

export const Helm = (props: StationProps) => {
    const station = useStation(props, 'helm');
    const viewer = useViewer(props, station?.ship);
    const fields = useRoomState(props.room, state => state.fields) as Record<string, FieldInfo> | undefined;
    const weaponEffectsRef = useWeaponEffects(props.room);

    const cancelManeuver = useCallback(() => {
        props.room.send('cancelManeuver');
    }, [props.room]);

    const playNonEncounterCard = useCallback((cardId: number) => {
        props.room.send('playNonEncounterCard', { cardId });
    }, [props.room]);

    if (!station) {
        return <div>Unable to load</div>;
    }

    const { ship, system: helmState, playCard } = station;

    // Outside an encounter, these cards are offered instead of the usual display. At a station, helm's hand only ever holds the Warp Away card.
    if (station.isOutsideEncounter || helmState.nonEncounterCards.length > 0) {
        return (
            <NonEncounterDisplay
                {...station.nonEncounterProps}
                cards={helmState.nonEncounterCards}
                playCard={playNonEncounterCard}
                hand={helmState.hand}
                playHandCard={playCard}
            />
        );
    }

    return (
        <HelmDisplay
            {...station.headerProps}
            cards={helmState.hand}
            coaching={helmState.coaching}
            center={ship.motion}
            objects={station.objects}
            fields={fields}
            viewer={viewer}
            contactLabels={ship.contactLabels as Partial<Record<string, string>> | undefined}
            tacticalTargetId={ship.tacticalTargetId}
            scienceTargetId={ship.scienceTargetId}
            power={helmState.powerLevel}
            playCard={playCard}
            cancelManeuver={cancelManeuver}
            activeManeuver={helmState.activeManeuver}
            momentumLevel={helmState.momentumLevel}
            flyingSteadyPlatform={helmState.flyingSteadyPlatform}
            momentumFade={helmState.momentumFade}
            followOn={helmState.followOn}
            evasion={helmState.currentEvasion}
            weaponEffectsRef={weaponEffectsRef}
        />
    );
};
