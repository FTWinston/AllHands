import { ServerAddress } from 'common-data/types/ServerAddress';
import { Button } from 'common-ui/components/Button';
import { Input } from 'common-ui/components/Input';
import { FC, useEffect, useId, useRef, useState } from 'react';

import styles from './JoinMenu.module.css';
import { Menu } from './Menu';
import { MenuItem } from './MenuItem';
import type { FailedJoin } from '../types/FailedJoin';

type Props = {
    joinServer: (address: ServerAddress) => void;
    /** Set if the last game tried couldn't be joined, to say why, and start from the address that was tried. */
    failedJoin?: FailedJoin | null;
    back: () => void;
};

export const JoinMenu: FC<Props> = (props) => {
    const { failedJoin } = props;
    const [ipAddress, setIpAddress] = useState(failedJoin?.address.ip ?? '');
    const [port, setPort] = useState(failedJoin?.address.port ?? 0);
    const id = useId();
    const addressRef = useRef<HTMLInputElement>(null);

    // The address is most likely what needs changing.
    useEffect(() => {
        if (failedJoin) {
            addressRef.current?.focus();
        }
    }, [failedJoin]);

    const problemProps = failedJoin
        ? { 'aria-describedby': `${id}-problem`, 'aria-invalid': !failedJoin.wasRefused }
        : undefined;

    return (
        <Menu heading="Join multi-crew game">
            <li>
                <form
                    className={styles.joiningForm}
                    onSubmit={(e) => {
                        e.preventDefault();
                        props.joinServer({
                            ip: ipAddress,
                            port,
                        });
                    }}
                >
                    <div className={styles.field}>
                        <label className={styles.fieldLabel} htmlFor={`${id}-address`}>Server address</label>
                        <Input
                            {...problemProps}
                            ref={addressRef}
                            id={`${id}-address`}
                            className={styles.addressInput}
                            placeholder="IP address"
                            type="text"
                            value={ipAddress}
                            onChange={e =>
                                setIpAddress(e.target.value)}
                        />
                    </div>
                    <div className={styles.field}>
                        <label className={styles.fieldLabel} htmlFor={`${id}-port`}>Port</label>
                        <Input
                            {...problemProps}
                            id={`${id}-port`}
                            className={styles.portInput}
                            placeholder="Port"
                            type="number"
                            value={port === 0 ? '' : port}
                            onChange={e =>
                                setPort(Number(e.target.value))}
                        />
                    </div>
                    <Button
                        className={styles.joinButton}
                        type="submit"
                        disabled={!ipAddress || port <= 0}
                    >
                        Join
                    </Button>
                    {failedJoin && (
                        <p id={`${id}-problem`} className={styles.problem} role="alert">
                            {failedJoin.wasRefused
                                ? 'The game at this address can\'t be joined. It may have already started, or be for a single crew.'
                                : 'No game was found at this address. Check the address and port, then try again.'}
                        </p>
                    )}
                </form>
            </li>

            <MenuItem
                text="Go back"
                number={2}
                onClick={props.back}
            />
        </Menu>
    );
};
