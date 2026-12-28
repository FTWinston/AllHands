# Encounter spec: Shakedown Cruise

The tutorial: a spec in the shape of those in [encounter-specs-2.md](encounter-specs-2.md), with the engine pieces it needs first. The fiction is the setting bible's "Before the first run: the shakedown" ([setting bible](https://claude.ai/artifact/CFjxCm7JNV75RjEorUyL15)).

Every number is a starting value, and every duration is game time through `after` and `every`. Claims about the engine were read rather than run, apart from those under **Checked**: see **Check first**.

**Status:** the lobby's checkbox and most of the groundwork are built, but not the encounter, so nothing uses the groundwork and the checkbox doesn't do anything yet. **A build with the checkbox shouldn't go to players until it does.** Each part below says whether it's built.

| | Parts |
|---|---|
| Built | T1 but for the lobby starting it, T2, T3, T4, kept cards that can be spent, arming a ship with a loaded weapon |
| Waiting on wording or drawings | The Training Cannon's description, the five designs' names and drawings (each design needs its own), the objective and coaching lines, trial 4's question and answers, and the hails that the script leaves out |
| Waiting on something else first | The encounter, which needs those. Then the rest of T1, the elite form exception, the `content/tutorial/` folder and its registration |

## Build order

| Step | What | Needed for |
|---|---|---|
| T1 | Starting a run with the tutorial (built, but for the lobby starting it) | Playing it from the lobby, and going on to sector 1 |
| T2 | Holding the crew's draws, and releasing them (built) | Trials 1 to 6 |
| T3 | Coaching on a phone (built) | Every trial |
| T4 | A `trial` objective type (built) | The viewscreen's checklist line |
| T5 | The Training Cannon, and five ship designs (only how they're armed is built) | Trials 3, 5, 7 and 8 |
| T6 | Kept cards that can be spent (built) | Trials 5 and 6 |
| | **Shakedown Cruise** | |

T2 and T3 are each useful beyond the tutorial: T3 could later explain a card bought at a shop. The lobby can start it last, as the dev tools' encounter launcher can start the encounter until then.

## Shared groundwork

### T1. Starting a run with the tutorial

A run always opens with a sector: `enterSector`, then its intro, then the map. With the tutorial, it opens with one encounter first, and then goes straight on to sector 1.

**In the lobby (built):**

- **A checkbox joins Ship and Difficulty,** in the same row (`choices` in `GameLobbyDisplay`). It's `common-ui`'s `Checkbox`, which looks like `Select`. In three columns, a hint has room for two lines before the row pushes the status panel down, so theirs were shortened to match.
- **It's checked by default, and its value is saved** on the viewscreen's computer, as the viewscreen's other settings are (`tutorialSetting.ts`). Only someone clicking it changes it. Playing the tutorial doesn't uncheck it, as people might play again in other roles, and it's more predictable.
- **The room holds the value for the game being set up,** as it does the difficulty, as every crew plays the same encounter: `startsWithTutorial` on `GameState`, set by the `tutorial` room command, which is only taken from a viewscreen, and only before the game starts. The checkbox shows the room's value.
- A viewscreen sends its saved value as it joins, which counts if it's the only crew there. One that joins another crew's lobby gets theirs. Clicking the checkbox saves the new value and sends it.
- In the room it starts as false, so nothing without a lobby screen has to know about it, such as the engine's tests.
- **A saved game that's being continued never has it.** "Continuing saved game" is shown in the checkbox's place, the room refuses to set it, and the value saved on the viewscreen's computer is left as it was.

**In the campaign (built):**

- `Campaign.start` can be given an encounter to open with. It then starts that instead of calling `enterSector(1)`. There's no sector, map or message yet, and `sectorNumber` is 0. The Director's opening lines are the game's introduction to the setting.
- Its node is made by `getDefaultNode`, but the encounter isn't marked `standalone`, as the run report takes that to mean dev tools, and would leave the whole run out.
- When the encounter completes, Warp Away is offered as after any encounter. Once every ship has left, the first sector begins as usual: its intro, the outfitting station, then the map.
- **The crew starts sector 1 as if they'd skipped the tutorial.** Leaving an encounter only stabilises damaged cards, so every player ship is fully repaired as well. It pays no antimatter and gives no salvage.
- Losing the ship can't happen (see the trial rules), but if it does, it ends the game as a defeat, with no sector's defeat message to show.
- **Nothing is saved until sector 1,** as a saved run needs a map. An older saved run is left alone until then, even if the ship is lost in the tutorial. So quitting partway through the tutorial leaves nothing to continue from.

**In the room (not built):** `GameRoom` starts the campaign from `startsWithTutorial`. It should do so after `startOrResume`, as it does to continue a saved run: that can also put a crew straight into an encounter, so they have to be aboard first.

**Elsewhere:**

- **Dev tools skip it (not built).** `startNow`, which only they use, starts the game without it, so `DEV_START` and the encounter picker work as they do now, whatever the checkbox says.
- **The smoke test and the profiler uncheck it (not built),** in `profiling/game.mjs`. Their browser has nothing saved, so it would be checked, and they'd start in the tutorial.
- **The run log (built)** has the tutorial as an encounter in sector 0, before the first `sectorEntered`. `run-report` leaves sector 0 out of its tables, as held draws and kept cards say nothing about balance.
- **The demo has it too.** The demo is there to be played by people who've never seen the game, so the tutorial goes in the `demo.*.ts` manifests, which the full game's take in.

Tests still to write, as `Campaign.opening.test.ts` has the rest with another encounter:

- With the checkbox checked, the game starts in `shakedownCruise`. Without it, and when dev tools start the game, it starts as it does now.

### T2. Holding draws (built)

Starting an encounter deals every system its opening hand and starts the reactor's draws. The tutorial needs empty hands and no draws until trial 7.

- An `EncounterDefinition` with `holdsCards` starts the crew with empty hands, and nothing aboard draws: not the reactor, nor its Aux Power, nor a card that has a system draw, such as the kept Priority Feed played on one.
- `Encounter.releaseCards()` deals the opening hands and starts the draws, at trial 7.
- Kept cards (`keepInHand`) are unaffected: they go straight into the hand. Any still there count towards the opening hand, so stop keeping them first.

### T3. Coaching on a phone (built)

There's no way to tell one crew member something on their own screen. The viewscreen says what to do and who does it; a phone hint says only how, on the phone of the player whose card is new.

- `CrewSystemState` has a synced `coaching`, with `text` (one short line) and `cardType` (which cards in that hand stand out, or null). It's a type rather than one card, so that nothing has to look the card up, and it still works once a card has been played and drawn again.
- `Encounter.coach(role, text, cardType?)` and `clearCoaching(role?)` do so for every player ship, like `keepInHand`. Coaching is cleared when the crew leaves.
- `player-ui` shows the line in a banner above the hand, which a screen reader says as it changes, and an outline on the card, which pulses unless the phone asks for less motion. On helm the banner goes over the map, which carries on behind the hand. Elsewhere it makes room for itself.
- **Keep lines to about 80 characters.** Tactical's in trial 5 is 121, so takes four lines on the smallest phones, which squashes its targets. The Coaching stories show each station's.

The rule for writing a coaching line: a gesture, never a fact another station needs. "Drag Passive Scan onto a buoy", not "the left buoy is live".

### T4. The `trial` objective (built)

`{ type: 'trial'; index: number; count: number; text: string }`, shown on the viewscreen as "Trial 3 of 8: Pass between the buoys". The encounter changes it with `setObjective` at each trial. The node's own objective, from the definition, is the first trial's. The music goes by how many trials have passed.

### T5. The Training Cannon, and five designs

**Arming a ship (built).** `TacticalState.armSlot(cardType, slotId?)` puts a weapon in a slot, loaded and fully charged, without adding it to the deck. **It has to be done as its trial starts, not when the ship is spawned:** a charged weapon loses a point every 30 seconds, so one that's never fired is gone from its slot after three and a half minutes. The ship also needs a working tactical card in its deck, as one with none can't fire.

**A tactical card, `trainingCannon`**, `enemyOnly`: the Laser Cannon's range (10) and charge (8, 2 per shot: 4 shots), with a wider arc (1, where the Laser Cannon's is 0.6) and 5 damage a shot. Name "Training Cannon". Its description needs settling: "Medium range, narrow arc. Low-yield training rounds: 8 charge, 2 per shot: 4 shots of 5." was wrong about the arc.

**Five ship designs**, in the encounter's own `ships/` folder, all `fleeThreshold: 0`:

| Design | What it is | Built as |
|---|---|---|
| `rangeBeacon` | Markers A and B, and the gates | `inertTemplate`, hull 30 bare |
| `laneBuoy` | Trial 3's buoys | Inert officers but tactical. One weapon slot. Armed: a Training Cannon, loaded and charged as trial 3 starts. Dead: the slot empty, no weapon cards |
| `rangeTarget` | Trial 5's target | `inertTemplate`, hull 40 bare, no shields |
| `rangeEmplacement` | Trial 7's guns | Helm, science and engineer priority 0, repairs off. One slot, Training Cannon loaded and charged as trial 7 starts; tactical deck of two more Training Cannons and two Power Cells; reactor gives tactical 3. Hull 40 bare, no shields |
| `targetDrone` | Trial 8's drones | The `harrier`, with its weapons swapped for one Training Cannon and its reactor as is. Skill 0.5 |

Helm priority 0 is what keeps a buoy or emplacement from turning: it never plays a manoeuvre.

### T6. Kept cards that can be spent (built)

`keepInHand` makes a card priority, and priority cards can only be played, not spent on charging weapons or on repairs. So trial 5's Power Cell and trial 6's Priority Feed couldn't have done what they're there to teach. `keepInHand(role, cardType, { isSpendable: true })` leaves that out, and the card comes back each time it's spent. No kept card can be discarded, on the phone or the server.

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

Each trial's objective line is set at its start. Kept cards are kept with `keepInHand`, trial 5's Power Cell and trial 6's Priority Feed as spendable (T6), and stopped with `stopKeeping` when the trial passes, unless a later trial says otherwise. Coaching is set at the trial's start and cleared when it passes.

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
3. **Trial 3, the buoys.** One buoy is armed, picked at random; the other has an empty slot. Both look the same. Scanning a buoy's tactical system shows its weapon slots to science, and the viewscreen draws the armed one's arc (`drawWeaponArcs`, already built); scanning the dead one shows an empty slot and draws nothing, which says the other is live. The armed buoy's cannon reaches the gate's middle and the near half of it, so a ship passing through the gate on the dead buoy's side, up to 5 units off its middle, is never in its arc, and nor is one that goes through the exact middle. A ship that strays into the arc takes a volley of training rounds.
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

### Checked

Run in the engine on 2026-12-28, with a Laser Cannon given the Training Cannon's arc and damage:

- **An AI ship with helm priority 0 never turns.** It fires once the crew is in its arc and range, and holds otherwise.
- **The buoy gate works.** Flying straight through at 1 unit a second, 1, 3 and 5 units off the middle on the dead side took no hits, and nor did the exact middle. 4 units off on the armed side took all four rounds. Not checked: whether helm can keep to that side with one manoeuvre card.
- **A volley of four training rounds** took the shields from 120 to 101, and damaged 4 cards.
- **An emplacement firing on a ship that does nothing** hit it 12 times in two minutes, in volleys of four at 0, 41 and 81 seconds. That destroyed the hull in one run of five, so the safety stop (rule 12) is needed, and a crew that sits in an arc will reach `gauntletHitLimit` with the second volley.
- **A weapon can be armed by hand**, and a scan of the ship shows it, but it loses its charge (T5).
- **A kept Power Cell fills a Laser Array in two uses**, played on it and then spent on its charge, and **a kept Priority Feed adds to repairs each time**, now that they can be spent (T6).

### Check first

Read in the code, not run:

- **That the arcs drawn for `scannedTactical` come from the scanned ship's slots and facing.** An empty slot draws nothing.
- **That the player's repair works by dropping cards on Repair and then picking a system**, and that emptying `repairCapacity` mid-encounter shows on the engineer's meter.
- **That the game UI copes with no sector and no map**, from the lobby fading out until sector 1's intro, or a defeat.
- **That `harrier` swapped to one Training Cannon still closes and fires** with its reactor as it is.
- **Whether 6 to 8 minutes is too long** for a tutorial, now that a whole sector follows it. Trial 2 could fold into trial 3, and trial 4 into trial 5, if it is.
- **The opening is about 55 seconds of reading** (six lines, 728 characters) before anyone has a card. It sets up the whole setting, so it may be worth it, but if crews fidget, trial 1 could start after its fourth line, with the last two said while helm flies.
