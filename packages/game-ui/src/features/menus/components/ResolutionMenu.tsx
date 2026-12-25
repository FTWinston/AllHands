import { Select } from 'common-ui/components/Select';
import { FC, useEffect, useRef, useState } from 'react';
import { formatResolution } from '../utils/formatResolution';
import { KeepResolutionDialog } from './KeepResolutionDialog';
import { Menu } from './Menu';
import { MenuItem } from './MenuItem';
import styles from './ResolutionMenu.module.css';
import type { ResolutionControls, ResolutionState } from 'common-data/types/ResolutionState';

type Props = {
    state: ResolutionState;
    controls: ResolutionControls;
    back: () => void;
};

/** Changes the resolution of the display that the game's on, for as long as it's being played. */
export const ResolutionMenu: FC<Props> = ({ state, controls, back }) => {
    const { desktop, available, chosen, trial } = state;
    const [failed, setFailed] = useState(false);
    const choice = useRef<HTMLLIElement>(null);
    const isTrying = trial !== null;

    // Asking whether to keep it took the focus from what chose it.
    useEffect(() => {
        const select = choice.current;
        if (isTrying) {
            return () => select?.querySelector<HTMLElement>('[role="combobox"]')?.focus();
        }
    }, [isTrying]);

    const change = async (value: string) => {
        setFailed(false);
        const resolution = available.find(other => formatResolution(other) === value)!;
        setFailed(!await controls.try(resolution));
    };

    return (
        <Menu heading="Settings" problem={failed ? 'This display couldn\'t use that resolution, so it hasn\'t changed.' : undefined}>
            <li ref={choice} className={styles.choice}>
                <Select
                    label="Resolution"
                    options={available.map((resolution, index) => ({
                        value: formatResolution(resolution),
                        label: formatResolution(resolution),
                        detail: index === 0 ? 'Native' : undefined,
                    }))}
                    value={formatResolution(trial?.resolution ?? chosen ?? desktop)}
                    onChange={change}
                />
            </li>

            <MenuItem
                text="Go back"
                number={1}
                onClick={back}
            />

            {trial && (
                <KeepResolutionDialog
                    // Each one that's tried has its own countdown.
                    key={trial.endsAt}
                    endsAt={trial.endsAt}
                    previous={chosen ?? desktop}
                    // Without what they'd be called with, as an event can't be passed on to the app.
                    keep={() => controls.keep()}
                    undo={() => controls.undo()}
                />
            )}
        </Menu>
    );
};
