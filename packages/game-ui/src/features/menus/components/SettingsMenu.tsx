import { toggleSoundEnabled, useSoundEnabled } from 'common-ui/features/sound/soundSettings';
import { FC, useState } from 'react';
import { cycleMusicVolume, maxMusicVolume, useMusicVolume } from '../../music/musicSettings';
import { toggleCombatLabels, toggleShakeAndFlashes, useCombatLabels, useShakeAndFlashes } from '../../viewscreen/utils/combatEffectSettings';
import { useResolutionState } from '../hooks/useResolutionState';
import { formatResolution } from '../utils/formatResolution';
import { Menu } from './Menu';
import { MenuItem } from './MenuItem';
import { ResolutionMenu } from './ResolutionMenu';
import type { ResolutionControls } from 'common-data/types/ResolutionState';

type Props = {
    /** Missing if this computer's resolution can't be changed. */
    resolutionControls?: ResolutionControls;
    back: () => void;
};

export const SettingsMenu: FC<Props> = (props) => {
    const soundEnabled = useSoundEnabled();
    const musicVolume = useMusicVolume();
    const combatLabels = useCombatLabels();
    const shakeAndFlashes = useShakeAndFlashes();
    const resolution = useResolutionState(props.resolutionControls);
    const [viewingResolution, setViewingResolution] = useState(false);

    if (viewingResolution && resolution) {
        return <ResolutionMenu state={resolution} controls={props.resolutionControls!} back={() => setViewingResolution(false)} />;
    }

    return (
        <Menu heading="Settings">
            <MenuItem
                text="Sound effects"
                toggledOn={soundEnabled}
                number={1}
                onClick={toggleSoundEnabled}
            />

            <MenuItem
                text="Music"
                value={{ text: musicVolume ? `${musicVolume}/${maxMusicVolume}` : 'Off', on: musicVolume > 0 }}
                number={2}
                onClick={cycleMusicVolume}
            />

            <MenuItem
                text="Combat labels"
                toggledOn={combatLabels}
                number={3}
                onClick={toggleCombatLabels}
            />

            <MenuItem
                text="Shake and flashes"
                toggledOn={shakeAndFlashes}
                number={4}
                onClick={toggleShakeAndFlashes}
            />

            {resolution && (
                <MenuItem
                    text="Resolution"
                    value={resolution.isFullscreen
                        ? { text: formatResolution(resolution.chosen ?? resolution.desktop), on: true }
                        : { text: 'Fullscreen only', on: false }}
                    number={5}
                    onClick={resolution.isFullscreen ? () => setViewingResolution(true) : undefined}
                />
            )}

            <MenuItem
                text="Go back"
                number={resolution ? 6 : 5}
                onClick={props.back}
            />
        </Menu>
    );
};
