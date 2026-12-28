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

### Updating the phones less often

Later that month, with nobody playing any cards, just the game going on around them. Again the middle of three runs, with the graphics card:

| | Updates a second | | Busy, per second | |
|---|---|---|---|---|
| | before | after | before | after |
| Helm | 70 | 1 | 282ms | 195ms |
| Engineer | 39 | 2 | 351ms | 282ms |
| Tactical | 21 | 1 | 153ms | 118ms |
| Science | 21 | 1 | 162ms | 134ms |

An update is React changing the page, which the browser then has to style, lay out and paint. While everyone's playing cards, helm went from 54 of them a second to 22, the engineer from 43 to 11, tactical from 33 to 13, and science from 26 to 8. The computer was too busy to be sure of how much time that saved.

- **Every progress ring had a timer of its own**, which re-rendered it 20 times a second, all out of step with each other. They're now all moved at once, by one timer that writes to their elements (`useCooldownElement`).
- **Helm re-rendered its whole map every frame.** It now only does that while a card is being aimed, and otherwise just draws it, as the viewscreen does. Don't use a value in `HelmSpaceMap`'s render that changes from frame to frame without a card being aimed, as nothing will keep it up to date: work it out as the map is drawn instead.
- **Dragging still re-rendered everything a card can be dropped on**, as dnd-kit gives out a new context of its own whenever the options it's given are new objects. They're now constants, which nearly halved how often helm's hexagons render while playing.
- **Each hexagon of helm's map was a drop target of its own** while a card that goes there was dragged, and dnd-kit is slow with hundreds of them. The map is now one target, which finds the hexagon under the pointer itself (`findTargetAt`). Picking one of those cards up now makes a phone pause for around 75ms, rather than 145ms.

### All of the later changes together

What was on the `card-styles` branch on 24 December, against the same with everything from the architecture review. Both were played as in the first table, taking turns, and these are the middle of three runs:

| | Busy, per second | | Updates a second | |
|---|---|---|---|---|
| | before | after | before | after |
| Helm | 566ms | 472ms | 76 | 22 |
| Engineer | 526ms | 459ms | 59 | 16 |
| Tactical | 299ms | 263ms | 32 | 14 |
| Science | 282ms | 221ms | 28 | 9 |
| Viewscreen | 78ms | 55ms | 12 | 12 |
| Graphics process, for all five | 772ms | 655ms | | |

Every "after" run was better than every "before" one, apart from one of tactical's. Frames a second (57 to 60) and pauses over 50ms didn't change: those that are left come from picking up and playing cards.

### Since then

- **The engineer's upcoming draws faded their colours and glow as they slid**, which the browser has to style and paint every frame. A slide by itself is left to the graphics process. They now change colour in one step, halfway through. With nobody playing any cards, that took the engineer from 324 to 435ms a second, over four runs, to 257 to 331ms. The computer was busy, hence such a spread, but compared with tactical and science in the same runs, it's about a sixth less.
- **The viewscreen is drawn at the display's own resolution**, if that has scaling, with up to 2560x1440 pixels altogether (`maxCanvasPixels`). It used to have one for each CSS pixel, and be stretched. Without scaling, nothing has changed. For a 4K display at 200%, that takes it from 1920x1080 pixels to 2560x1440. This is the viewscreen by itself, taking turns, and the middle of five runs:

    | | Frames a second | | Page, per second | | Graphics process, per second | |
    |---|---|---|---|---|---|---|
    | | before | after | before | after | before | after |
    | With the graphics card, nothing firing | 60 | 60 | 59ms | 63ms | 215ms | 271ms |
    | With the graphics card, in a fight | 60 | 60 | 121ms | 123ms | 451ms | 495ms |
    | Without it, nothing firing | 27 | 18 | all of it | all of it | 65ms | 154ms |
    | Without it, in a fight | 19 | 11 | all of it | all of it | 41ms | 95ms |

    That's about what a real 2560x1440 display has always taken. One of those at 200% gains the most pixels, going from 1280x720 to 2560x1440. With the graphics card, that still has 60 frames a second, but in a fight takes the graphics process from 391ms to 699ms. Without it, it goes from 60 frames a second to 19 with nothing firing, and from 35 to 11 in a fight.

    Without a graphics card, everything's drawn by the processor, and frames a second depend on how many pixels there are, so any cap that leaves this sharper also makes it slower. For 1920x1080 at 200%, with nothing firing, on a quieter computer than for the table: 34 with one pixel for each CSS pixel, 29 with a cap of 2048x1152, 25 with 2240x1260, and 19 with 2560x1440.

    This hasn't been tried on a computer without a separate graphics card, which would use the graphics built into its processor. Those should do better than none at all, but how much better isn't known.
- **The viewscreen's auto-zoom** draws more of the hex grid when it's zoomed out. At its widest, in *Quiet Running* at 1920x1080 with nobody playing, the graphics process went from around 300ms a second to 430ms (for all five screens together, two runs of each, taking turns), and the page's own time didn't change. It ran at 60 frames a second either way, on an RTX 4070. The zoom comes to a complete stop, as the grid's path is only kept while it isn't changing.
- **The Resolution setting** has the display itself use a lower resolution while the game fills it, for computers with a sharp display and weak graphics. Everything's then drawn with fewer pixels, not only space. This is the graphics card's work, as how busy it was times its clock speed, over 3 seconds at a time. All of these ran at 60 frames a second on an RTX 4070, and the last two only drew space with fewer pixels:

    | | Nothing firing | In a fight |
    |---|---|---|
    | 4K display at 200% | 46 to 48 | 43 to 54 |
    | 1920x1080 display | 16 to 17 | not measured |
    | 4K display at 200%, space drawn at 1920x1080 | 34 to 38 | not measured |
    | 4K display at 200%, space drawn at 1280x720 | 31 to 32 | 29 to 32 |

    With Chromium kept from drawing with the graphics card, a fight ran at 33 to 34 frames a second at 4K, and 60 at 1920x1080. Drawing only space with fewer pixels got 35 to 36, so that isn't offered as a setting. Neither has been tried on weak graphics.
- **The hex grid's lines are never thicker than one of the canvas's pixels**, as those are far cheaper for Chromium to draw. Where they'd need to be, each is several thin ones, side by side. With a single thick line for each instead, the first row of that table went from 268ms to 511ms a second in Electron 45.
- **Engine trails** take the viewscreen's page around 0.3ms a frame with four ships, and 1.3ms with 18 that all have two engines (the Combat and Twin Engines stories at 1920x1080, on an RTX 4070, still at 60 frames a second). Each step of a trail's fade is a single outline, shared by every ship of the same color: with a shape for each length of trail instead, a profile put 18 ships at about twice that. What they take the graphics process hasn't been measured.

## What was fine

- **The server**: a tick takes about 0.5ms, and rarely took over 2ms, of the 50ms it has.
- **Memory**: level over six encounters in a row, on the server and every screen. Each was only played for a few seconds, so this would show something left behind by each encounter, but not a slow leak within a long one.

## What's left

- **The engineer** is now the slowest station. Its time is spread over working out styles and layout for its many effects and timers, with no one cause. It's playable, but the first place to look if a real phone struggles.
- **Helm** still pauses for a moment as a card that goes on the map is picked up, as hundreds of hexagons appear at once.
- None of this has been tried on a real phone. Slowing down a computer's processor doesn't imitate a phone's graphics or heat.
