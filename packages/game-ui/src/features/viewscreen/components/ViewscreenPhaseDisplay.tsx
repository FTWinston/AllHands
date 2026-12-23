import { GameEndedDisplay } from 'common-ui/components/GameEndedDisplay';
import { Screen } from 'common-ui/components/Screen';
import { FC, PropsWithChildren } from 'react';
import { SectorMapDisplay } from './SectorMapDisplay';
import { SectorMessageDisplay } from './SectorMessageDisplay';
import { ViewscreenMenuButton } from './ViewscreenMenuButton';
import styles from './ViewscreenPhaseDisplay.module.css';
import type { GameOutcome, GamePhase } from 'common-data/features/sectors/types/GamePhase';
import type { SectorMapInfo } from 'common-data/features/sectors/types/SectorMapInfo';
import type { SectorMessageInfo } from 'common-data/features/sectors/types/SectorMessageInfo';
import type { GameDifficulty } from 'common-data/types/GameDifficulty';

type Props = PropsWithChildren<{
    phase: GamePhase | null;
    /** When the game is over, whatever the phase was, the outcome is shown instead. */
    isEnded?: boolean;
    outcome: GameOutcome | null;
    /** What the run counts as, shown with its outcome. */
    runDifficulty?: GameDifficulty;
    map: SectorMapInfo | null;
    message: SectorMessageInfo | null;
    /** The ship's antimatter, shown alongside the sector map. Omitted when unknown. */
    antimatter?: number;
    showMenu: () => void;
}>;

export const ViewscreenPhaseDisplay: FC<Props> = ({ phase, isEnded, outcome, runDifficulty, map, message, antimatter, showMenu, children }) => {
    let content;
    if (isEnded) {
        content = <GameEndedDisplay outcome={outcome} message={message} runDifficulty={runDifficulty} />;
    } else if (phase === 'map' && map) {
        content = <SectorMapDisplay map={map} antimatter={antimatter} showMenu={showMenu} />;
    } else if ((phase === 'sectorIntro' || phase === 'sectorOutro') && message) {
        content = <SectorMessageDisplay message={message} />;
    } else {
        content = <p className={styles.placeholder} role="status">Preparing...</p>;
    }

    return (
        <Screen>
            {/* The sector map has its own top bar, which holds the menu button. */}
            {!(phase === 'map' && map && !isEnded) && <ViewscreenMenuButton showMenu={showMenu} />}
            {content}
            {children}
        </Screen>
    );
};
