import { Dialog } from '@base-ui/react/dialog';
import { Tabs } from '@base-ui/react/tabs';
import { crewRoleNames, type CrewRoleName } from 'common-data/features/ships/types/CrewRole';
import { playerShips, playerShipTypes, type PlayerShipType } from 'common-data/features/ships/utils/playerShips';
import { Button } from 'common-ui/components/Button';
import { ObjectIcon } from 'common-ui/objects';
import { FC, useState } from 'react';
import { ShipDetails } from './ShipDetails';
import styles from './ShipPanel.module.css';

type ContentProps = {
    value: PlayerShipType;
    onChange: (value: PlayerShipType) => void;
    /** Seconds until the game starts, or 0 when not counting down. */
    startCountdown: number;
};

type Props = ContentProps & {
    isOpen: boolean;
    setOpen: (open: boolean) => void;
};

/** Shows what each ship starts with, one at a time, to choose between them. */
export const ShipPanel: FC<Props> = ({ isOpen, setOpen, ...contentProps }) => (
    <Dialog.Root open={isOpen} onOpenChange={setOpen}>
        <Dialog.Portal>
            <Dialog.Backdrop className={styles.backdrop} />
            <Dialog.Popup className={styles.panel}>
                <Dialog.Title className={styles.title}>Choose a ship</Dialog.Title>
                <ShipPanelContent {...contentProps} />
            </Dialog.Popup>
        </Dialog.Portal>
    </Dialog.Root>
);

/** Separate, so that it starts at the chosen ship each time it's opened. */
const ShipPanelContent: FC<ContentProps> = ({ value, onChange, startCountdown }) => {
    const [viewing, setViewing] = useState(value);
    // Kept when looking at another ship, to compare the same station's cards.
    const [station, setStation] = useState<CrewRoleName>(crewRoleNames[0]);

    return (
        <>
            <Tabs.Root className={styles.ships} orientation="vertical" value={viewing} onValueChange={setViewing}>
                <Tabs.List className={styles.shipList} aria-label="Ships" activateOnFocus>
                    {playerShipTypes.map(type => (
                        <Tabs.Tab key={type} value={type} className={styles.ship}>
                            <ObjectIcon appearance={playerShips[type].appearance} className={styles.shipIcon} />
                            <span className={styles.shipName}>
                                {playerShips[type].label}
                                {type === value && <span className={styles.current}>Your ship</span>}
                            </span>
                        </Tabs.Tab>
                    ))}
                </Tabs.List>

                {playerShipTypes.map(type => (
                    <Tabs.Panel key={type} value={type} className={styles.details}>
                        <ShipDetails design={playerShips[type]} station={station} setStation={setStation} />
                    </Tabs.Panel>
                ))}
            </Tabs.Root>

            <div className={styles.footer}>
                {/* The lobby's own countdown is behind this. */}
                <p className={styles.countdown} role="timer">{startCountdown > 0 && `Launching in ${startCountdown}`}</p>
                <Dialog.Close render={<Button className={styles.button} outlined>Close</Button>} />
                {viewing !== value && (
                    <Dialog.Close
                        render={<Button className={styles.button} palette="good">Choose this ship</Button>}
                        onClick={() => onChange(viewing)}
                    />
                )}
            </div>
        </>
    );
};
