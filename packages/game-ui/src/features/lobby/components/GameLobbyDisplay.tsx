import { soloCrewIdentifier } from 'common-data/utils/constants';
import { Button } from 'common-ui/components/Button';
import { Checkbox } from 'common-ui/components/Checkbox';
import { Screen } from 'common-ui/components/Screen';
import { default as PowerIcon } from 'common-ui/icons/power.svg?react';
import { FC } from 'react';
import QRCode from 'react-qr-code';
import { ChaseLights } from 'src/components/ChaseLights';
import { CrewStripe } from 'src/components/CrewStripe';
import { DifficultySelect } from 'src/components/DifficultySelect';
import { TopBar } from 'src/components/TopBar';
import styles from './GameLobbyDisplay.module.css';
import { LobbyRole } from './LobbyRole';
import { ShipSelect } from './ShipSelect';
import type { PlayerShipType } from 'common-data/features/ships/utils/playerShips';
import type { GameDifficulty } from 'common-data/types/GameDifficulty';
import type { ServerAddress } from 'common-data/types/ServerAddress';

export type SystemState = 'unoccupied' | 'occupied';

export type Props = {
    serverAddress: ServerAddress;
    crewId: string;
    allowMultipleCrews: boolean;
    disconnect: () => void;
    helmState: SystemState;
    tacticalState: SystemState;
    scienceState: SystemState;
    engineerState: SystemState;
    numUnassigned: number;
    isFull: boolean;
    difficulty: GameDifficulty;
    setDifficulty: (difficulty: GameDifficulty) => void;
    shipType: PlayerShipType;
    setShipType: (shipType: PlayerShipType) => void;
    startsWithTutorial: boolean;
    setStartsWithTutorial: (startsWithTutorial: boolean) => void;
    /** Whether this carries on with a saved game, which already has its ship, and is past the tutorial. */
    isContinued?: boolean;
    /** Seconds until the game starts, once every role is claimed; 0 when not counting down. */
    startCountdown: number;
    /** The countdown has finished, and the lobby is fading out as the game starts. */
    launching?: boolean;
};

export const GameLobbyDisplay: FC<Props> = (props) => {
    const { serverAddress, crewId, allowMultipleCrews, helmState, tacticalState, scienceState, engineerState, numUnassigned, isContinued, startCountdown, launching } = props;

    let serverUrl = `http://${serverAddress.ip}:${serverAddress.port}/`;
    if (crewId !== soloCrewIdentifier) {
        serverUrl += `?crew=${crewId}`;
    }

    const numCrewed = [helmState, tacticalState, scienceState, engineerState]
        .filter(state => state === 'occupied')
        .length;

    return (
        <Screen className={styles.screen}>
            <TopBar
                start={(
                    <>
                        <div className={styles.brand}>
                            <span className={styles.wordmark}>All Hands</span>
                            <CrewStripe />
                        </div>
                        <span className={styles.divider} aria-hidden="true" />
                    </>
                )}
                end={(
                    <Button
                        className={styles.disconnect}
                        onClick={props.disconnect}
                        palette="danger"
                        outlined
                        startIcon={<PowerIcon />}
                    >
                        Quit to main menu
                    </Button>
                )}
            >
                <h1 className={styles.title}>Crew assembly</h1>
                {allowMultipleCrews && (
                    <span className={styles.crewChip}>
                        Crew
                        {' '}
                        {crewId}
                    </span>
                )}
            </TopBar>

            <div className={styles.body}>
                <section className={styles.joinPanel} aria-label="How to join">
                    <p className={styles.label}>Scan to join</p>
                    <div className={styles.qrCodeContainer}>
                        <QRCode
                            className={styles.qrCode}
                            value={serverUrl}
                            size={256}
                            fgColor="var(--space)"
                            bgColor="transparent"
                        />
                        {props.isFull && (
                            <div className={styles.full}>
                                <svg className={styles.check} viewBox="0 0 24 24" aria-hidden="true">
                                    <path d="M5 12.5l4.5 4.5L19 7.5" />
                                </svg>
                                Crew full
                            </div>
                        )}
                    </div>
                    <p className={styles.label}>Or browse on your phone</p>
                    <p className={styles.url}>{serverUrl}</p>
                    <p className={styles.hint}>
                        Each crew member joins on their own phone, and chooses a role.
                    </p>
                    <p className={styles.hint}>
                        If you have a captain, they don't use a phone. They play by talking to the rest of the crew.
                    </p>
                </section>

                <section className={styles.stations} aria-label="Crew roles">
                    <div className={styles.stationsHeader}>
                        <h2 className={styles.label}>Crew roles</h2>
                        <p className={styles.crewedCount}>
                            {numCrewed}
                            {' '}
                            of 4 roles taken
                        </p>
                    </div>

                    <ul className={styles.roleList}>
                        <LobbyRole system="helm" state={helmState} />
                        <LobbyRole system="tactical" state={tacticalState} />
                        <LobbyRole system="science" state={scienceState} />
                        <LobbyRole system="engineer" state={engineerState} />
                    </ul>

                    <div className={styles.choices}>
                        {!isContinued && <ShipSelect value={props.shipType} onChange={props.setShipType} startCountdown={startCountdown} />}
                        <DifficultySelect value={props.difficulty} onChange={props.setDifficulty} />
                        {isContinued
                            ? <p className={styles.continuing}>Continuing saved game</p>
                            : (
                                <Checkbox
                                    label="Tutorial"
                                    name="Shakedown Cruise"
                                    hint="Teaches every role first, in 6 to 8 minutes."
                                    checked={props.startsWithTutorial}
                                    onChange={props.setStartsWithTutorial}
                                />
                            )}
                    </div>

                    {startCountdown > 0 || launching
                        ? (
                            <div className={styles.countdown} role="timer" aria-live="polite">
                                <span className={styles.countdownValue}>{startCountdown}</span>
                                <div className={styles.statusText}>
                                    <p className={styles.statusTitle}>
                                        {startCountdown > 0 ? `Launching in ${startCountdown}` : 'Launching'}
                                    </p>
                                    <p className={styles.statusDetail}>
                                        To hold the launch, any crew member can tap
                                        {' '}
                                        <strong>Change role</strong>
                                        .
                                    </p>
                                </div>
                            </div>
                        )
                        : (
                            <div className={styles.status} role="status">
                                <span className={styles.statusDot} aria-hidden="true" />
                                <div className={styles.statusText}>
                                    <p className={styles.statusTitle}>{getWaitingText(numCrewed, numUnassigned)}</p>
                                    <p className={styles.statusDetail}>The game will start when every role is taken.</p>
                                </div>
                            </div>
                        )}
                </section>
            </div>
            <ChaseLights />
        </Screen>
    );
};

function getWaitingText(numCrewed: number, numUnassigned: number) {
    if (numUnassigned > 0) {
        return `${numUnassigned} crew member${numUnassigned === 1 ? '' : 's'} choosing a role`;
    }

    return numCrewed === 0
        ? 'Waiting for the crew to join'
        : 'Waiting for more crew to join';
}
