import { crewRoleNames, type CrewRoleName } from 'common-data/features/ships/types/CrewRole';
import { Button } from 'common-ui/components/Button';
import { Screen } from 'common-ui/components/Screen';
import crewStyles from 'common-ui/CrewColors.module.css';
import { crewRoleLabels } from 'common-ui/features/crew/utils/crewRoleLabels';
import { classNames } from 'common-ui/utils/classNames';
import { FC } from 'react';
import styles from './RejoinDisplay.module.css';

type Props = {
    emptyStations: readonly CrewRoleName[];
    claim: (station: CrewRoleName) => void;
};

export const RejoinDisplay: FC<Props> = ({ emptyStations, claim }) => (
    <Screen centered padded className={styles.screen}>
        <h1>Rejoin the crew</h1>
        <p>{emptyStations.length > 0 ? 'Take over an empty station:' : 'Every station is taken. You can take one over if someone leaves.'}</p>
        {crewRoleNames.map(station => (
            <Button
                key={station}
                className={classNames(crewStyles[station], styles.station)}
                disabled={!emptyStations.includes(station)}
                onClick={() => claim(station)}
            >
                {crewRoleLabels[station].name}
            </Button>
        ))}
    </Screen>
);
