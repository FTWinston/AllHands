import { Menu } from '@base-ui/react/menu';
import { Button } from 'common-ui/components/Button';
import { toggleSoundEnabled, useSoundEnabled } from 'common-ui/features/sound/soundSettings';
import { default as MenuIcon } from 'common-ui/icons/hamburger-menu.svg?react';
import { classNames } from 'common-ui/utils/classNames';
import { FC } from 'react';
import { toggleDamageInterference, useDamageInterference } from 'src/features/damage/damageInterferenceSetting';
import { setPinchZoom, usePinchZoom } from 'src/features/zoom/utils/pinchZoomSetting';
import { useResume } from 'src/hooks/usePaused';
import { toggleFullscreen } from '../../../utils/fullscreen';
import styles from './CrewMenu.module.css';

type Props = {
    onPause: () => void;
};

/** The crew header's menu button. */
export const CrewMenu: FC<Props> = (props) => {
    const soundEnabled = useSoundEnabled();
    const hasDamageInterference = useDamageInterference();
    const canPinchZoom = usePinchZoom();
    const resume = useResume();

    return (
        <Menu.Root>
            <Menu.Trigger
                render={(
                    <Button className={styles.menuButton} title="Menu" aria-label="Menu">
                        <MenuIcon className={styles.menuButtonIcon} />
                    </Button>
                )}
            />
            <Menu.Portal>
                <Menu.Backdrop className={styles.backdrop} />
                <Menu.Positioner className={styles.positioner} sideOffset={8} collisionBoundary={document.body}>
                    <Menu.Popup className={styles.popup}>
                        <Menu.Arrow className={styles.arrow} />
                        <Menu.Item
                            className={classNames(styles.item, styles.fullscreenItem)}
                            onClick={toggleFullscreen}
                        >
                            Toggle full screen
                        </Menu.Item>
                        <Menu.CheckboxItem
                            className={classNames(styles.item, styles.toggleItem)}
                            checked={soundEnabled}
                            onCheckedChange={toggleSoundEnabled}
                            closeOnClick
                        >
                            Sound effects
                        </Menu.CheckboxItem>
                        <Menu.CheckboxItem
                            className={classNames(styles.item, styles.toggleItem)}
                            checked={hasDamageInterference}
                            onCheckedChange={toggleDamageInterference}
                            closeOnClick
                        >
                            Damage interference
                        </Menu.CheckboxItem>
                        <Menu.CheckboxItem
                            className={classNames(styles.item, styles.toggleItem)}
                            checked={canPinchZoom}
                            onCheckedChange={setPinchZoom}
                            closeOnClick
                        >
                            Pinch to zoom
                        </Menu.CheckboxItem>
                        <Menu.Separator className={styles.separator} />
                        <Menu.Item
                            className={styles.item}
                            onClick={resume ?? props.onPause}
                        >
                            {resume ? 'Resume game' : 'Pause game'}
                        </Menu.Item>
                    </Menu.Popup>
                </Menu.Positioner>
            </Menu.Portal>
        </Menu.Root>
    );
};
