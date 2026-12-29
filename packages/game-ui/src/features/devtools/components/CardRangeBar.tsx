import { cardRangeEnemyMoves, type CardRangeCommand, type CardRangeInfo, type CardRangeStatus } from 'common-data/features/cards/types/CardRangeInfo';
import { Button } from 'common-ui/components/Button';
import { getCardDefinition } from 'common-ui/features/cards/utils/getUiCardDefinition';
import { classNames } from 'common-ui/utils/classNames';
import { FC, useEffect, useState } from 'react';
import { cardRangeEnemyMoveLabels, cardRangeStatusLabels } from '../utils/cardRangeLabels';
import styles from './CardRangeBar.module.css';
import { CardRangeSystemPicker } from './CardRangeSystemPicker';
import type { ShipSystem } from 'common-data/features/ships/types/ShipSystem';
import type { ColorPalette } from 'common-ui/types/ColorPalette';

type Props = {
    info: CardRangeInfo;
    send: (command: CardRangeCommand) => void;
};

const statusPalettes: Record<CardRangeStatus, ColorPalette> = {
    pass: 'good',
    fail: 'danger',
    skip: 'grey',
};

/** What was added for the card being tried, because it needs it, to say so. */
function describeExtras({ extras, setup }: CardRangeInfo): string[] {
    return [
        extras.loadWeapon && 'weapon loaded',
        extras.ally && !setup.ally && 'ally',
        extras.damageSystems && !setup.damageSystems && 'systems damaged',
        extras.enemiesFire && !setup.enemiesFire && 'enemies firing',
        ...extras.readyWeapons.map(weapon => `${getCardDefinition(weapon).name} ready to fire`),
        extras.targetsEvade && setup.enemyMove === 'still' && 'enemies evading',
        extras.systemsIdentified && 'enemy systems identified',
        extras.extraPower > 0 && `${extras.extraPower} more power than usual`,
        ...extras.helpers.map(helper => getCardDefinition(helper).name),
    ].filter((extra): extra is string => !!extra);
}

/**
 * Dev tools: shown over the viewscreen while the card range is running, to pick which system's cards to try, go from card to card,
 * deal the card again, change what the targets do, and record how it went.
 */
export const CardRangeBar: FC<Props> = ({ info, send }) => {
    const card = info.cards[info.currentIndex];
    const [note, setNote] = useState(card?.note ?? '');

    // Show the note of whichever card is being tried, as that changes.
    useEffect(() => {
        setNote(card?.note ?? '');
    }, [card?.type, card?.note]);

    if (!card) {
        return null;
    }

    const systems = [...new Set(info.cards.map(candidate => candidate.system))] as ShipSystem[];
    const tried = info.cards.filter(candidate => info.system === null || candidate.system === info.system);
    const position = tried.indexOf(card) + 1;
    const tested = tried.filter(candidate => candidate.status).length;
    const extras = describeExtras(info);
    const { setup } = info;

    const mark = (status: CardRangeStatus | null) => send({ action: 'mark', status, note });

    const saveNote = () => {
        if (note.trim() !== (card.note ?? '')) {
            send({ action: 'mark', status: card.status ?? null, note });
        }
    };

    return (
        <div className={styles.root}>
            <div className={styles.header}>
                <span className={styles.name}>{getCardDefinition(card.type).name}</span>
                <span className={styles.details}>
                    {`${card.system} · ${position > 0 ? `${position}/${tried.length}` : 'not in this system'} · ${tested} tested`}
                </span>
                {card.status && (
                    <span className={classNames(styles.status, styles[card.status])}>{cardRangeStatusLabels[card.status]}</span>
                )}
            </div>

            <div className={styles.row}>
                <CardRangeSystemPicker
                    className={styles.select}
                    systems={systems}
                    value={info.system}
                    onChange={system => send({ action: 'filter', system })}
                />
                <Button onClick={() => send({ action: 'step', delta: -1 })} title="Previous card" aria-label="Previous card">◀</Button>
                <Button onClick={() => send({ action: 'step', delta: 1 })} title="Next card" aria-label="Next card">▶</Button>
                <Button onClick={() => send({ action: 'step', delta: 1, untestedOnly: true })} title="Next card without a status">Next untested</Button>
                <Button onClick={() => send({ action: 'replay' })} title="Deal the card again, and any helpers that have been played">Replay</Button>
                <Button onClick={() => send({ action: 'reset' })} outlined title="Set the range up afresh, for this card">Reset</Button>
            </div>

            <div className={styles.row}>
                <span className={styles.label}>Enemies</span>
                {cardRangeEnemyMoves.map(move => (
                    <Button
                        key={move}
                        palette="primary"
                        outlined={setup.enemyMove !== move}
                        onClick={() => send({ action: 'setup', setup: { enemyMove: move } })}
                    >
                        {cardRangeEnemyMoveLabels[move]}
                    </Button>
                ))}
            </div>

            <div className={styles.row}>
                <Button
                    palette="danger"
                    outlined={!setup.enemiesFire}
                    onClick={() => send({ action: 'setup', setup: { enemiesFire: !setup.enemiesFire } })}
                    title="Whether the enemies shoot"
                >
                    Enemies fire
                </Button>
                <Button
                    palette="good"
                    outlined={!setup.ally}
                    onClick={() => send({ action: 'setup', setup: { ally: !setup.ally } })}
                    title="Whether there's a friendly ship (there always is when the enemies attack it)"
                >
                    Ally
                </Button>
                <Button
                    palette="energy"
                    outlined={!setup.damageSystems}
                    onClick={() => send({ action: 'setup', setup: { damageSystems: !setup.damageSystems } })}
                    title="Whether the crew systems start damaged"
                >
                    Damage systems
                </Button>
            </div>

            {extras.length > 0 && (
                <div className={styles.extras}>
                    {`Added for this card: ${extras.join(' · ')}`}
                </div>
            )}

            <div className={styles.row}>
                {(['pass', 'fail', 'skip'] as const).map(status => (
                    <Button
                        key={status}
                        palette={statusPalettes[status]}
                        outlined={card.status !== status}
                        onClick={() => mark(card.status === status ? null : status)}
                    >
                        {cardRangeStatusLabels[status]}
                    </Button>
                ))}
                <input
                    className={styles.note}
                    value={note}
                    placeholder="Note (saved on Enter, or on leaving the box)"
                    onChange={e => setNote(e.target.value)}
                    onBlur={saveNote}
                    onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                            saveNote();
                        }
                    }}
                />
            </div>
        </div>
    );
};
