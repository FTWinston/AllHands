# Recorded instruments

The recordings here are from the [Versilian Community Sample Library](https://github.com/sgossner/VSCO-2-CE) (VSCO 2 Community Edition), by Versilian Studios.
It's public domain ([CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/)), so it's free to use, change and sell, with no credit required.

Each file is one note, named for it (`s` for sharp, so `Fs4.wav` is F#4), cut down from the library's recording:

| Folder | From | Dynamic |
| --- | --- | --- |
| `cellos` | `Strings/Cello Section/susvib` | v1 |
| `violins` | `Strings/Violin Section/susVib` | v1 |
| `horn` | `Brass/F Horn/sus` | v2, or v1 for the two highest |
| `harp` | `Strings/Harp` | mf |
| `timpani` | `Percussion/Timpani`, `Timpani1` to `5_Hit_v3_rr1` | v3 |

The library names its string and horn notes an octave lower than usual (its C3 is middle C); the files here use the usual names, where middle C is C4.
The timpani have no note names, so each is named for the nearest note to its principal tone, measured from the recording, and `instruments.ui.ts` says how far off that note it is.

Every recording is mixed to mono, resampled to 24 kHz 16-bit, and trimmed to start at the note:
- The sustained instruments (cellos, violins, horn) are 2 seconds long, evened out in loudness, with their last 0.3 seconds crossfaded into what comes before 1 second in, so they loop seamlessly from 1 second to the end.
- The harp is 2 seconds, and the timpani 2.5 seconds, each faded out over its last 0.3 seconds.
