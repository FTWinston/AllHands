import { useRoomState } from '@colyseus/react';
import { useCallback } from 'react';
import { useStableOrderedTargets } from 'src/hooks/useStableOrderedTargets';
import { StationProps, useStation } from 'src/hooks/useStation';
import { useViewer } from 'src/hooks/useViewer';
import { NonEncounterDisplay } from '../nonEncounter/components/NonEncounterDisplay';
import { CommsPrompt } from './components/CommsPrompt';
import { SectorMessagePrompt } from './components/SectorMessagePrompt';
import { TacticalDisplay } from './components/TacticalDisplay';
import { useShotResults } from './hooks/useShotResults';
import type { LocksAgainst } from './utils/locksAgainst';
import type { PromptInfo } from 'common-data/features/sectors/types/PromptInfo';
import type { SectorMessageInfo } from 'common-data/features/sectors/types/SectorMessageInfo';

export const Tactical = (props: StationProps) => {
    const station = useStation(props, 'tactical');
    const targets = useStableOrderedTargets(station?.objects, station?.ship);
    const viewer = useViewer(props, station?.ship);
    const message = (useRoomState(props.room, state => state.message) ?? null) as unknown as SectorMessageInfo | null;
    // Dismissing the sector intro fades the screen out, and by then it has been answered.
    const isChangingScene = useRoomState(props.room, state => state.sceneChange) != null;
    const shotResults = useShotResults(props.room, props.shipId);

    const answerPrompt = useCallback((optionId: string) => {
        props.room.send('answerPrompt', { optionId });
    }, [props.room]);
    const dismissMessage = useCallback(() => {
        props.room.send('dismissMessage');
    }, [props.room]);

    const selectTarget = useCallback((targetId: string) => {
        props.room.send('selectTarget', { targetId });
    }, [props.room]);

    const ejectWeapon = useCallback((slotId: string) => {
        props.room.send('ejectWeapon', { slotId });
    }, [props.room]);

    if (!station) {
        return <div>Unable to load</div>;
    }

    const { ship, system: tacticalState, phase } = station;

    if (station.isOutsideEncounter) {
        return (
            <NonEncounterDisplay {...station.nonEncounterProps}>
                {(phase === 'sectorIntro' || phase === 'sectorOutro') && !isChangingScene && (
                    <SectorMessagePrompt message={message} onDismiss={dismissMessage} />
                )}
            </NonEncounterDisplay>
        );
    }

    const prompt = (ship.comms?.prompt ?? null) as unknown as PromptInfo | null;

    return (
        <>
            {prompt && <CommsPrompt prompt={prompt} onAnswer={answerPrompt} />}
            <TacticalDisplay
                {...station.headerProps}
                cards={tacticalState.hand}
                slots={tacticalState.slots}
                shipMotion={ship.motion}
                targets={targets}
                subTargetsByTarget={tacticalState.subTargetsByTarget}
                scannedHull={ship.scannedHull ?? null}
                power={tacticalState.powerLevel}
                playCard={station.playCard}
                ejectWeapon={ejectWeapon}
                viewer={viewer}
                contactLabels={ship.contactLabels as Partial<Record<string, string>> | undefined}
                onTargetSelected={selectTarget}
                lockTargetId={tacticalState.lockTargetId}
                lockLevel={tacticalState.lockLevel}
                locksAgainst={ship.locksAgainst as LocksAgainst | undefined}
                holdingFire={tacticalState.holdingFire}
                hiddenUntil={tacticalState.hiddenUntil}
                shotCalled={!!tacticalState.calledShotTargetId}
                helmAccuracy={tacticalState.helmAccuracy}
                helmEvasionIgnoredId={tacticalState.helmEvasionIgnoredId}
                helmAttackRunPower={tacticalState.helmAttackRunPower}
                helmWorkedSideTargetId={tacticalState.helmWorkedSideTargetId}
                helmWorkedSide={tacticalState.helmWorkedSide}
                helmWorkedSideAccuracy={tacticalState.helmWorkedSideAccuracy}
                shotResults={shotResults}
            />
        </>
    );
};
