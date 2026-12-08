import { cycleMusicVolume, maxMusicVolume, useMusicVolume } from 'common-ui/features/music/musicSettings';
import { toggleSoundEnabled, useSoundEnabled } from 'common-ui/features/sound/soundSettings';
import { FC } from 'react';
import { toggleCombatLabels, toggleShakeAndFlashes, useCombatLabels, useShakeAndFlashes } from '../../viewscreen/utils/combatEffectSettings';
import { Menu } from './Menu';
import { MenuItem } from './MenuItem';

type Props = {
    back: () => void;
};

export const SettingsMenu: FC<Props> = (props) => {
    const soundEnabled = useSoundEnabled();
    const musicVolume = useMusicVolume();
    const combatLabels = useCombatLabels();
    const shakeAndFlashes = useShakeAndFlashes();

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

            <MenuItem
                text="Go back"
                number={5}
                onClick={props.back}
            />
        </Menu>
    );
};
