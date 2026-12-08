import { Button } from 'common-ui/components/Button';
import { Slider } from 'common-ui/components/Slider';
import { ToggleButton } from 'common-ui/components/ToggleButton';
import { FC, useEffect, useMemo, useState } from 'react';
import { getMixerPlayer, holdMixerPlayer, releaseMixerPlayer } from '../mixer/mixerPlayer';
import { getEncounterSongId, getMusicChoices, getSong } from '../musicRegistry';
import { maxMusicVolume } from '../musicSettings';
import { GameMusic, type MusicCue } from './GameMusic';
import styles from './GameMusicPanel.module.css';
import type { ConductorStep } from '../Conductor';

/** An encounter that names no song, to hear which pool song it gets. */
const unnamedEncounter = 'skirmish';

/**
 * The game's music as the viewscreen plays it, with buttons standing in for the game: the main menu's ramp, each encounter's song,
 * the stations' song, and the endings. The ship's systems stay at their last values; use the Music Mixer to try those.
 */
export const GameMusicPanel: FC = () => {
    const music = useMemo(() => new GameMusic(getMixerPlayer), []);
    const [volume, setVolume] = useState(2);
    const [paused, setPaused] = useState(false);
    const [progress, setProgress] = useState(0);
    const [started, setStarted] = useState(false);
    const [step, setStep] = useState<ConductorStep | null>(null);
    const [cue, setCue] = useState<MusicCue>({ kind: 'silence' });

    useEffect(() => {
        holdMixerPlayer();
        return () => {
            music.dispose();
            releaseMixerPlayer();
        };
    }, [music]);

    useEffect(() => {
        const timer = setInterval(() => {
            setStep(music.conductor ? getMixerPlayer()?.currentStep ?? null : null);
            setCue(music.cue);
        }, 200);
        return () => clearInterval(timer);
    }, [music]);

    const play = (next: MusicCue) => {
        if (!started) {
            setStarted(true);
            music.setVolume(volume);
        }
        music.setCue(next);
        setCue(next);
    };

    const encounters = [...Object.keys(getMusicChoices().encounters), unnamedEncounter];
    const songName = (songId: string | null | undefined) => (songId ? getSong(songId)?.name : null) ?? 'none';

    return (
        <div className={styles.panel}>
            <div>
                <h1>Game music</h1>
                <p>
                    What the viewscreen plays:
                    {' '}
                    {songName(getMusicChoices().menu)}
                    {' '}
                    ramping up on the main menu, each encounter&apos;s song,
                    and
                    {' '}
                    {songName(getMusicChoices().station)}
                    {' '}
                    at stations, with silence between them.
                </p>
            </div>

            <section>
                <h2>Where the crew is</h2>
                <div className={styles.row}>
                    <Button onClick={() => play({ kind: 'menu' })}>Main menu</Button>
                    <Button onClick={() => play({ kind: 'station' })}>Station</Button>
                    <Button onClick={() => play({ kind: 'silence' })}>Sector map</Button>
                </div>
                <div className={styles.row}>
                    {encounters.map(encounterId => (
                        <Button key={encounterId} onClick={() => play({ kind: 'encounter', encounterId })}>
                            {encounterId}
                            :
                            {songName(getEncounterSongId(encounterId))}
                        </Button>
                    ))}
                </div>
            </section>

            <section>
                <h2>What happens</h2>
                <div className={styles.row}>
                    <Button onClick={() => music.end('success')}>Success (or the game starting, from the lobby)</Button>
                    <Button onClick={() => music.end('failure')}>Failure</Button>
                    <Button palette="danger" onClick={() => music.cut()}>Ship destroyed</Button>
                    <ToggleButton
                        pressed={paused}
                        onPressedChanged={(pressed) => {
                            setPaused(pressed); music.setPaused(pressed);
                        }}
                    >
                        Paused
                    </ToggleButton>
                </div>
                <Slider
                    label="Encounter progress"
                    value={progress}
                    min={0}
                    max={100}
                    valueText={`${progress}%`}
                    onValueChange={(value) => {
                        setProgress(value); music.setProgress(value / 100);
                    }}
                />
                <Slider
                    label="Music"
                    value={volume}
                    min={0}
                    max={maxMusicVolume}
                    valueText={volume ? `${volume}/${maxMusicVolume}` : 'Off'}
                    onValueChange={(value) => {
                        setVolume(value); if (started) music.setVolume(value);
                    }}
                />
            </section>

            <dl className={styles.status}>
                <dt>Cue</dt>
                <dd>{cue.kind === 'encounter' ? `encounter: ${cue.encounterId}` : cue.kind}</dd>
                <dt>Playing</dt>
                <dd>{music.conductor ? music.conductor.score.songName : 'nothing'}</dd>
                <dt>Stage</dt>
                <dd>{step ? (step.inOutro ? 'outro' : step.stage + 1) : '-'}</dd>
                <dt>Ceiling</dt>
                <dd>{step?.ceiling ?? '-'}</dd>
                <dt>Layers</dt>
                <dd>{step ? step.layers.map(layer => `${layer.id} ${layer.level}`).join(', ') : '-'}</dd>
            </dl>
        </div>
    );
};
