import { Button } from 'common-ui/components/Button';
import { RadioGroup } from 'common-ui/components/RadioGroup';
import { Slider } from 'common-ui/components/Slider';
import { ToggleButton } from 'common-ui/components/ToggleButton';
import { classNames } from 'common-ui/utils/classNames';
import { FC, ReactNode, useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { Conductor, type ConductorStep, type EncounterOutcome } from '../Conductor';
import { getBand, getGameBandId, getMusicVersion, getSong, getSongs, subscribeToMusic } from '../musicRegistry';
import { layerIds, type LayerId } from '../types/Score';
import { validateScore } from '../utils/validateScore';
import { LayerStrip } from './LayerStrip';
import { liveEncounter } from './liveEncounter';
import { getMixerPlayer, holdMixerPlayer, peekMixerPlayer, releaseMixerPlayer } from './mixerPlayer';
import { applyEvent, applyPreset, initialControls, presets, type LayerControls, type MixerControls, type TimelineEvent } from './mixerState';
import styles from './MusicMixerPanel.module.css';
import type { MusicPlayer } from '../MusicPlayer';
import type { Score, ValidRow } from '../types/ValidScore';

type Props = {
    initialSong?: string;
    children?: ReactNode;
};

interface Settings {
    songId: string;
    volume: number;
    controls: MixerControls;
}

/** What the mixer was set to, kept for when Storybook remounts it after a hot reload, so the music carries on as it was. */
let savedSettings: Settings | null = null;

/** How much damage each Take hit adds to its system, in percent. */
const damagePerHit = 10;

const stepsPerBarDisplay = Array.from({ length: 16 }, (_, index) => index);

/**
 * The music mixer: the real `MusicPlayer`, with sliders and buttons standing in for the game.
 * Scores are edited in `scores/`; saving one swaps it in on the next step, without stopping.
 */
export const MusicMixerPanel: FC<Props> = ({ initialSong = 'firstWords', children }) => {
    // A hot reload registers the changed band or song again, which re-renders this, and validation picks the new one up.
    useSyncExternalStore(subscribeToMusic, getMusicVersion);
    const [settings, setSettings] = useState<Settings>(() => savedSettings ?? {
        songId: initialSong,
        volume: 70,
        controls: initialControls,
    });
    const { songId, volume, controls } = settings;
    // The band the game plays: there's only the one.
    const bandId = getGameBandId() ?? '';

    const band = getBand(bandId);
    const song = getSong(songId);
    const validation = useMemo(() => band && song ? validateScore(band, song) : null, [band, song]);
    const [score, setScore] = useState<Score | null>(() => peekMixerPlayer()?.conductor?.score ?? validation?.score ?? null);

    const [playing, setPlaying] = useState(() => peekMixerPlayer()?.playing ?? false);
    const [ending, setEnding] = useState(() => peekMixerPlayer()?.conductor?.ending ?? false);
    const [step, setStep] = useState<ConductorStep | null>(null);
    const conductorRef = useRef<Conductor | null>(peekMixerPlayer()?.conductor ?? null);
    const scoreIds = useRef({ songId, bandId });
    const meters = useRef(new Map<string, HTMLElement>());
    // Whether the scripted encounter is setting the controls, to hear a whole encounter hands-free.
    const [scripted, setScripted] = useState(false);
    const timelineStart = useRef(0);
    const firedEvents = useRef(0);
    const [lastEvent, setLastEvent] = useState<TimelineEvent | null>(null);
    const unsubscribe = useRef<(() => void) | null>(null);

    const watchPlayer = useCallback((player: MusicPlayer) => {
        unsubscribe.current ??= player.subscribe(() => setPlaying(player.playing));
    }, []);

    useEffect(() => {
        savedSettings = settings;
    }, [settings]);

    // Keep playing through a remount, and stop shortly after the mixer goes away.
    useEffect(() => {
        holdMixerPlayer();
        const player = peekMixerPlayer();
        if (player) {
            watchPlayer(player);
        }
        return () => {
            unsubscribe.current?.();
            unsubscribe.current = null;
            releaseMixerPlayer();
        };
    }, [watchPlayer]);

    // A changed score: swap it in straight away if it's a hot reload of what's playing, or at the next bar for another song or band.
    // A score with errors leaves the last good one playing.
    useEffect(() => {
        const next = validation?.score;
        if (!next) {
            return;
        }
        setScore(next);
        const conductor = conductorRef.current;
        if (conductor) {
            const sameMusic = scoreIds.current.songId === songId && scoreIds.current.bandId === bandId;
            if (sameMusic) {
                peekMixerPlayer()?.setScore(next);
            } else {
                conductor.changeSong(next);
            }
        }
        scoreIds.current = { songId, bandId };
    }, [validation, songId, bandId]);

    // The sliders stand in for the game's inputs.
    useEffect(() => {
        const conductor = conductorRef.current;
        if (!conductor) {
            return;
        }
        conductor.setStage(controls.stage);
        conductor.setPaused(controls.paused);
        for (const id of layerIds) {
            conductor.setPower(id, controls.layers[id].power);
            conductor.setDamage(id, controls.layers[id].damage / 100);
        }
    }, [controls, playing]);

    useEffect(() => {
        const player = peekMixerPlayer();
        for (const id of layerIds) {
            player?.setMuted(id, controls.layers[id].muted);
            player?.setSolo(id, controls.layers[id].solo);
        }
        player?.setMuted('melody', controls.melody.muted);
        player?.setSolo('melody', controls.melody.solo);
    }, [controls.layers, controls.melody, playing]);

    useEffect(() => {
        const player = peekMixerPlayer();
        if (player) {
            player.volume = volume / 100;
        }
    }, [volume, playing]);

    const updateControls = useCallback((update: (controls: MixerControls) => MixerControls) =>
        setSettings(settings => ({ ...settings, controls: update(settings.controls) })), []);

    const updateLayer = (id: LayerId, changes: Partial<LayerControls>) => updateControls(controls => ({
        ...controls,
        layers: { ...controls.layers, [id]: { ...controls.layers[id], ...changes } },
    }));

    const end = useCallback((outcome: EncounterOutcome) => {
        conductorRef.current?.end(outcome);
        setEnding(true);
    }, []);

    const playEvent = useCallback((event: TimelineEvent) => {
        updateControls(controls => applyEvent(controls, event));
        const conductor = conductorRef.current;
        for (const id of event.cards ?? []) {
            conductor?.playCard(id);
        }
        for (const id of event.hits ?? []) {
            conductor?.hit(id);
        }
        if (event.shots) {
            conductor?.shotsFired();
        }
        if (event.end) {
            end(event.end);
        }
        setLastEvent(event);
    }, [updateControls, end]);

    // Follow what's sounding: the step display, the meters, and the timeline.
    useEffect(() => {
        if (!playing) {
            setStep(null);
            for (const meter of meters.current.values()) {
                meter.style.width = '0';
            }
            return;
        }

        let frame = requestAnimationFrame(function update() {
            const player = peekMixerPlayer();
            if (player) {
                const current = player.currentStep;
                setStep(previous => previous === current ? previous : current);
                for (const [id, meter] of meters.current) {
                    meter.style.width = `${player.meter(id as LayerId) * 100}%`;
                }

                const elapsed = player.context.currentTime - timelineStart.current;
                while (scripted && firedEvents.current < liveEncounter.length && liveEncounter[firedEvents.current].at <= elapsed) {
                    playEvent(liveEncounter[firedEvents.current++]);
                }
            }
            frame = requestAnimationFrame(update);
        });
        return () => cancelAnimationFrame(frame);
    }, [playing, scripted, playEvent]);

    /** Start from the top: with the controls as they are, or with the scripted encounter setting them as it goes. */
    const start = (script: boolean) => {
        const player = getMixerPlayer();
        if (!player || !score) {
            return;
        }

        let startingControls = controls;
        firedEvents.current = 0;
        setLastEvent(null);
        setScripted(script);
        if (script) {
            startingControls = initialControls;
            updateControls(() => initialControls);
        }

        const conductor = new Conductor(score);
        conductorRef.current = conductor;
        scoreIds.current = { songId, bandId };
        conductor.setStage(startingControls.stage);
        for (const id of layerIds) {
            conductor.setPower(id, startingControls.layers[id].power);
            conductor.setDamage(id, startingControls.layers[id].damage / 100);
        }

        player.onFinished = () => {
            conductorRef.current = null;
            setEnding(false);
        };
        watchPlayer(player);
        player.start(conductor);
        timelineStart.current = player.context.currentTime;
        setEnding(false);
        setPlaying(true);
    };

    const stop = () => {
        conductorRef.current = null;
        setScripted(false);
        peekMixerPlayer()?.stop();
        setEnding(false);
        setPlaying(false);
    };

    const errors = validation?.errors ?? (band && song ? [] : ['That song isn\'t registered']);
    const stageCount = score?.stages.length ?? 1;
    const chords = step?.chords ?? score?.stages[Math.min(controls.stage, stageCount - 1)].chords.map(chord => chord.name) ?? [];

    return (
        <div className={styles.mixer}>
            <header className={styles.top}>
                <div className={styles.intro}>
                    <h1>Music mixer</h1>
                    <p>
                        One layer per system, each a section of a recorded orchestra. Intensity follows power, held under a ceiling that builds through the encounter and rises with heat from cards,
                        hits and shots, and only the leading layers get busy (6 and 7 are card boosts). Encounter progress moves the chords and melody, and ending the
                        encounter plays the outro. Damage makes a layer struggle, as listed on each strip: it can't get as busy, drops notes off the beat, and is muffled. Scores are in game-ui/src/features/music/scores: save one and it plays on the next step.
                    </p>
                    {children}
                </div>

                <div className={styles.transport}>
                    <Button className={styles.startButton} palette={playing ? 'danger' : 'energy'} onClick={playing ? stop : () => start(false)} disabled={!score}>
                        {playing ? 'Stop' : 'Start'}
                    </Button>
                    <div className={styles.readout}>
                        <span>Tempo</span>
                        <output>{score ? `${score.tempo} bpm` : '-'}</output>
                        <small>set by the song</small>
                    </div>
                    <Slider
                        label="Encounter progress"
                        valueText={step?.inOutro ? 'outro' : `stage ${Math.min(controls.stage, stageCount - 1)} of ${stageCount - 1}`}
                        value={Math.min(controls.stage, stageCount - 1)}
                        min={0}
                        max={stageCount - 1}
                        onValueChange={stage => updateControls(controls => ({ ...controls, stage }))}
                    />
                    <Slider label="Master" valueText={`${volume}%`} value={volume} min={0} max={100} onValueChange={volume => setSettings(settings => ({ ...settings, volume }))} />

                    <div className={styles.toggles}>
                        <ToggleButton pressed={controls.paused} onPressedChanged={paused => updateControls(controls => ({ ...controls, paused }))}>
                            Paused
                        </ToggleButton>
                        {/* Starts again from the top, then the script sets the controls; letting go of it leaves them for the sliders, still playing. */}
                        <ToggleButton
                            pressed={scripted}
                            disabled={!score}
                            onPressedChanged={script => (script ? start(true) : setScripted(false))}
                        >
                            Scripted encounter
                        </ToggleButton>
                    </div>
                    <div className={styles.ending}>
                        <Button palette="good" onClick={() => end('success')} disabled={!playing || ending}>End: success</Button>
                        <Button palette="danger" onClick={() => end('failure')} disabled={!playing || ending}>End: failure</Button>
                    </div>

                    <div className={styles.heat}>
                        <Button palette="energy" className={styles.shotsButton} onClick={() => conductorRef.current?.shotsFired()} disabled={!playing}>Shots fired</Button>
                        <span>{`Ceiling ${step ? step.ceiling : '-'}`}</span>
                        <div className={styles.heatBar} title="Encounter heat"><i style={{ width: `${(step?.heat ?? 0) * 100}%` }} /></div>
                        <output>{`heat ${Math.round((step?.heat ?? 0) * 100)}%`}</output>
                    </div>
                </div>

                <div className={styles.pickers}>
                    <span>Song</span>
                    <RadioGroup
                        value={songId}
                        setValue={songId => setSettings(settings => ({ ...settings, songId }))}
                        options={getSongs().map(([id, song]) => ({ id, label: song.name, disabled: ending }))}
                    />
                    <span className={styles.hint}>While playing, a new song starts at the next bar.</span>
                </div>

                <div className={styles.clock}>
                    <div className={styles.chords}>
                        {chords.map((chord, index) => <b key={index} className={step?.chordIndex === index ? styles.on : undefined}>{chord}</b>)}
                    </div>
                    <div className={styles.steps}>
                        {stepsPerBarDisplay.map(index => <i key={index} className={step?.stepInBar === index && !step.held ? styles.on : undefined} />)}
                    </div>
                    <div className={styles.melody}>
                        <span>{score?.melody ? `Melody: ${score.melody.instrument.name.toLowerCase()}` : 'No melody'}</span>
                        <Button
                            className={controls.melody.muted ? styles.pressed : undefined}
                            palette="grey"
                            aria-pressed={controls.melody.muted}
                            icon="M"
                            ariaLabel="Mute the melody"
                            disabled={!score?.melody}
                            onClick={() => updateControls(controls => ({ ...controls, melody: { ...controls.melody, muted: !controls.melody.muted } }))}
                        />
                        <Button
                            className={controls.melody.solo ? styles.pressed : undefined}
                            palette="grey"
                            aria-pressed={controls.melody.solo}
                            icon="S"
                            ariaLabel="Solo the melody"
                            disabled={!score?.melody}
                            onClick={() => updateControls(controls => ({ ...controls, melody: { ...controls.melody, solo: !controls.melody.solo } }))}
                        />
                    </div>
                    <div className={styles.presets}>
                        <span>Presets</span>
                        {presets.map(preset => (
                            <Button key={preset.name} palette="grey" onClick={() => updateControls(controls => applyPreset(controls, preset))}>{preset.name}</Button>
                        ))}
                    </div>
                </div>

                <div className={classNames(styles.status, errors.length ? styles.bad : null)} role="status">
                    {errors.length
                        ? (
                            <>
                                <b>{score ? 'Still playing the last version that worked.' : 'This score has errors.'}</b>
                                <ul>{errors.slice(0, 8).map(error => <li key={error}>{error}</li>)}</ul>
                            </>
                        )
                        : score && `${score.songName}, with the ${score.bandName}: ${score.layers.length} layers, ${score.stages.length} progress stages.`}
                    {lastEvent && <p className={styles.event}>{lastEvent.says}</p>}
                </div>
            </header>

            <main className={styles.strips}>
                {score?.layers.map(layer => (
                    <LayerStrip
                        key={layer.id}
                        layer={layer}
                        controls={controls.layers[layer.id]}
                        status={step?.layers.find(status => status.id === layer.id) ?? null}
                        playing={playing}
                        meterRef={(element) => {
                            if (element) {
                                meters.current.set(layer.id, element);
                            } else {
                                meters.current.delete(layer.id);
                            }
                        }}
                        onChange={changes => updateLayer(layer.id, changes)}
                        onPlayCard={() => conductorRef.current?.playCard(layer.id)}
                        onHit={() => {
                            conductorRef.current?.hit(layer.id);
                            // A hit also leaves its system more damaged, as in the game.
                            updateControls(controls => ({
                                ...controls,
                                layers: { ...controls.layers, [layer.id]: { ...controls.layers[layer.id], damage: Math.min(100, controls.layers[layer.id].damage + damagePerHit) } },
                            }));
                        }}
                    />
                ))}
            </main>

            {score && <ScoreSummary score={score} />}
            {scripted && <Timeline timeline={liveEncounter} current={lastEvent} />}
        </div>
    );
};

/** The score as the conductor reads it: each stage's chords, and each layer's rows. */
const ScoreSummary: FC<{ score: Score }> = ({ score }) => (
    <section className={styles.score} aria-label="Score">
        <h2>Score</h2>
        <div>
            <h3>Chords</h3>
            <ol className={styles.sections}>
                {score.stages.map((stage, index) => (
                    <li key={index}>
                        <b>{`Stage ${index}`}</b>
                        <span>{stage.chords.map(chord => chord.name).join(' ')}</span>
                        <small>{stage.melodyLength ? `${stage.melodyLength / 16} bar melody` : 'no melody'}</small>
                    </li>
                ))}
                <li>
                    <b>Outro</b>
                    <span>{score.outro.chords.map(chord => chord.name).join(' ')}</span>
                    <small>{score.outro.melodyLength ? `${score.outro.melodyLength / 16} bar melody` : 'no melody'}</small>
                </li>
            </ol>
        </div>
        {score.layers.map(layer => (
            <div key={layer.id}>
                <h3>{layer.name}</h3>
                <ol className={styles.rows}>
                    {layer.rows.map((row, index) => (
                        <li key={index}>
                            <b>{row.end ? 'end' : row.min === row.max ? row.min : row.max === 7 ? `${row.min}+` : `${row.min}-${row.max}`}</b>
                            <span>{[stagesLabel(row), row.drum, `vel ${row.velocity}`, row.octave && `octave ${row.octave > 0 ? '+' : ''}${row.octave}`, row.harmony && `harmony ${row.harmony}`].filter(Boolean).join(' · ')}</span>
                            <small>{`${row.events.length} ${row.events.length === 1 ? 'note' : 'notes'}`}</small>
                        </li>
                    ))}
                </ol>
            </div>
        ))}
    </section>
);

const Timeline: FC<{ timeline: readonly TimelineEvent[]; current: TimelineEvent | null }> = ({ timeline, current }) => (
    <section className={styles.score} aria-label="Timeline">
        <h2>Timeline</h2>
        <ol className={styles.timeline}>
            {timeline.map((event, index) => (
                <li key={index} className={event === current ? styles.on : undefined}>
                    <b>{`${Math.floor(event.at / 60)}:${String(event.at % 60).padStart(2, '0')}`}</b>
                    <span>{event.says}</span>
                </li>
            ))}
        </ol>
    </section>
);

/** Which stages a row plays in, if not all of them. */
function stagesLabel(row: ValidRow) {
    if (row.firstStage === 0 && row.lastStage === Infinity) {
        return null;
    }
    return row.lastStage === Infinity ? `stage ${row.firstStage}+` : row.firstStage === row.lastStage ? `stage ${row.firstStage}` : `stages ${row.firstStage}-${row.lastStage}`;
}
