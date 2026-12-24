# Recorded instruments

The recordings here are from the [Versilian Community Sample Library](https://github.com/sgossner/VSCO-2-CE) (VSCO 2 Community Edition), by Versilian Studios.
It's public domain ([CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/)), so it's free to use, change and sell, with no credit required.

Each file is one note, named for it (`s` for sharp, so `Fs4.ogg` is F#4), or for percussion, the drum it plays. Each is cut down from the library's recording:

| Folder | From | Dynamic |
| --- | --- | --- |
| `violins` | `Strings/Violin Section/susVib` | v1 |
| `violins/short` | `Strings/Violin Section/spic` (`VlnEns_Spic`) | v2, rr1 |
| `trumpet` | `Brass/Trumpet/sus` (`Sum_SHTrumpet_sus`) | v3, rr1 |
| `trumpet/short` | `Brass/Trumpet/stac` (`Sum_SHTrumpet_stac`) | v3, rr1 |
| `trombone` | `Brass/Tenor Trombone/sus` | v2 |
| `trombone/short` | `Brass/Tenor Trombone/stac` | v3, rr1 |
| `harp` | `Strings/Harp`, G3 to D7 every third, and F7 | mf, but f for D7 and F7 |
| `cellos` | `Strings/Cello Section/susvib` | v1 |
| `cellos/short` | `Strings/Cello Section/spic` | v2, RR1 |
| `clarinet` | `Woodwinds/Clarinet/susLong` (`DCClar_susLong`) | v2, rr1 |
| `clarinet/short` | `Woodwinds/Clarinet/stac` | v2, rr1 |
| `organ` | `Keys/Organ/Loud` (`Rode_Man3Open`), keys 22 to 49, every third | Loud |
| `timpani` | `Percussion/Timpani`, `Timpani1` to `5_Hit_v3_rr1` | v3 |
| `percussion` | `kick`: `Percussion/BDrumNewhit_v5_rr1` (bass drum); `snare`: `Percussion/Snare2-HitSN_v7_rr1`; `tom`: `VSCO 1 Percussion/drums/tenor/tenor_lower/tenor_ff_1` (tenor drum); `crash`: `Percussion/cymbal-crash1_ff_rr1` (clash cymbals); `open`: `Percussion/susCymb1-hit_f_rr1` (suspended cymbal); `hat`: `Percussion/Triangle3-Hit_v2_rr1` (triangle) | as listed |

The library names its string, woodwind, trumpet and trombone notes an octave lower than usual (its C3 is middle C); the files here use the usual names, where middle C is C4.
The organ's files are numbered by key, and its open stop sounds an octave lower than its keys usually would: key 22 is A2, measured, and key 37 middle C.
The organ was sampled by Simon Dalzell of Ivy Audio, who, with Versilian Studios, would like to be credited, though the licence doesn't require it.
The timpani have no note names, so each is named for the nearest note to its principal tone, measured from the recording, and `instruments.ui.ts` says how far off that note it is.

Every recording is mixed to mono, resampled to 24 kHz 16-bit, and trimmed to start at the note:
- The sustained ones (violins, cellos, trumpet, trombone and clarinet) are 2 seconds long, with their last 0.3 seconds crossfaded into what comes before 1 second in, so they loop seamlessly from 1 second to the end.
  The organ's loop is a whole number of cycles of its note, about a second, so the crossfade is in step, which a single rank of pipes needs: each is about 2 seconds long.
- The short notes are 0.8 seconds, the harp 2, the timpani 2.5, and the percussion 1 to 3 seconds, each faded out at its end.
- Every one is evened out to the same loudness: the sustained ones over their body, and the rest over their loudest 200 ms. So the bands set how loud each instrument is, by velocity, `volume` and `trim`, rather than the recordings.
- Last, each is compressed to Opus at 64 kbps, in an Ogg file: about 1.8 MB in all, a sixth the size of the WAVs, with no difference to be heard in the band. They were encoded by Chromium's WebCodecs `AudioEncoder`, with the Ogg pages written around its packets.

They're decoded at 24 kHz, rather than at the audio device's rate, which would take twice the memory: about 12 MB for the band's instruments, and 2 to 3 MB more for a song's melody instrument.

The files keep each note's natural attack. The player measures how far in each note is heard to start, and starts the recording that much early, so it's on the beat.

A flute and an oboe were made the same way (from `Woodwinds/Flute/susvib` and `Woodwinds/Oboe/Vib`), and removed once no song played them.

Each instrument plays its patterns within its range: from its lowest recording to its highest, or its own `range` (the timpani's is wider, as a drum stretches well), give or take two semitones, as the recordings are about a third apart. Where a chord would take a row past that, the conductor plays the row an octave down (or up) over that chord, as a whole (`octaveFold`). Notes written by name, and melodies, aren't moved, so they're written within it, as a test checks for every song.

## Making them

`packages/game-ui/scripts/music-samples/prepareSamples.mjs` does all of the above for a folder of a sample library's WAVs, encoding them in Playwright's headless Chromium (`ogg.mjs` writes the Ogg pages).
It measures each note's pitch, and says how far each is from where it should be, and how it decodes.
Its measurement can lose track of high, short notes: for the harp's top notes, it put all but F6 in the wrong octave, and A6 and B6 on the wrong note. So they were named with `--names` and checked another way (the peaks of each one's spectrum). A6 is about 15 cents flat, which its `tuning` corrects; F7 was about 30 cents flat, and retuned with `--tune`, which works when the measurement has the right note in the wrong octave, as it did there.
It was written for the organ, after the others were made, which were done the same way; the organ was made, from the repository root, with:

```
node packages/game-ui/scripts/music-samples/prepareSamples.mjs <folder of Rode_Man3Open WAVs> <output folder> --loop --numbered 23 --reference packages/game-ui/src/features/music/scores/instruments/trombone/C4.ogg
```

Run it with no arguments, or see its header, for its options: `--length` for notes that ring out, `--tune`, `--names` and `--bitrate`.
Chromium's Opus encoder gives a pre-skip of half its real delay, so the script measures the delay by decoding each note, and corrects it, or the notes would come out late and their loops cut short.
