import { ComponentProps, FC } from 'react';
import { Menu } from './Menu';
import { MenuItem } from './MenuItem';
import type { SavedRunInfo, SavedRunProblem } from 'common-data/types/SavedRunInfo';

/** Shown on the main menu. There are no numbered releases yet. */
const gameVersion = 'Pre-alpha';

const problemDescriptions: Record<SavedRunProblem, string> = {
    otherVersion: 'Your saved game is from another version.',
    damaged: 'Your saved game is damaged.',
};

type Props = {
    /** Says that the game that was to be hosted couldn't be started. */
    hostingFailed?: boolean;
    /** What's saved, if anything is. */
    savedRun: SavedRunInfo | null;
    continueRun: () => void;
    hostSingleCrewServer: () => void;
    hostMultiCrewServer: () => void;
    joinMultiCrewServer: () => void;
    showCardCompendium: () => void;
    showSettings: () => void;
    quit: () => void;
};

export const MainMenu: FC<Props> = ({ savedRun, ...props }) => {
    const canContinue = savedRun !== null && !('problem' in savedRun);
    const items: ComponentProps<typeof MenuItem>[] = [
        ...savedRun
            ? [
                canContinue
                    ? { text: `Continue: Sector ${savedRun.sectorNumber}`, emphasis: 'primary' as const, onClick: props.continueRun }
                    : { text: 'Continue', detail: problemDescriptions[savedRun.problem] },
            ]
            : [],
        {
            text: 'Start single-crew game',
            emphasis: canContinue ? undefined : 'primary',
            onClick: props.hostSingleCrewServer,
            confirmPrompt: savedRun ? 'This will replace your saved game. Are you sure you want to start a new one?' : undefined,
        },
        { text: 'Host multi-crew game', onClick: props.hostMultiCrewServer },
        { text: 'Join multi-crew game', onClick: props.joinMultiCrewServer },
        { text: 'Card compendium', onClick: props.showCardCompendium },
        { text: 'Settings', onClick: props.showSettings },
        { text: 'Quit', emphasis: 'danger', onClick: props.quit, confirmPrompt: 'Are you sure you want to quit?' },
    ];

    return (
        <Menu
            footer={`Version: ${gameVersion}`}
            problem={props.hostingFailed ? "Couldn't start the game. Is another copy already running?" : undefined}
        >
            {items.map((item, index) => <MenuItem key={item.text} number={index + 1} {...item} />)}
        </Menu>
    );
};
