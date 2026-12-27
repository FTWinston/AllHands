import { ServerAddress } from 'common-data/types/ServerAddress';
import { FC, useState } from 'react';
import { CardCompendium } from '../cardCompendium/CardCompendium';
import { DifficultyMenu } from './components/DifficultyMenu';
import { InGameMenu } from './components/InGameMenu';
import { JoinMenu } from './components/JoinMenu';
import { MainMenu } from './components/MainMenu';
import { SettingsMenu } from './components/SettingsMenu';
import type { FailedJoin } from './types/FailedJoin';
import type { GameDifficulty } from 'common-data/types/GameDifficulty';
import type { ResolutionControls } from 'common-data/types/ResolutionState';
import type { SavedRunInfo } from 'common-data/types/SavedRunInfo';

type Props = {
    isConnectedToGame: boolean;
    /** Set after trying to host a game that couldn't be started, for the main menu to say so. */
    hostingFailed?: boolean;
    /** Set after trying to join a game that couldn't be, which opens the join menu for the address to be corrected. */
    failedJoin?: FailedJoin | null;
    /** What's saved, for the main menu to continue, if anything is. */
    savedRun: SavedRunInfo | null;
    continueRun: () => void;
    hostSingleCrewServer: () => void;
    hostMultiCrewServer: () => void;
    joinServer: (address: ServerAddress) => void;
    difficulty: GameDifficulty;
    /** What the game being played counts as so far (see `GameState`). */
    runDifficulty: GameDifficulty;
    setDifficulty: (difficulty: GameDifficulty) => void;
    /** Missing if this computer's resolution can't be changed. */
    resolutionControls?: ResolutionControls;
    /** Whether the game being played is saved as it goes, so can be quit without losing it. */
    isSaved: boolean;
    resumeGame: () => void;
    disconnect: () => void;
    quit: () => void;
};

export const MenuSelector: FC<Props> = (props) => {
    const [joining, setJoining] = useState(!!props.failedJoin);
    const [viewingCardCompendium, setViewingCardCompendium] = useState(false);
    const [viewingSettings, setViewingSettings] = useState(false);
    const [viewingDifficulty, setViewingDifficulty] = useState(false);

    // Settings can be reached from both the main menu and the in-game menu, and go back to whichever it was.
    if (viewingSettings) {
        return <SettingsMenu resolutionControls={props.resolutionControls} back={() => setViewingSettings(false)} />;
    }

    if (props.isConnectedToGame) {
        if (viewingDifficulty) {
            return (
                <DifficultyMenu
                    difficulty={props.difficulty}
                    runDifficulty={props.runDifficulty}
                    setDifficulty={props.setDifficulty}
                    back={() => setViewingDifficulty(false)}
                />
            );
        }

        return (
            <InGameMenu
                resumeGame={props.resumeGame}
                difficulty={props.difficulty}
                showDifficulty={() => setViewingDifficulty(true)}
                showSettings={() => setViewingSettings(true)}
                isSaved={props.isSaved}
                disconnect={props.disconnect}
            />
        );
    }

    if (joining) {
        return (
            <JoinMenu
                joinServer={props.joinServer}
                failedJoin={props.failedJoin}
                back={() => {
                    setJoining(false);
                    // Forgets any game that couldn't be joined.
                    props.disconnect();
                }}
            />
        );
    }

    if (viewingCardCompendium) {
        return <CardCompendium back={() => setViewingCardCompendium(false)} />;
    }

    return (
        <MainMenu
            hostingFailed={props.hostingFailed}
            savedRun={props.savedRun}
            continueRun={props.continueRun}
            hostSingleCrewServer={props.hostSingleCrewServer}
            hostMultiCrewServer={props.hostMultiCrewServer}
            joinMultiCrewServer={() => setJoining(true)}
            showCardCompendium={() => setViewingCardCompendium(true)}
            showSettings={() => setViewingSettings(true)}
            quit={props.quit}
        />
    );
};
