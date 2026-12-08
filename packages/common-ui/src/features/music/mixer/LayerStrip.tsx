import { FC, RefCallback } from 'react';
import { Button } from '../../../components/Button';
import { Slider } from '../../../components/Slider';
import crewStyles from '../../../CrewColors.module.css';
import { classNames } from '../../../utils/classNames';
import { describeRule } from './describeRule';
import styles from './MusicMixerPanel.module.css';
import type { LayerStatus } from '../Conductor';
import type { LayerControls } from './mixerState';
import type { VoiceType } from '../types/Score';
import type { ValidLayer } from '../types/ValidScore';

const voiceNames: Record<VoiceType, string> = {
    bass: 'Bass',
    pluck: 'Pluck arpeggio',
    bell: 'FM bells',
    pad: 'Pad chords',
    brass: 'Synth brass',
    strings: 'Strings',
    horns: 'Horns',
    timpani: 'Timpani',
    guitar: 'Guitar',
    drums: 'Drums',
};

const powerNames = ['Off', 'Power 1', 'Power 2', 'Power 3', 'Power 4', 'Power 5', 'Boost +1', 'Boost +2'];

const colorClasses: Record<string, string | undefined> = {
    helm: crewStyles.helm,
    tactical: crewStyles.tactical,
    science: crewStyles.science,
    engineer: crewStyles.engineer,
    reactor: styles.reactor,
    hull: styles.hull,
};

type Props = {
    layer: ValidLayer;
    controls: LayerControls;
    status: LayerStatus | null;
    playing: boolean;
    meterRef: RefCallback<HTMLElement>;
    onChange: (controls: Partial<LayerControls>) => void;
    onPlayCard: () => void;
    onHit: () => void;
};

/** A channel strip for one layer: its meter, the power and damage sliders standing in for its system, and its damage rules. */
export const LayerStrip: FC<Props> = ({ layer, controls, status, playing, meterRef, onChange, onPlayCard, onHit }) => {
    const level = status?.level ?? controls.power;
    const damage = status?.damage ?? controls.damage;
    const hitDamage = Math.round(status?.hitDamage ?? 0);

    const intensityText = status && level !== controls.power
        ? (
            <>
                {powerNames[controls.power]}
                {' '}
                <span className={styles.boost}>{`→ ${level}`}</span>
                {' '}
                <span className={styles.reason}>{status.reason}</span>
            </>
        )
        : powerNames[controls.power];

    return (
        <section className={classNames(styles.strip, colorClasses[layer.id])} aria-label={layer.name}>
            <header className={styles.stripHeader}>
                <h2>{layer.name}</h2>
                <span className={styles.voice}>{[...new Set([layer.voice, ...layer.rows.map(row => row.voice)])].map(voice => voiceNames[voice]).join(' + ')}</span>
            </header>

            <div className={styles.meter}><i ref={meterRef} /></div>

            <Slider
                label="Intensity"
                valueText={intensityText}
                value={controls.power}
                min={0}
                max={7}
                onValueChange={power => onChange({ power })}
            />
            <Slider
                label="Damage"
                palette="danger"
                valueText={hitDamage > 1 ? (
                    <>
                        {`${controls.damage}% `}
                        <span className={styles.hit}>{`+${hitDamage}`}</span>
                    </>
                ) : `${controls.damage}%`}
                value={controls.damage}
                min={0}
                max={100}
                onValueChange={damage => onChange({ damage })}
            />

            <div className={classNames(styles.stripButtons, layer.cards ? null : styles.noCards)}>
                {layer.cards && <Button onClick={onPlayCard} disabled={!playing}>Play card</Button>}
                <Button palette="danger" onClick={onHit} disabled={!playing}>Take hit</Button>
                <Button
                    className={controls.muted ? styles.pressed : undefined}
                    palette="grey"
                    aria-pressed={controls.muted}
                    icon="M"
                    ariaLabel={`Mute ${layer.name}`}
                    onClick={() => onChange({ muted: !controls.muted })}
                />
                <Button
                    className={controls.solo ? styles.pressed : undefined}
                    palette="grey"
                    aria-pressed={controls.solo}
                    icon="S"
                    ariaLabel={`Solo ${layer.name}`}
                    onClick={() => onChange({ solo: !controls.solo })}
                />
            </div>

            <ol className={styles.rules} aria-label="Wrong notes from damage">
                {layer.damage.map((rule, index) => {
                    const active = rule.above < damage;
                    const hasNote = status?.rulesWithNotes[index] ?? true;
                    return (
                        <li key={index} className={classNames(active ? styles.ruleActive : null, active && !hasNote ? styles.ruleIdle : null)}>
                            <b>{`>${rule.above}%`}</b>
                            <span>{describeRule(rule, layer.voice)}</span>
                        </li>
                    );
                })}
            </ol>
        </section>
    );
};
