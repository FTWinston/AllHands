import { Button } from 'common-ui/components/Button';
import { Slider } from 'common-ui/components/Slider';
import crewStyles from 'common-ui/CrewColors.module.css';
import { classNames } from 'common-ui/utils/classNames';
import { FC, RefCallback } from 'react';
import { damageEffects, type LayerStatus } from '../Conductor';
import styles from './MusicMixerPanel.module.css';
import type { LayerControls } from './mixerState';
import type { VoiceType } from '../types/Score';
import type { ValidLayer } from '../types/ValidScore';

const voiceNames: Record<VoiceType, string> = {
    sampled: 'Recorded',
    drums: 'Drums',
};

const powerNames = ['Off', 'Power 1', 'Power 2', 'Power 3', 'Power 4', 'Power 5', 'Boost +1', 'Boost +2'];

/** Which notes a damaged layer drops, by which steps of the bar it keeps. */
const dropNames: Record<number, string | null> = { 1: null, 2: 'off-beat 16ths drop', 4: 'off-beat quavers drop', 8: 'beats 2 and 4 drop' };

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

/** A channel strip for one layer: its meter, the power and damage sliders standing in for its system, and what damage does to it. */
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
                <span className={styles.voice}>{layer.instrument?.name ?? voiceNames[layer.voice]}</span>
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

            <ol className={styles.effects} aria-label="What damage does">
                {damageEffects.map(effect => (
                    <li key={effect.above} className={effect.above < damage ? styles.effectActive : undefined}>
                        <b>{`>${effect.above}%`}</b>
                        <span>{[`up to ${effect.ceiling}`, dropNames[effect.keep], 'more muffled'].filter(Boolean).join(', ')}</span>
                    </li>
                ))}
            </ol>
        </section>
    );
};
