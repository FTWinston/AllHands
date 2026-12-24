# Plan: procedural encounter music

Bring the [Bridge music layers](https://claude.ai/artifact/QyCPxJdkKd9EFehQFTmqqK) prototype into the game: layered music that follows the ship during an encounter, with a Storybook mixer like the prototype's for writing and tuning it.

**Status:** M1 to M7 and M9 are built, and M8 picks pool songs for sector 1. M3b tried three alternative bands by ear (see **The band**), and the game now plays the one kept, the recorded orchestra. Every decision below was agreed in a design review; see **Decisions** at the end.

- M1 to M4: scores and `validateScore`, the `Conductor`, the `MusicPlayer`, and the Music stories (Music Mixer, with a scripted encounter, and Balance Check), with `npm run test:music-balance`.
- M5: the engine syncs the system summaries, `musicProgress` and `encounterId`, and sends `cardPlayed` and `shipHit` with its `system`.
- M6 and M7: `GameMusic` (`features/music/game/`) decides what plays, and `useGameMusic` drives it from the room through `followGame`, with the **Music** setting.

What the build settled, beyond the plan below:
- The band's crew layers gained small `trim`s (up to 2 dB) so the balance test passes: the prototype had three points about 2 dB over the curve.
- Pausing plays on for a beat as it fades, then holds; resuming jumps to the next bar line.
- A failed encounter's outro holds every layer at the background level, card boosts included.
- The music isn't content: it only exists on the viewscreen, so all of it is in game-ui, in `features/music/`, with the bands, songs and recordings in `features/music/scores/`. The engine only gives it `musicProgress`, the system summaries, `cardPlayed` and `shipHit` (typed in common-data).
- `scores/music.ts` lists the bands and songs, and chooses what the game plays: the band, the menu's and the stations' songs, and each encounter's song by its id. The viewscreen, Storybook and the music's tests register it with `registerGameMusic`. A song with `pool: false`, like the stations', is never picked for an encounter that names none.
- The music is played from above every screen (`GameMusicPlayer` in `GameUI`), not from the viewscreen, which unmounts while paused; the main menu needs it too.
- Silence fades out over 1.2 s, except an outro that's already playing, which finishes. So an encounter's outro carries on over the warp away, and the lobby's over the sector intro.
- The menu plays Drone Chase, the calmest pool song. Its script raises the layers' power over two minutes, moving through the stages, with a card flourish now and then; then it wanders between stages 1 to 3, with a flourish every 25 s.
- The station song is its own (`scores/songs/station.ts`): soft recorded percussion, the band's reactor timpani and sparse harp notes, at reactor 2, science 1 and hull 1, the other layers silent. It ignores the station's outcome, which is set on arrival.
- Music volume steps (off, 1 to 4) set the master volume to 0.2, 0.35, 0.55 or 0.8, defaulting to step 2. Turning it on starts the current music afresh.

M9 measured the Electron viewscreen (dev tools build, Windows): the player counts each step queued less than 20 ms ahead, and each time the page stalls past the 150 ms lookahead so the music skips ahead (`allHandsMusic.player.timing`, and a console warning). Over 7¾ minutes of Slow Boat, Quiet Running and Fever Ship in combat, with dev tools open, 3,800 steps had no late steps, no skips and no long tasks (over 50 ms) on the page. The least lead was 40 ms, at the start. Stalling the page on purpose showed the margin: stalls up to 130 ms passed unheard, and 200 ms or more skipped ahead. So nothing needed changing; if a slower machine shows skips, raise the lookahead first.

Sector 1's encounters (M8) each name a pool song for now. Four would be better with a song of their own:

| Encounter | Song | Its own song? |
| --- | --- | --- |
| Toll Collectors | First Words | No: a wary stand-off with strangers. |
| Dead Weight | First Words | No: bailiffs taking what's owed. |
| Standing Orders | First Words | No. |
| Slow Boat | Drone Chase | No: a long, calm escort. |
| Quiet Running | Nebula Hunt, the stalking hunt | Perhaps: it's the cat-and-mouse of stealth, but in the pool. |
| Last Shuttle Out | Relay Run, the fastest | Yes: an evacuation against the clock, three lanes at once. |
| Fever Ship | Relay Run | Yes: a sick ship, where wrong notes could be part of the tune. |
| The Gate That Never Closed (boss) | Raised Sword, the most heroic | Yes: the sector's boss, in two acts (the gate, then the boat), which `setMusicProgress` could mark. |

## What the prototype settled

- **One layer per system**, all synthesised with Web Audio in the browser, with no audio files.
  - The four crew stations lead: Helm plays a pluck arpeggio, Tactical a guitar, Science bells, Engineering the bassline.
  - The reactor (a pad, its hum) and the hull (drums) don't play cards, and sit about 3 dB further back.
- **Intensity 0 to 7** for each layer: its system's power (1 to 5), plus 2 for a bar when the system plays a card.
- **The build-up.** A ceiling starts at 1 and rises a level every few bars, up to a calm limit. Heat from cards, hits and shots pushes it higher, then fades. Only the two highest layers may go above the background level, unless a card boosts them.
- **Damage makes a layer struggle, never play wrong notes.** Wrong notes were tried first (authored rules that shifted, added, stuttered or cut a note on one beat, above some damage), but even one sounded jarring, and with several systems badly damaged the music sounded bad enough that players would want to turn it off, when they were already under pressure. Instead, above 20, 40, 60 and 80% damage (`damageEffects` in the `Conductor`), a layer is held under a lower intensity ceiling (6, 5, 4, then 3), so it can't get as busy even with a card, and from 40% it drops notes off the beat: the off-beat 16ths, then the off-beat quavers, then beats 2 and 4, but never its downbeats. The mixer also muffles it, a low-pass filter closing from 16 kHz to 900 Hz and turning it down by up to 4 dB, as if heard through a bulkhead. A hit's temporary damage does the same for a moment, so a hit knocks its layer back, and it recovers. The ship sounds like it's struggling, and the music never sounds wrong.
- **Encounter progress** picks the chords and melody, through numbered stages. Ending the encounter plays an outro, then a quiet bar that fades out.
- **A band and songs.** The band (its layers, patterns and build-up settings) is shared. Each song has its tempo, key, chords, melodies and outro, and can override a setting or replace a whole layer. Changing song waits for the next bar.
- **The note clock** runs in a Web Worker, with notes queued 150 ms ahead.
- **Balance is measured, not guessed.** Each layer's A-weighted loudness was measured at every intensity. The crew layers were then tuned to one curve: about −45 dB at level 1, rising to −38 at level 7. That needed `volume`, velocities, and a per-level `trim` in dB for the guitar, whose drive makes it louder as well as grittier.
  - Since replaced by a better measure (see the balance test below), as the recorded orchestra sounded unbalanced while passing this one.

## The music must stay in the background

The only voices that matter are the players', talking to each other across the room. The music is pitched so they can always hear each other; if it gets in the way, they'll mute it.

- The 2 kHz voice-room dip is always on.
- The build-up stays strict: calm 3, two leaders, background 2.
- Music volume defaults low.
- There's no ducking under hails or explosions. Not ducking, rather than ducking well, is what keeps it background: it never gets loud enough to need it.

## Architecture

```
engine ── synced state + messages ──▶ game-ui viewscreen ── useGameMusic(room) ──▶ GameMusic ──▶ MusicPlayer
                                                                                          │
scores/ (bands + songs, TypeScript) ──▶ validateScore ──▶ Score ──▶ Conductor (pure) ──▶ Voices / Mixer (Web Audio)
                                                                     ▲
Storybook mixer ── sliders stand in for the game ─────────────────────┘
```

Music plays **only on the viewscreen**: one shared speaker, one mix. The phones keep their hum and sound effects.

It's split into three layers of code, so most of it can be tested without audio:

1. **Scores and `validateScore`.** Scores are TypeScript objects. Pattern grids stay compact strings inside them, e.g. `{ levels: '3-4', vel: 0.45, grid: '| 1-3- 5-8- 5-3- 5-8- |' }`. A row can also play only in some progress stages (`stages: '2+'`, counted from 0 as the mixer counts them), and a song can add rows to the band's layers (`rows`), which play in the band's own instruments, or in some stages replace the band's patterns for a layer (`replaceRows: { helm: ['1', '3+'] }`). Besides chord notes, a row can name notes (`B4`, `F#4`), which play as written whatever the chord. A stage, or the outro, can turn its melody up or down (`melodyTrim: -2.5`, in dB), as some melodies stand out more than others in the same song. The types check the structure. `validateScore` checks the grids, chords and stages, and turns them into events, reporting errors with the layer and row. Pure; unit tested.
2. **`Conductor`.** Pure state, advanced one 16th step at a time. Given the score and the current inputs (power, damage, card boosts, hits, heat, progress, paused, ending), it returns the notes for that step. It handles the ceiling and heat, the leaders and background, the stage and chord, the melody, the damage rules and the outro. Unit tested, e.g. "with tactical at power 5 and 70% damage, beat 3 is dropped" or "the ceiling reaches 3 after 8 bars".
3. **`MusicPlayer`.** The Web Audio side:
   - the Worker clock and lookahead queue, asking the conductor for each step;
   - the voices: `sampled`, which plays an instrument's recorded notes, and `drums`, which plays its recorded drums. The melody plays recordings too, of the instrument each song names (its `melodyPart`);
   - the per-layer channels (gate, duck, trim, pan, fader, sends) into the master bus (fade, voice-room dip, compressor, limiter).

   It plays no impact or hit sound of its own; the sound effects already do. It's checked by ear and in the story, and unit tests check its scheduling with a fake audio context: the lookahead queue, skipping ahead after a stall, the outro's end, and stopping or fading out.

Everything lives in `game-ui/features/music/`. It shares common-ui's `AudioContext` and unlock from `audio.ts`, with its own output gain.

### The band

A band is a set of voices and patterns for the six layer ids. Bands were swappable, with a band picker in the mixer, so the same song could be compared across them. M3 ported the prototype's band (the Bridge band: pad, pluck arpeggio, guitar, bells, synth bass and electronic drums), and M3b tried an 80s synth score, a synthesised orchestral hybrid and a recorded orchestra. Only the recorded orchestra was kept. The others were removed, with the band picker and the synthesised voices they used (pad, pluck, bells, guitar, synth brass, strings, horns and timpani, bass, and synthesised drums); every layer now plays an instrument's recordings. The melody was a synthesised lead until each song named a recorded instrument for it: cellos for First Words and Sunward, trombones for Relay Run, violins for Drone Chase, trumpets for Raised Sword, a clarinet for Nebula Hunt, and a pipe organ for Spin Match. All but the violins and clarinet play each note as a chord with the two chord notes under it (`chordNotes`), for a broader sound, and play the tune's own note harder than its chord (`lead`, 4 to 6 dB, none for Sunward), louder and brighter, so the tune stands out. (First Words, Relay Run and Drone Chase had a clarinet, an oboe and a flute, with folk-like tunes, as Shakedown, Ion Storm and Convoy Escort, until they were rewritten for a hopeful science-fiction tone. The flute and oboe were then removed, as no song played them.) Each melody's `volume` puts it within about 0.5 dB of the synthesised lead's loudness, around -29 LUFS, but for Spin Match's, which is meant to be prominent, at about -27. Nothing in the music is synthesised now. Each instrument keeps to its range, its recordings give or take two semitones: chords built up from a high key took the band's trumpet and violin figures up to an octave past their highest recordings, played sped up, so the conductor now plays a row an octave down over any chord that would take it out of range, as a whole, keeping its shape. Melodies and notes written by name are written within it.

The **recorded orchestra** (`scores/bands/orchestraBand.ts`) is wholly recorded. The reactor is timpani, the ship's heartbeat; Helm a harp; Tactical a solo trumpet, playing one note at a time (French horns blended in too much); Science violins; Engineering trombones; and the hull orchestral percussion (bass drum, snare, tenor drum, cymbals and triangle), which a `drums` layer plays from an instrument's `drums` recordings. Its `dynamics` are 12 dB, and each section gets busier with intensity, from held notes to ostinatos and arpeggios; notes shorter than 0.4 s play the instruments' `short` (staccato or spiccato) recordings. Bowed and blown notes take a while to speak (a violin's up to 0.2 s), so each recording's lead-in is measured as it loads (where it first gets within 10 dB of its peak), and it starts that much early to put its note on the beat. A `sampled` layer names an `Instrument` (`game-ui/features/music/types/Instrument.ts`), whose recordings are public domain, from VSCO 2 Community Edition, cut down and compressed to Opus, about 2.1 MB in all (1.1 MB of it the songs' melody instruments), in `game-ui/features/music/scores/instruments/` (its README says how). They're imported `?inline`, a chunk each, as the Electron app can't fetch files, and load the first time a band that uses them plays; until then, those layers are silent. They're decoded at their own 24 kHz rather than the device's rate, so the whole orchestra takes about 12 MB once loaded (on top of about 2.5 MB of the files themselves, as base64, which stays loaded). The mixer lets go of an instrument when its band stops using it, and of all of them when the Music setting is turned off, though not when music merely stops, e.g. on the map.

### Songs

- **A shared pool**, in `scores/songs/`. It started with the prototype's Shakedown, Ion Storm and Convoy Escort, whose classical cadences, folk-like woodwind tunes and the band's own patterns sounded more like a period drama than science fiction. They were rewritten, and renamed to hint at what inspired them as Sunward and Spin Match do, as film-score science fiction does it, in harmony and texture rather than synthesisers: modal chords that don't cadence, a held bass note, repeating figures, and long melody notes on strings or brass. First Words, wary and searching (like *Arrival*, whose linguist learns an alien language), is in D minor's Dorian form, its G chord major, over a held D, with the violins ticking between A and D and quickening, breaking off every other bar for a held note or a rise through the chord, under cellos, ending in D major. Drone Chase, calm and full of wonder (like "Cornfield Chase" from *Interstellar*, which scores a drone chased through a cornfield), sways between G and A major (G's Lydian lift) over a held G, until the trombones leave it to follow the chords from stage 2, never cadencing, with the harp rolling an open figure and the violins singing in rising fourths and fifths. Relay Run, driving and determined (like *Mass Effect 2*'s "Suicide Mission", through the Omega 4 relay), moves from E minor to C and A major, with the violins in a 3+3+2 rhythm over semiquavers, punched by the trumpet and trombones, under a trombone call, ending in E major. Each has its own trims, evening out its patterns in the Balance check. Then came Sunward, which keeps one chord progression (Em C G D) through every stage, getting more exciting from stage to stage at the same intensity instead: a figure of two alternating notes passes from the harp to the violins and trumpet, and the rhythm moves from section to section as more join in, through rows it adds to every layer. Its cellos hold broad chords throughout, changing shape as the melody moves between octaves, with colour on top in the last stages. As its layers change from stage to stage more than most songs' do, its trims fit the stages where each layer plays the band's patterns, and the velocities of the rows it adds fit the rest (its figure, sparser than the held chords it takes over from, plays much harder). Spin Match, in A minor at 126 bpm, is tense and epic in the manner of a film score's set piece (its first stage's held notes turned down 2.5 dB, as they rang out over the crotchets that follow): the violins pulse on one note, E, quickening with intensity, under an organ chorale whose motif, a note turning down to its neighbour and back before falling, grows from long falling notes to climbing, detached crotchets from stage to stage, broken in the last stages by two bars of stabs, with the violins and trumpet playing along once they're intense, and at intensities 5 to 7 the harp sweeps up in chromatic runs into each bar's chord. Raised Sword, in D major at 138 bpm, is a brash, heroic march in the manner of a fantasy film's main title (like the Eternia theme from *Masters of the Universe*): a trumpet section plays a theme of short, punched pickups into long notes, its own note 6 dB over its chord and about 1.5 dB louder than the other melodies, over the band's galloping trombones, with the timpani rolling and the violins sweeping up into each bar, a march snare and a cymbal crash on every bar, and the solo trumpet answering in short fanfares; its third stage darkens G major to G minor, then lifts to E major. Nebula Hunt, in C minor at 132 bpm, is a tense, driving hunt (like "Battle in the Mutara Nebula" from *Star Trek II: The Wrath of Khan*): the trombones stalk on a syncopated ostinato with low drums, the harp picks it out above, the violins run up and down the chord, and the trumpet stabs off the beat, while a clarinet hunts in short, insistent figures, a note struck twice then leaping, climbing from its lowest register stage by stage. Its chords circle C minor and A flat without ever reaching the dominant, and it ends in C major. (Their first versions, at 116 and 84 bpm, were too calm: the march too polite, the hunt reflective rather than cat-and-mouse.)
- **Each encounter picks one by name**, by its id, in `scores/music.ts`, or has its own song there (with `pool: false`).
- **An encounter that names neither** gets a pool song picked stably from its encounter id.
- **Station songs** are separate and minimal (see below).
- Songs and bands are client-only, registered by `registerGameMusic` (`scores/music.ts`), which game-ui's entry point, Storybook and the music tests call. A unit test validates every score.

### What the game provides

| Input | Now | Change |
|---|---|---|
| Power of all six systems | Each system's `powerLevel`. The viewscreen sees only hull, science and tactical; helm and engineer are role-only; the reactor isn't synced. | A synced summary for the ship's own clients: power, health and max health per system. |
| Damage per system | `health` / `maxHealth`, with the same gaps. | The same summary. A layer's damage is its own system's `1 − health / maxHealth`. |
| Card played | Not sent. | A `cardPlayed` message `{ system }`, for successful plays by crew systems during an encounter only. Reactor and hull cards never boost. |
| Hit taken | The `shipHit` message `{ damage }`. | Add `system`. That layer stutters and takes temporary damage that fades, and the hit adds heat, both scaled by the share of the system's health it took (full at a quarter). A hit the shields absorbed entirely does nothing. |
| Shots fired | The `weaponEffect` message, type `shot`. | None. |
| Encounter progress | None. | A synced music progress, 0 to 1, computed on the server (see below). |
| Start, end, outcome | `phase`, `encounterOutcome`, `gameStatus`. | None. |
| Paused | `gameStatus` is `paused`. | None. |

### Encounter progress

The server computes progress from 0 to 1, and syncs it. Songs are only in the clients, so the viewscreen maps it onto the song's stages: stage = min(stages − 1, floor(progress × stages)). Progress only moves forwards within an encounter, and the client changes chords only at a bar line.

| Objective | Progress |
|---|---|
| `survive` | Elapsed time ÷ duration |
| `clear` | The share of the encounter's hostile ships gone |
| `boss` | The boss's lost health |
| `disable` | The subject's systems disabled |
| `protect`, `recover` | Elapsed time against a soft expected duration in the encounter definition |
| `reach` | The share of the starting distance covered; moving away doesn't take it back |

An encounter can override this with `setMusicProgress(p)` at its own story beats.

### How it starts and ends

| Moment | Music |
|---|---|
| Main menu and lobby | A pool song, driven by a script rather than a ship. It ramps up over a minute or two, then holds, with occasional scripted card flourishes. It plays its outro when the start countdown ends. |
| Map, sector intro and outro | Silence |
| Combat encounter | The encounter's song, building up from intensity 1 |
| Success | The outro, then the quiet fading bar |
| Failure (objective lost, ship survives) | The same outro, with the leaders capped at background, so it sounds deflated |
| Ship destroyed | Cut hard on the explosion, then silence |
| Station | Its own minimal song: a soft hull beat, the reactor's timpani and sparse harp notes. It ignores power, damage and cards, loops until warp away, then fades over the jump. |
| Paused | Fades out over a beat, holds its place, and resumes at the next bar. The build-up and heat are frozen too. |

### Settings

The settings menu gains **Music**: off plus 4 volume steps, default 2, remembered like the sound toggle. It's independent of **Sound effects**; neither turns off the other.

## The Storybook mixer

A port of the prototype page to a story, `game-ui/features/music/Music Mixer`, using the real `MusicPlayer` and the project's own components:

- **Transport:** Start/Stop, encounter progress, master volume, End encounter (success or failure), Shots fired, Pause, the heat bar and ceiling, and a read-only tempo.
- **Pickers:** every song in the pool and every encounter's own song, by name. There's no band picker, as there's only the one band.
- **A strip per layer:** a meter, intensity and damage sliders, Play card (crew stations only), Take hit, mute and solo, and what damage does to the layer, lighting up as its damage passes each amount.
- **Presets:** Cruise, Battle, Crippled and Last stand.
- **Scripted encounter:** starts again from the top, then sets the controls from a timeline of game inputs (power changes, cards, hits, progress, a pause, the ending), to hear a whole encounter hands-free, with the timeline listed below the score. Letting go of it leaves the controls to the sliders, still playing.
- **No text editor.** Scores are edited in the IDE. Vite hot reload swaps the score module while the same player keeps running, so a save takes effect on the next step without stopping. The mixer shows the parsed score (chords per stage, rows per layer), and any validation errors in its status line while the last valid score keeps playing.
- **Balance check:** plays every layer through intensities 1 to 7 at each progress stage in turn, measures its loudness (see the balance test), and shows it against the target curve, stage by stage, with suggested `trim` values.

The main menu's ramp, which song each encounter gets, and the changes between them are heard in the game itself; `GameMusic` and `followGame` have unit tests. (A Live Encounter story, now the mixer's Scripted encounter button, and a Game Music story, for those, were dropped as adding little.)

### Balance test

A slow test with its own npm script, outside the unit tests, like `test:balance`. It renders each band offline in the Storybook browser runner, at every progress stage, and fails if:

- any crew layer is more than 1.5 dB off the target curve at any intensity;
- or the reactor or hull isn't 2 to 5 dB under it. Their power only goes up to 5, so at 6 and 7 they're held to 5's target.

Each layer is rendered on its own, with its reverb and echo, and measured as ITU-R BS.1770 measures loudness: K-weighted, in 400 ms blocks, gated 10 dB under their average, so a sparse part is measured by how loud it is when it plays, over four bars, a whole chord progression, so it's heard on every chord. That's done twice, for full-range speakers and for small ones that play next to nothing under 200 Hz, and the two are averaged, so a bass line has to have enough overtones to be heard on a laptop.

The target is −28.5 LUFS at intensity 4, rising by the band's `dynamics` (7 dB by default) from intensity 1 to 7. The report suggests a `trim` for every layer: the background layers' aim for 3.5 dB under the target.

With the build-up, the layers with the most power lead, and the others are held at the background level. Ties go to the crew stations, which take turns every `build` bars, so no one station always leads.

## Building it

| Step | What | Done when |
|---|---|---|
| M1 | Score types and `validateScore`, with the prototype's band and songs converted to TypeScript, and tests | Every score validates; errors name the layer and row |
| M2 | `Conductor`, with tests for the build-up, leaders and background, damage, hits, stages, outro, failure, pause | The tests pass with no audio |
| M3 | `MusicPlayer`: voices, mixer, Worker clock | The story sounds the same as the prototype |
| M3b | One or two alternative bands (80s synth score, maybe a hybrid) | You've picked, or mixed, a final band: the recorded orchestra |
| M4 | The Storybook mixer with hot reload, balance check, and the Live encounter story; the balance test | Parity with the prototype page, and the balance test passes |
| M5 | Engine inputs: the system summary, `cardPlayed`, `system` on `shipHit`, the derived and overridable music stage | Engine tests cover each input and every objective's progress |
| M6 | `useGameMusic` in the viewscreen, with endings, pause and the Music setting | Music plays through a real encounter and ends correctly |
| M7 | Station and main-menu music | Both play in the game |
| M8 | Songs for showcase encounters, picked or written | Sector 1's encounters each name a song |
| M9 | Performance pass on the Electron viewscreen | No audible glitches over a long game |

M1 to M4 need nothing from the engine, and M5 needs nothing from M1 to M4, so the two can go in parallel.

### Performance

Web Audio itself runs off the main thread. What can glitch is the scheduler missing its 150 ms window during a main-thread stall, such as a big React render or garbage collection. So:

1. Measure in the real viewscreen: log any step scheduled less than ~20 ms ahead.
2. If that happens, raise the lookahead, or move the conductor into the Worker, which posts note events back.
3. Only then consider a hidden Electron window for music, or an AudioWorklet.

## Decisions

| # | Question | Decision |
|---|---|---|
| 1 | Which client plays music | The viewscreen only |
| 2 | Style | Port the band sound first, then try an 80s synth score (and maybe a hybrid) as swappable bands |
| 3 | Score format | TypeScript, hot reloading in Storybook |
| 4 | Encounter progress | Derived from the objective on the server, forwards only; encounters can override |
| 5 | Outside encounters | Main menu and lobby: a ramping pool song. Stations: a minimal beat. Map and sector intro/outro: silence |
| 6 | Layer damage | Each system's own card health |
| 7 | Grid notation | Compact strings inside typed objects |
| 8 | In-story text editor | Dropped; edit in the IDE |
| 9 | Songs for encounters | A shared pool picked per encounter, or the encounter's own song |
| 10 | Main menu music | Ramp, hold, occasional flourishes; outro when the countdown ends |
| 11 | Station music | Its own 2 or 3 layer song; fades over the warp |
| 12 | Hits | No music impact; the hit system's layer stutters and takes temporary damage |
| 13 | Sharing the speaker | No ducking; the music always stays background |
| 14 | Card boosts | Successful crew-system plays during an encounter only |
| 15 | Endings | Failure: a deflated outro. Destroyed: hard cut |
| 16 | Trying styles | Swappable bands; at most two alternatives before picking |
| 17 | Encounters with no song named | A pool song picked stably from the encounter id |
| 18 | Settings | Separate Music volume (off + 4 steps, default 2); the voice dip is always on |
| 19 | Progress per objective | As in the table above |
| 20 | Pause | Fade out, hold, resume at the next bar; the build-up frozen |
| 21 | Balance guard | A slow offline-render test with its own script |
