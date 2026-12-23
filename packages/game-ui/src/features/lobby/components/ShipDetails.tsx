import { Tabs } from '@base-ui/react/tabs';
import { crewRoleNames, type CrewRoleName } from 'common-data/features/ships/types/CrewRole';
import { getBasePower, getDeckLimit, getShipStats } from 'common-data/features/ships/utils/playerShipStats';
import crewStyles from 'common-ui/CrewColors.module.css';
import { Card } from 'common-ui/features/cards/components/Card';
import { crewRoleLabels } from 'common-ui/features/crew/utils/crewRoleLabels';
import { SystemIcon } from 'common-ui/icons/systems';
import { ObjectIcon } from 'common-ui/objects';
import { classNames } from 'common-ui/utils/classNames';
import { FC } from 'react';
import styles from './ShipDetails.module.css';
import type { CardType } from 'common-data/features/cards/utils/cardDefinitions';
import type { PlayerShipDesign } from 'common-data/features/ships/utils/playerShips';

type Props = {
    design: PlayerShipDesign;
    /** The station whose cards are shown. */
    station: CrewRoleName;
    setStation: (station: CrewRoleName) => void;
};

/** What a ship is like, and the cards that each of its stations starts with. */
export const ShipDetails: FC<Props> = ({ design, station, setStation }) => {
    const { shields, hull } = getShipStats(design);

    return (
        <div className={styles.root}>
            <div className={styles.summary}>
                <ObjectIcon appearance={design.appearance} className={styles.drawing} />
                <h3 className={styles.name}>{design.label}</h3>
                <p className={styles.description}>{design.description}</p>
                <dl className={styles.stats}>
                    <Stat name="Shields" value={shields} />
                    <Stat name="Hull" value={hull} />
                </dl>
                <table className={styles.stationStats}>
                    <thead>
                        <tr>
                            <td />
                            <th scope="col">Base power</th>
                            <th scope="col">Max cards</th>
                        </tr>
                    </thead>
                    <tbody>
                        {crewRoleNames.map(role => (
                            <tr key={role}>
                                <th scope="row">{crewRoleLabels[role].name}</th>
                                <td>{getBasePower(design, role)}</td>
                                <td>{getDeckLimit(design[role])}</td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>

            <Tabs.Root className={styles.stations} value={station} onValueChange={setStation}>
                <Tabs.List className={styles.stationList} aria-label="Starting cards" activateOnFocus>
                    {crewRoleNames.map(role => (
                        <Tabs.Tab key={role} value={role} className={classNames(styles.station, crewStyles[role])}>
                            <SystemIcon system={role} className={styles.stationIcon} />
                            {crewRoleLabels[role].name}
                        </Tabs.Tab>
                    ))}
                </Tabs.List>

                {crewRoleNames.map(role => (
                    <Tabs.Panel key={role} value={role} className={classNames(styles.cardPanel, crewStyles[role])}>
                        <ul className={styles.cards}>
                            {[...countCards(design[role].cards)].map(([type, count]) => (
                                <li key={type} className={styles.card}>
                                    <Card type={type} />
                                    {count > 1 && <span className={styles.count} role="img" aria-label={`${count} of these`}>{`×${count}`}</span>}
                                </li>
                            ))}
                        </ul>
                    </Tabs.Panel>
                ))}
            </Tabs.Root>
        </div>
    );
};

const Stat: FC<{ name: string; value: number }> = ({ name, value }) => (
    <div className={styles.stat}>
        <dt>{name}</dt>
        <dd>{value}</dd>
    </div>
);

/** How many of each card there are, in the order they first appear. */
function countCards(types: readonly CardType[]): Map<CardType, number> {
    const counts = new Map<CardType, number>();
    for (const type of types) {
        counts.set(type, (counts.get(type) ?? 0) + 1);
    }
    return counts;
}
