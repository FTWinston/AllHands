# Encounter spec: Shakedown Cruise

The tutorial: a spec in the shape of those in [encounter-specs-2.md](encounter-specs-2.md), with the engine pieces it needs first. The fiction is the setting bible's "Before the first run: the shakedown" ([setting bible](https://claude.ai/artifact/CFjxCm7JNV75RjEorUyL15)).

Every number is a starting value, every duration is game time through `after` and `every`, and every claim about the engine was read, not run: see **Check first**.

**Status:** not built. Nothing below exists yet except where it says so.

## Build order

| Step | What | Needed for |
|---|---|---|
| T1 | Starting a run with the tutorial | Playing it from the lobby, and going on to sector 1 |
| T2 | Holding the crew's draws, and releasing them | Trials 1 to 6 |
| T3 | Coaching on a phone | Every trial |
| T4 | A `trial` objective type | The viewscreen's checklist line |
| T5 | The Training Cannon, and five ship designs | Trials 3, 5, 7 and 8 |
| | **Shakedown Cruise** | |

T2 and T3 are each useful beyond the tutorial: T3 could later explain a card bought at a shop. T1 can be built last, as the dev tools' encounter launcher can start the encounter until then.

## Shared groundwork

### T1. Starting a run with the tutorial

A run always opens with a sector: `enterSector`, then its intro, then the map. With the tutorial, it opens with one encounter first, and then goes straight on to sector 1.

**In the lobby:**

- **A checkbox joins Ship and Difficulty,** in the same row (`choices` in `GameLobbyDisplay`), which goes from two columns to three. It's laid out as they are, with a label above ("Tutorial"), a panel (the checkbox, "Shakedown Cruise", and "6–8 minutes" as its detail), and a hint beneath: "Teaches every role, then goes on to the first sector."
- There's no checkbox in `common-ui` yet, so it gains a `Checkbox` component, on Base UI's, styled like `Select`'s trigger.
- **It's checked by default, and its value is saved** on the viewscreen's computer, as the viewscreen's other settings are: `createStoredToggle('allhands.shakedownCruise', true)`. Only someone clicking it changes it. Playing the tutorial doesn't uncheck it.
- **The room holds the value for the game being set up,** as it does the difficulty, as every crew plays the same encounter: a synced `startsWithTutorial` on `GameState`, set by a `tutorial` room command that's only taken from a viewscreen, and only before the game starts. The checkbox shows the room's value.
- A viewscreen sends its saved value when it opens a lobby, unless another crew is already there, in which case theirs stands. Clicking the checkbox saves the new value and sends it.
- In the room it starts as false, so nothing without a lobby screen has to know about it, such as the engine's tests.

**In the campaign:**

- `GameRoom.populateScenario` tells `Campaign.start` whether to begin with the tutorial. If so, it starts the encounter instead of calling `enterSector(1)`. There's no sector, map or message yet, and `sectorNumber` is 0. The Director's opening lines are the game's introduction to the setting.
- Its node is made as `getDefaultNode` does, but the encounter isn't marked `standalone`, as the run report takes that to mean dev tools, and would leave the whole run out.
- When the encounter completes, Warp Away is offered as after any encounter. Once every ship has left, `leaveIfAllDeparted` calls `enterSector(1)`, as there's no sector yet, where it would now go to an outro. From there it's the usual start: sector 1's intro, the outfitting station, then the map.
- **The crew starts sector 1 as if they'd skipped the tutorial.** Leaving an encounter only stabilises damaged cards, so every player ship is fully repaired as well. It pays no antimatter and gives no salvage, so `Campaign` skips both while there's no sector.
- Losing the ship can't happen (see the trial rules), but if it does, it ends the game as a defeat, as now.

**Elsewhere:**

- **Dev tools skip it.** `startNow`, which only they use, starts the game without it, so `DEV_START` and the encounter picker work as they do now, whatever the checkbox says.
- **The smoke test and the profiler uncheck it,** in `profiling/game.mjs`. Their browser has nothing saved, so it would be checked, and they'd start in the tutorial.
- **The run log** has the tutorial as an encounter in sector 0, before the first `sectorEntered`. `run-report` leaves sector 0 out of its tables, as held draws and kept cards say nothing about balance. `docs/run-logs.md` should say so.

Tests:

- The command is refused from a phone, and once the game has started.
- With the tutorial, the game starts in `shakedownCruise` with no map or message. After a success and Warp Away, it's at sector 1's intro, with the same decks, antimatter and undamaged cards as a game started without it.
- Without it, and when dev tools start the game, it starts as it does now.
- The checkbox is checked the first time, and stays unchecked in the next lobby once it has been unchecked.
- A run that started with the tutorial is counted by `run-report`, but the tutorial isn't in its tables.

### T2. Holding draws

`Campaign.startEncounter` calls `ship.startEncounter()`, which deals every system its opening hand and starts the reactor's draws. The tutorial needs empty hands and no draws until trial 7.

- `EncounterDefinition` gains `holdsCards?: boolean`. When it's set, `Ship.startEncounter()` still resets timers and restores shields, but skips `dealInitialHands()` and leaves card generation off.
- `Ship.releaseCards()` deals the opening hands and starts card generation, as `startEncounter` would have. The encounter calls it at trial 7.
- Kept cards (`keepInHand`) are unaffected: they go straight into the hand.
- The reactor also stops dealing Aux Power while draws are held.

Tests: with `holdsCards`, every crew hand is empty and no system draws for a minute of simulated time. After `releaseCards()`, each system holds its usual opening hand and draws at its usual rate. Without `holdsCards`, nothing changes.

### T3. Coaching on a phone

There's no way to tell one crew member something on their own screen. The viewscreen says what to do and who does it; a phone hint says only how, on the phone of the player whose card is new.

- `CrewSystemState` gains a synced `coaching: CoachingState | null`, with `text` (one short line) and `cardId` (a card in that hand to glow, or null).
- `Encounter` gains `coach(role, text, card?)` and `clearCoaching(role?)`, looping over every player ship like `keepInHand`. Coaching is cleared when the encounter is torn down.
- `player-ui` shows the line in a banner above the hand, and a pulsing outline on the card. A card that's played and comes back (kept cards are primary) keeps its outline while the coaching stands.

The rule for writing a coaching line: a gesture, never a fact another station needs. "Drag Passive Scan onto a buoy", not "the left buoy is live".

Tests: coaching set for one role shows on that system's state and no other; clearing it clears it; teardown clears it.

### T4. The `trial` objective

`{ type: 'trial'; index: number; count: number; text: string }`, shown on the viewscreen as "Trial 3 of 8: Pass between the buoys". The encounter changes it with `setObjective` at each trial. `getObjectiveLabel` in `sectorLabels.ts` gains its case. The node's own objective, from the definition, is the first trial's.

### T5. The Training Cannon, and five designs

**A tactical card, `trainingCannon`**, `enemyOnly`: the Laser Cannon's range (10) and charge (8, 2 per shot: 4 shots), with a wider arc (1, where the Laser Cannon's is 0.6) and 5 damage a shot. Name "Training Cannon", description "Medium range, narrow arc. Low-yield training rounds: 8 charge, 2 per shot: 4 shots of 5."

**Five ship designs**, in the encounter's own `ships/` folder, all `fleeThreshold: 0`:

| Design | What it is | Built as |
|---|---|---|
| `rangeBeacon` | Markers A and B, and the gates | `inertTemplate`, hull 30 bare |
| `laneBuoy` | Trial 3's buoys | Inert officers but tactical. One weapon slot. Armed: a Training Cannon loaded and charged when it's spawned. Dead: the slot empty, no weapon cards |
| `rangeTarget` | Trial 5's target | `inertTemplate`, hull 40 bare, no shields |
| `rangeEmplacement` | Trial 7's guns | Helm, science and engineer priority 0, repairs off. One slot, Training Cannon loaded and charged; tactical deck of two more Training Cannons and two Power Cells; reactor gives tactical 3. Hull 40 bare, no shields |
| `targetDrone` | Trial 8's drones | The `harrier`, with its weapons swapped for one Training Cannon and its reactor as is. Skill 0.5 |

Helm priority 0 is what keeps a buoy or emplacement from turning: it never plays a manoeuvre.

## The encounter

| | |
|---|---|
| **Question** | None. It teaches the parts every question is built from |
| **Class / id** | `ShakedownCruiseEncounter extends Encounter` / `shakedownCruise` |
| **Folder** | `content/tutorial/shakedownCruise/` (a new top-level content folder; `eslint.content.js` and the registration test need telling) |
| **Request** | None: no one asked. The ship's firmware insists |
| **Objective** | `trial`, eight of them, in turn |
| **Target length** | 6 to 8 minutes |
| **Pool** | None. Only the lobby's checkbox starts it (T1), and dev tools |

### The idea

The refit is finished, but the ship's Imperial firmware won't release its systems until it has been certified, and only a proving range can certify it. The nearest range has kept to its schedule for 25 years with no ship to test. Range Control, the sector's former enforcement AI, sets eight trials, with the range's own beacons, buoys, emplacements and drones. Each trial hands the stations that need them one card each, kept in hand so a fumble can be tried again, and every trial needs two stations working together, so the crew learns to talk before it learns the cards. Trial 7 releases full decks, against guns that never move. Trial 8 is the first fight.

Nothing can be failed. Getting something wrong costs a training round, or a retry.

### Factions

```ts
factions = [
    { id: 'range', relations: { [playerFactionId]: RelationshipType.Hostile } },
];
```

The range shoots the crew only because it's been told to; every line says so politely.

### The course

The crew starts at the origin facing along x, as always. Positions are `(x, y)`; y is starboard.

| Thing | Where |
|---|---|
| Marker A | (25, 0) |
| Lane buoys | (45, 10) and (45, −10), each facing across the lane |
| Buoy gate | (45, 0), radius 5 |
| Marker B | (62, 0) |
| Range target | (70, 5) |
| Gauntlet gates 1, 2, 3 | (90, 0), (105, 0), (120, 0), radius 5 each |
| Emplacements | (90, 10), (105, −10), (120, 10), each facing across the lane |
| Drones | spawned 25 units ahead of the crew when trial 8 starts |

Everything up to Marker B is within the crew's 30 units of view from the start or soon after.

### Trials

Each trial's objective line is set at its start. Kept cards are kept with `keepInHand` and stopped with `stopKeeping` when the trial passes, unless a later trial says otherwise. Coaching is set at the trial's start and cleared when it passes.

| # | Objective line | Who | Kept cards | Passes when |
|---|---|---|---|---|
| 1 | Fly to Marker A | Helm, engineer | Helm: Slow & Steady. Engineer: Aux Power | A player ship is within 3 of Marker A, and helm's power has been above 3 at some point in the trial |
| 2 | Calibrate sensors: scan Marker A | Science | Science: Passive Scan | Science has identified any system of Marker A. Starts 8 seconds after trial 1, while helm is flying, and runs alongside it |
| 3 | Pass between the buoys to Marker B | Science, helm | Helm and science keep theirs | The ship has been within the buoy gate, then within 3 of Marker B |
| 4 | Confirm weapons trials | Tactical | none | Tactical answers the question |
| 5 | Strike the target's helm | Science, tactical, helm | Tactical: Laser Array, Power Cell | The range target's helm system has taken damage |
| 6 | Damage control drill | Engineer, and whoever was hit | Engineer: Priority Feed | Every card the drill damaged has been repaired |
| 7 | Run the gauntlet | Everyone | none: draws released | The ship has passed within all three gates, in order |
| 8 | Live-fire certification | Everyone | none | All three drones are destroyed or out of the fight |

Trials 1 and 2 overlap; the rest follow one another, with `trialGapMs` (3 seconds) between, for the line that announces the next. Trial 1 starts once the opening lines have been said. After trial 8, Warp Away is the last thing anyone does.

### Rules

1. **Trial 1.** Helm flies to Marker A. The engineer plays Aux Power on helm, which flies faster on 4 power. If the ship reaches A without the engineer having boosted helm, the trial waits there, and Range Control repeats the engineer's half once (rule 13).
2. **Trial 2.** Science scans Marker A. Identifying a system is the pass; nothing else is asked.
3. **Trial 3, the buoys.** One buoy is armed, picked at random; the other has an empty slot. Both look the same. Scanning a buoy's tactical system shows its weapon slots to science, and the viewscreen draws the armed one's arc (`drawWeaponArcs`, already built); scanning the dead one shows an empty slot and draws nothing, which says the other is live. The armed buoy's cannon reaches the gate's middle and the near half of it, so a ship passing through the gate on the dead buoy's side, 1 to 5 units off its middle, is never in its arc. A ship that strays into the arc takes a volley of training rounds.
4. **The gate counts once.** Passing within the gate's radius at any time before reaching Marker B is enough. Flying round the buoys to B doesn't pass the trial: Range Control asks for the gate again (rule 13).
5. **Trial 4.** `ask('Range Control', 'Weapons next. Confirm?', [Confirm, Not yet])`. Not yet asks again after 10 seconds. The default answer after the time limit is Confirm.
6. **Trial 5.** Tactical loads the Laser Array, drops Power Cell on it until it's full, and fires at the target's helm. That takes two drops for its 4 charge: the first, on the weapon's card, gives 3, and the second can only go on its meter, where it's worth its cost, 1. If the first goes on the meter too, it takes four. Tactical can only aim at the helm once science has identified it, and science has to find which of the target's four scan slots it is. The array's range is 6, so helm has to close from Marker B (9.4 away). An unaimed hit doesn't pass the trial; Range Control says so (rule 13).
7. **Trial 6, the drill.** The range picks helm, science or tactical at random, damages `drillDamage` (3) of its cards, and empties the engineer's repair capacity. The engineer drops Priority Feed on Repair three times (+1 capacity each, and it comes back every time), and repairs that system. The station that was hit sees its damaged cards, and the engineer sees which system lost health, so either can say it first.
8. **Before trial 7**, the range repairs the ship fully and restores its shields ("Range maintenance has attended to your hull"). The same happens before trial 8.
9. **Trial 7, the gauntlet.** `releaseCards()`: every station gets its opening hand and starts drawing. Each gate is covered on its emplacement's side by that emplacement's arc, as the buoy gate was. The crew can slip each gate on the far side, which means weaving, or knock an emplacement out (40 hull cards, no shields: one Laser Cannon load, or two Laser Array loads). An emplacement knocked out stays out.
10. **Too many hits in the gauntlet.** After `gauntletHitLimit` (8) training hits in one attempt, the emplacements stand down, the range repairs the ship, and Range Control asks for the gauntlet again from the start: gates passed so far no longer count, and the ship has to pass gate 1 again. Emplacements already knocked out stay out, so a crew that's struggling can shoot its way through.
11. **Trial 8, the drones.** Three `targetDrone`s spawn with `search-and-destroy`. The trial passes when none is left fighting (destroyed, or `isWithdrawing`, though with `fleeThreshold` 0 they won't).
12. **No losing.** If any of the crew's systems falls below half its health, or the hull below half, during trials 7 or 8: every range ship stands down, the range repairs the ship, Range Control says "Trial suspended for crew safety. Resuming", and after 5 seconds the range ships rally. This takes precedence over rule 10, and doesn't reset the gauntlet.
13. **Nudges.** Each trial has one reminder line, said once, `nudgeMs` (20 seconds) into the trial if it hasn't passed, or straight away for the wrong-way cases in rules 1, 4 and 6. The reminder repeats the coaching line in Range Control's words.
14. **The end.** When trial 8 passes, `complete('success')`, then the certification lines (Hails). Helm's Warp Away leads straight into sector 1 (T1).

### What each station has

| Station | Sees | Does |
|---|---|---|
| Helm | The flight picture: markers, buoys, gates, emplacements. **Not arcs**: those are only on the viewscreen | Flies every trial. Has to look up at the viewscreen, or be told, to know where an arc is |
| Science | One system of one object at a time, after finding which of four scan slots it is | Scans the beacon, the buoys, the target's helm, and in trial 7, whichever emplacement matters next |
| Tactical | Its slots, and the target's identified systems as sub-targets | Loads, charges and fires. Answers Range Control's question |
| Engineer | Every system's power and health | Powers helm in trial 1, repairs in trial 6, and from trial 7, decides who has power: helm for weaving, tactical for knocking guns out, the hull for shields |
| Viewscreen | The objective line, hails, the question, and the arcs of whatever science scanned last | |

Channels: arcs travel by `scienceState.scannedTactical`, drawn by `ViewscreenDisplay`. Sub-targets by `TacticalState.subTargetsByTarget`. Coaching by T3's `CrewSystemState.coaching`.

**Captain's call** (trial 7): weave through every gate, or have tactical knock an emplacement out and fly straight. With a captain, it's theirs; without, whoever speaks first.

### Coaching

| Trial | Station | Line | Card |
|---|---|---|---|
| 1 | Helm | Drag Slow & Steady onto Marker A | Slow & Steady |
| 1 | Engineer | Drag Aux Power onto Helm: more power, faster flying | Aux Power |
| 2 | Science | Drag Passive Scan onto Marker A, then find a system | Passive Scan |
| 3 | Science | Scan each buoy's weapons. The viewscreen shows what they cover | Passive Scan |
| 3 | Helm | Weapon arcs only show on the viewscreen | none |
| 4 | Tactical | Range Control is asking you. Answer on your screen | none |
| 5 | Tactical | Load the array into a slot, then drop Power Cell on it until it's full. Fire at the target's helm once science has found it | Laser Array |
| 5 | Science | Find the target's helm | Passive Scan |
| 6 | Engineer | Drop Priority Feed on Repair three times, then tap the damaged system | Priority Feed |
| 7 | Everyone | Your full deck is unlocked. New cards arrive over time | none |
| After 8 | Helm | Play Warp Away to set off | Warp Away |

Trial 3's science line tells science where to look. It doesn't tell science to tell helm, and nothing else in the game will either: if the crew doesn't talk in trial 3, the armed buoy's volley is the lesson.

### Hails

The story lines are the setting bible's script ("The shakedown tutorial", Script), word for word: an opening, then one beat per trial, then the certification. The one change is trial 5's release notice, which still has the card's old name: "PHASER STRIP RELEASED" is now "LASER ARRAY RELEASED". The speaker is "Range Control" for the Director, and "Ship" for the firmware's notices, which are in capitals and square brackets. Each beat's instruction comes first and its lore after, so the lore is read while the crew is busy, and no lore line is needed to pass a trial.

When each beat is said:

| Beat | Said when | Notes |
|---|---|---|
| Opening | The encounter starts | Queued in full before trial 1 starts. About 55 seconds of reading, see Check first |
| Trial 1 | Trial 1 starts | The release notice is said as the kept cards arrive |
| Trial 2 | Trial 2 starts, 8 seconds into trial 1 | Its instruction is queued ahead of trial 1's Recall line if that hasn't been said yet |
| Trial 3 | Trial 3 starts | |
| Trials 4 and 5 | Trial 4's question is "Weapons next. Confirm?"; the rest when it's answered | The release notice as tactical's cards arrive |
| Trial 6 | Trial 6 starts | The firmware's damage notice as the drill damages the system |
| Trial 7 | Trial 7 starts | The release notice with `releaseCards()` |
| Trial 8 | Trial 8 starts | |
| Certified | Trial 8 passes | The release notice as Warp Away is offered |

The lines the script leaves out, for things that happen during a trial:

| When | Speaker | Line |
|---|---|---|
| Armed buoy fires | Ship, then Range Control | "[HULL CONTACT. FORM H-12 FILED.]" / "That's the armed one, then." |
| Unaimed hit on the target | Range Control | "Lovely shot. Not its helm." |
| Emplacement knocked out | Range Control | "One retired. That counts." |
| Gauntlet reset | Range Control | "Too many hits. I'm standing them down. Back to the first gate, and try that again." |
| Safety stop | Range Control | "Pausing for crew safety. Again in five." |
| A drone destroyed | Ship | "[TARGET DRONE DESTROYED. REMAINING INVENTORY: 2.]" (then 1, then 0) |
| Nudge (rule 13) | Range Control | The trial's instruction again, shortened: "Helm, Marker A." / "Engineer, power to helm." / "Through the gate, please, not round it." and so on |

Instructions queue. The buoy's contact lines, the reset and the safety stop are urgent. Drone counts queue, as they're the crew's only count. Lore lines are chatter: if a trial passes before its lore line is said, it's dropped rather than said over the next trial's instruction.

### Expected talk

> **Science:** "Left buoy's got nothing. It's the right one."
> **Helm:** "I can't see any arc."
> **Science:** "Look at the big screen. Stay left, close to the empty one."
>
> **Tactical:** "Science, I need their helm."
> **Science:** "Second slot. Got it."
> **Tactical:** "Out of range. Helm, closer."
>
> **Engineer:** "Gun one only covers the top of the gate. Helm wants power or tactical does?"
> **Captain:** "Tactical. Knock the middle one out and we fly straight."

### Elite form

None. `hasEliteForm` says that every fight has one, so it needs telling. **Legacy:** none.

### Tuning

| Constant | Value |
|---|---|
| Marker A / buoy gate / Marker B / target | (25, 0) / (45, 0) r 5 / (62, 0) / (70, 5) |
| Buoy and emplacement offset from gate middle | 10 |
| Gauntlet gates | (90, 0), (105, 0), (120, 0), r 5 |
| `arrivalRadius` | 3 |
| Training Cannon | range 10, arc 1, 8 charge, 2 per shot, 5 damage |
| `drillDamage` | 3 cards |
| `gauntletHitLimit` | 8 |
| Safety stop | any system or the hull below half |
| `trialGapMs` / `nudgeMs` / trial 2 delay | 3 000 / 20 000 / 8 000 |
| Range emplacement / target hull | 40 bare, no shields |
| Drones | 3 `targetDrone`, skill 0.5 |

### Tests

- With `holdsCards`, hands start empty and stay so through trials 1 to 6, apart from kept cards; trial 7 deals full hands and starts draws.
- Each trial's kept cards are in the right hands at its start and gone when it passes.
- Trial 1 doesn't pass at Marker A until helm's power has been above 3.
- Trial 2 starts 8 seconds into trial 1 and can pass before it.
- One buoy is armed, at random; scanning it gives a `scannedTactical` with its weapon, and scanning the other gives empty slots.
- A ship passing the buoy gate on the dead side, 3 units off its middle, is never fired on (watch the AI, five seeds); one on the armed side is.
- Reaching Marker B without passing the gate doesn't pass trial 3.
- Trial 5 passes on damage to the target's helm, and not on an unaimed hit.
- The drill damages three cards of one of helm, science and tactical, and empties repair capacity; repairing them passes it.
- Emplacements never turn, and fire only when the crew is in their arc and range (watch it).
- Eight hits in the gauntlet stand the emplacements down, repair the ship, and reset the gates passed; a knocked-out emplacement stays out.
- The safety stop stands everything down, repairs, and resumes after 5 seconds; the ship is never destroyed by a crew that does nothing in trials 7 and 8 (five seeds).
- Trial 8 passes when the drones are gone; the encounter completes as a success, the certification beat is said, Warp Away is offered, and playing it leads to sector 1's intro.
- Every coaching line shows on its own station only, and is cleared when its trial passes.
- Balance: a crew that plays each trial's intended answer finishes in under 8 minutes; one that tanks the gauntlet gets reset and finishes by knocking out emplacements.

### Check first

Read in the code, not run:

- **That an AI ship with helm priority 0 never turns**, and that its tactical officer fires when the crew enters its arc and holds when it leaves. This decides whether the buoys and emplacements work at all.
- **That a weapon can be put in a slot loaded and charged when a ship is built**, as Standing Orders builds its platform by hand.
- **That the arcs drawn for `scannedTactical` come from the scanned ship's slots and facing**, and that an empty slot draws nothing.
- **How the training rounds land.** At hull power 3 the shields absorb 80% of 5, which leaves 1 card through a hit: check the rounding, and what four of those a volley do to an 8-card station. The safety stop exists for this, but it shouldn't fire in a crew's first gauntlet attempt.
- **The buoy gate's geometry.** A cannon's half-arc of 1 radian and range of 10, from 10 off the gate's middle, should leave a band 1 to 5 units wide on the far side. Check the band is wide enough for helm with one manoeuvre card.
- **That kept Power Cell comes back after each use**, both as a modifier and spent as charge, so two drops fill an array.
- **That kept Priority Feed comes back after being spent on repairs**, which the drill needs three times.
- **That the player's repair works by dropping cards on Repair and then picking a system**, and that emptying `repairCapacity` mid-encounter shows on the engineer's meter.
- **That an encounter can start as the game does.** `populateScenario` runs the campaign before `startOrResume` makes the game active and gives each phone its ship. Until now, the first thing it started was always the sector's intro.
- **That the game UI copes with no sector and no map**, from the lobby fading out until sector 1's intro, or a defeat.
- **That three choices fit across the lobby**, at 1280 × 720 and on a TV, with the longest ship summary and with the countdown showing.
- **That `harrier` swapped to one Training Cannon still closes and fires** with its reactor as it is.
- **Whether 6 to 8 minutes is too long** for a tutorial, now that a whole sector follows it. Trial 2 could fold into trial 3, and trial 4 into trial 5, if it is.
- **The opening is about 55 seconds of reading** (six lines, 728 characters) before anyone has a card. It sets up the whole setting, so it may be worth it, but if crews fidget, trial 1 could start after its fourth line, with the last two said while helm flies.
