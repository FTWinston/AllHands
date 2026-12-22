import { Screen } from 'common-ui/components/Screen';
import { FC } from 'react';
import styles from './JoinRefused.module.css';
import type { JoinRefusal } from 'common-data/types/JoinRefusal';

const reasons: Record<JoinRefusal, { title: string; detail: string }> = {
    crewFull: {
        title: 'This crew is full',
        detail: 'You\'ll join by yourself if someone leaves.',
    },
    noSuchCrew: {
        title: 'This crew isn\'t in the game',
        detail: 'If this doesn\'t go away, scan the code on the viewscreen again.',
    },
};

type Props = {
    refusal: JoinRefusal;
};

/** Shown to someone the server has turned away, while still trying to join. */
export const JoinRefused: FC<Props> = ({ refusal }) => (
    <Screen centered padded>
        <div role="alert" className={styles.message}>
            <h1 className={styles.title}>{reasons[refusal].title}</h1>
            <p>{reasons[refusal].detail}</p>
        </div>
    </Screen>
);
