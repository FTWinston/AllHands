# Performance

Measured in December 2026, with a whole crew playing *Quarantine Gate*: a viewscreen at 1920x1080, and four phones slowed to a quarter of this computer's speed, to stand in for modest real ones. They play random cards throughout. This was on the branch that was reworking the cards, so the figures differ a little on others.

## Measuring it

```
node profiling/build.mjs                      # builds the working copy into profiling/dist/current
node profiling/profile.mjs --gpu              # plays it, and prints what each screen costs
node profiling/profile.mjs --gpu --profile    # and which functions take the time
node profiling/profile.mjs --soak=quarantineGate,slowBoat,ambush    # memory after each encounter in turn
```

To compare a change, copy `profiling/dist/current` to `profiling/dist/<name>` before rebuilding, then run each with `--build=<name>`. Take turns between them, three times each, with nothing else running: one run can be 10% out, or much more if the computer is busy.

Each screen's figures are only for its page's main thread. What it has the browser's graphics process do is on top of that, and for the viewscreen by itself comes to 2 to 3 times as much. One process does that for all five screens, so `graphicsProcess` is a single figure for the lot, which can't be split between them. It can be over 1000ms a second, as it uses several threads.

Without `--gpu`, all five screens are drawn by one process, in software, so making a phone quicker can make the viewscreen look slower. Don't judge the viewscreen that way.

## What was fixed

Middle of three runs, before and after, with the graphics card:

| | Busy, per second | | Frames a second | | Pauses over 50ms, in 10s | |
|---|---|---|---|---|---|---|
| | before | after | before | after | before | after |
| Tactical | 752ms | 370ms | 40 | 58 | 12 | 1 |
| Helm | 637ms | 528ms | 55 | 57 | 4 | 4 |
| Science | 344ms | 339ms | 57 | 58 | 7 | 3 |
| Engineer | 587ms | 560ms | 47 | 48 | 27 | 24 |
| Viewscreen | 147ms | 87ms | 59 | 60 | 0 | 0 |

- **Card text was measured far too often.** `RestrictedHeightText` finds the biggest text that fits by trying sizes, and did that on every render, even with nothing changed. That was nearly half of all tactical's work, as its weapon slots update constantly. It now only measures when the text or the space for it changes.
- **The hex grid was hundreds of separate lines.** Each cell was stroked by itself, every frame. It's now one path, which takes 0.3ms a frame rather than 1.1ms on the viewscreen (on an RTX 4070). That path is kept until the view's size or zoom changes, which took the script's part of that from 0.14ms to 0.07ms, and from 0.75ms to 0.24ms on helm with a slowed-down processor, zoomed right out.
- **Stars were drawn from images.** Each switched between three of them, a couple of hundred times a frame. They're now rectangles. Along with keeping the hex grid's path, that took the viewscreen's page from 144ms a second to 93ms, and the graphics process from 372ms to 270ms, drawing eight ships at 1920x1080 with nothing firing. Those were measured later, by themselves, on a busier computer, so don't compare them with the table.
- **Dragging re-rendered everything that uses it.** `DragCardProvider` gave out a new context value each time it rendered.

Science and the engineer changed by less than the difference between runs.

## What was fine

- **The server**: a tick takes about 0.5ms, and rarely took over 2ms, of the 50ms it has.
- **Memory**: level over six encounters in a row, on the server and every screen. Each was only played for a few seconds, so this would show something left behind by each encounter, but not a slow leak within a long one.

## What's left

- **The engineer** is now the slowest station. Its time is spread over working out styles and layout for its many effects and timers, with no one cause. It's playable, but the first place to look if a real phone struggles.
- **Helm** re-renders the whole map component every frame. Moving its buttons out of that made no measurable difference, so they were left where they were.
- None of this has been tried on a real phone. Slowing down a computer's processor doesn't imitate a phone's graphics or heat.
