# Encounter specs: the rest of Sector 1

Build-ready specs for the worked examples in [encounter-design.md](encounter-design.md) that aren't built yet: Fever Ship, Dead Weight, Last Shuttle Out, Quiet Running, and the Sector 1 boss, The Gate That Never Closed. The first three encounters, and the toolkit they left behind, are in [encounter-specs.md](encounter-specs.md). Read its section G first: everything here is written against that base class.

The same rules hold. Every number is a starting value to tune in playtests. Every duration is in game time, scheduled with the encounter's own `after` and `every`. Reading time is the base class's business.

These were written with the first three built, so the numbers are already in the engine's terms: hits are counted in cards, shields by hull power, clues by the field that carries them. Where a design in the plan depended on something the engine doesn't do, the spec says what it does instead, under **Changed from the plan**. Each spec still ends with **Check first**: what I read in the code and didn't run.

**Status:** groundwork H is built, on `aimed-shots`, and so is reading a hand (M below), on `scan-hands`, stacked on it. Fever Ship is built, both forms, on `fever-ship`: see its "As built". It needed one shared fix, to the AI's scan evaluator, and nothing else shared. Groundwork I, K and the `recover` objective from L are built, on `dead-weight`, and so is Dead Weight, both forms, with a new card, Transfer Power: see each one's "As built". Last Shuttle Out is built, both forms, on `last-shuttle-out`, with three new ship designs and nothing shared: see its "As built". Its grid never fires on the crew, which is the largest change from its spec. Groundwork J and the `reach` objective are built, on `quiet-running`, and so is Quiet Running, both forms, with a new card, Run Quiet, and the flare made real: see each one's "As built". It needed one shared fix, to power left behind by effects when an encounter ends. Its captain's call didn't hold as first specified, so it has been redesigned, on `quiet-running-redesign`: see its "Redesigned". The call now holds in shape, **but the flare tactical is given opens any gap in front of the crew**: see its "Measured". `setObjective` from L is built, on `quarantine-gate`, and so is the boss, The Gate That Never Closed, with two ship designs, a Gate Pulse effect, four Shutdown Keys, and a fifth card the spec didn't have, Key Power, as Aux Power can only ever be on one system: see its "As built". **A careful crew survives it, but it kills any crew that guesses which pylon is the master, and its last captain's call doesn't hold**: see its "Measured". Since the review changes, a crew that guesses survives on two seeds of five.

## Build order

| Step | What | Unlocks |
|---|---|---|
| H | Aimed shots land on the system aimed at | Fever Ship, Dead Weight |
| | **Fever Ship** (plus one ship design) | |
| I | Hits can be heard | Dead Weight, Quiet Running |
| K | Ships that do nothing | Dead Weight, and everything after |
| L | Two objective types | Dead Weight, Quiet Running |
| | **Dead Weight** (plus a tow line) | |
| | **Last Shuttle Out** (nothing shared that's new) | |
| J | New orders for a ship | Quiet Running, the boss |
| | **Quiet Running** (plus two cards) | |
| L | An objective that changes | The boss |
| | **The Gate That Never Closed** (plus four key cards) | |

Fever Ship is first because it needs the least: one shared change and one design. Stop and playtest after each.

## Shared groundwork

### H. Aimed shots

Tactical can aim at a system once science has identified it, and the aim does nothing: `TacticalState.playWeapon` resolves the sub-target, uses it to check the angle, and drops it. `fireShot` then calls `target.damage` with no system, so `Ship.damage` picks one at random.

- `WeaponSlotTargetCardFunctionality.fire` gains a last parameter, `targetSystem: ShipSystem | null`. `playWeapon` passes `subTarget?.system ?? null`, for the first shot and each extra one.
- `fireShot` passes it on as `Damage.targetSystem`, which `Ship.damage` already honours: 60% of what gets through (rounded up) to that system, the rest to the hull.
- `Damage` gains `sourceId?: string`, the firing ship's id, set by `fireShot`. Groundwork I needs it.

This changes every fight. AI tactical officers already aim at their commander's focus system, tactical first and then helm, whenever their science has found it, so the crew will lose weapons and maneuvers faster than now. It also makes Focus Shields mean something, as `HullState.damageShields` already scales what gets through by the aimed system's pass-through. Run Slow Boat's balance tests before and after, and note the difference.

Tests: an aimed shot damages the system aimed at and the hull in a 60 to 40 split. An unaimed one still picks at random. Each shot of a spread carries the aim.

**As built:**

- As specified. All five weapons pass the aim on, and a hit says who fired it.
- **Slow Boat got harder.** A crew that does nothing loses *Marrow* at 77 and 104 seconds, where it was 87 and 120, because the harriers aim at its tactical system and then its helm. A crew that only extends its shields still gets it there on both seeds.
- ***Marrow*'s shields can go from a third to nothing in one hit**, and the ship is lost before its last warning is said. The simulation that expected that line now expects any shield warning.
- **Seeded runs drift wherever anything aims.** An unaimed shot uses a random number to pick its system and an aimed one doesn't, so everything random after it goes differently. (No longer: since the review, an aimed hit makes the same pick and doesn't use it.)
- **Extended shields use the extender's own system.** A hit aimed at a covered ship's helm is scaled by the pass-through of the covering ship's helm. So the crew's Focus Shields changes what gets through to a ship it's covering.

### I. Hits can be heard

`Ship` gains `readonly hitReceived = new ListenableEvent<{ damage: Damage; passedThrough: number }>()`, fired from `Ship.damage` where `wasHit` is called now: after the shields have taken their share, before the damage is applied. Like `deflectorReceived`, it's for encounters. Dead Weight uses it to make torpedoes spill, and Quiet Running to notice that the crew has opened fire.

**As built:** as specified. It fires once per hit, including a hit the shields take all of (`passedThrough` 0) and one that destroys the ship. By then an unaimed hit has had its system picked, so `damage.targetSystem` always says where it landed. A miss never reaches `Ship.damage`, so it isn't heard.

### J. New orders

An AI ship's goal is fixed when it spawns. Two additions to `Commander`:

- `setGoal(goal: AiGoalInfo)`: replaces the goal, starts any route from its first waypoint, forgets the wander point, and resolves scenario ids as at spawn. A ship that's withdrawing keeps withdrawing.
- `standDown()`: from its next update the ship has no target and holds where it is, so it neither shoots nor maneuvers. `rally()` undoes it, as it does a withdrawal. This is for one ship of a faction going quiet while the rest fight on. Where a whole faction stops, change the relationship, as Standing Orders does.

Tests: a guard given `search-and-destroy` hunts. A ship told to stand down doesn't fire at a hostile in its arc, and does again after `rally()`.

**As built:**

- As specified, with `Commander.goal` to read the goal a ship has now, and `isStandingDown`.
- **A ship that stands down calls off any maneuver under way**, so it stops within a second rather than flying on to wherever it was going. Its officers still play cards on their own systems: tactical still loads and charges, with nothing to fire at.
- **Fleeing wins over standing down.** A ship that's withdrawing, or fleeing from damage, goes on fleeing, and stands down if it comes back.
- **A new goal takes effect on the ship's next update** (every half second, or longer at low skill), as the blackboard is the commander's to write. A target outside the new goal's scope is dropped then.

### K. Ships that do nothing

Objectives need objects: a module, a station, a relay. The engine's only objects are ships, and a ship gives an object everything it needs for free: a hull to scan and shoot, a name, a faction, a shape. So an object is a ship whose officers are all switched off.

- `DesignTemplate` already allows `priorities` (it's on `AiShipSetupInfo`). A design with all four at 0 is **inert**: nothing aboard plays a card.
- `ShipSpawn` and `ShipSetupOptions` gain `priorities?: AiPriorities`, overriding the design's, for encounters that switch off one officer on one ship.
- An inert ship never moves by itself. An encounter that wants it moved sets its motion.
- An inert design's decks are one card per crew system, so each has a health of 1, and its hull is what matters.

`shipDesigns.test.ts` gains a case: an inert ship, ticked for a minute beside a hostile, plays nothing and stays put.

**As built:**

- **Officers switched off aren't enough.** A ship's reactor and hull play their own cards without any officer, so an inert ship with a working reactor still draws, tunes its shields and gets Aux Power. `inertTemplate(appearance, hullCards)` in `shipDesigns.ts` makes the whole design: `inertPriorities` (all four at 0), an empty reactor deck, so every system's power is 0 and nothing is ever drawn, and `fleeThreshold` 0.
- **Its one card per crew system starts in the deck, not the hand** (initial hand size 0), so a hand read from it is empty. The cards are Slow and Steady, Passive Scan, Laser Array and Distribute Power. Not Aux Power: an expendable card isn't in a system's card pool, so it doesn't count towards health, and an engineer system holding only that has a health of 0.
- `priorities` on `ShipSpawn` and `ShipSetupOptions` is merged over the design's, so switching one officer off leaves the others as the design had them.

### L. Objectives

`ObjectiveInfo` gains:

| Type | Label | Complete when |
|---|---|---|
| `{ type: 'reach'; subject: string }` | "Reach *subject*" | Decided by the encounter |
| `{ type: 'recover'; subject: string }` | "Recover *subject*" | Decided by the encounter |

`Encounter` gains `protected setObjective(objective: ObjectiveInfo)`, which replaces `state.objective` and the summary's. Only the boss uses it, once. The node keeps the objective it was made with.

**As built:** `recover`, for Dead Weight, and `reach`, for Quiet Running, each shown as its label and subject ("Reach Ketch Relay"). `ObjectiveState` needed nothing, as it already carries any objective's `subject`. `setObjective` is built, on `quarantine-gate`, as specified: it replaces `state.objective` with a new `ObjectiveState` and the summary's objective, and the node keeps its own. An outcome is then shown against the new objective. The next encounter starts with its own. The viewscreen's objective box just shows the new label, with no sound or flash of its own: the boss says it in a line.

### M. Reading a hand, as built

Not something these specs asked for: it came out of writing them. The design plan's tells all assume a scan shows what a ship is holding, and no scan did.

A scan card played on a system that's already revealed now does one of two things, chosen by where science drops it:

- **Find a vulnerability**, as before.
- **Read the hand:** science sees the cards that system is holding, kept up to date as it draws and plays, until they scan something else. Then it has to be paid for again. No scan card has a side effect when it reads.

So a system gives up three things, at two prices. Its power, what it's doing now and the status effects on it come with the first card. What it's about to do, or how to hurt it, each cost a second.

For encounters:

- What science sees is `scienceState.scannedHelm` (or `scannedTactical`, `scannedScience`, `scannedEngineer`), and its `hand`: null until read, then copies of the cards.
- Each also has the system's `effects`. Scanning the engineer shows those on all six systems (`engineerTiles`), which is the only way to see the hull's and reactor's, as neither can be scanned. An effect whose `progress` is changed directly, rather than by `addEffect` or `adjustEffectLevel`, needs its tile's `scienceScanDataChanged` invoked for the scan to show it. Tactical isn't told of effects, so it has to ask science when Exploit would pay off.
- `scienceState.readHand(target, system)` reads one from code, if science is scanning that system.
- **Change a hand through `SystemState`'s own methods** (`addCardToHand`, `drawFromTop`, `discard`, `removeCard`, `playCard`), or a hand that's being read won't show the change. Changing a trait on a card that's already held doesn't show either, until `scienceScanDataChanged` is invoked.
- The AI never reads a hand.

---

## 4. Fever Ship

| | |
|---|---|
| **Question** | Restrain, by way of a diagnosis |
| **Class / id** | `FeverShipEncounter extends Encounter` / `feverShip` |
| **Request** | Hauler *Ostler*: ship out of control. "This is *Ostler*'s crew, not *Ostler*. She took an update meant for a warship and she's locked us out. We're cutting through to the engine room. Stop her shooting, and don't sink her. We're still aboard." |
| **Objective** | `{ type: 'disable', subject: 'Ostler' }` |
| **Target length** | 3 to 4 minutes |
| **Pool** | Sector 1, not the first two layers |

### The idea

One of *Ostler*'s four crew systems is running the update. Put that system out, and she stops. Put out a different one and the update digs in. Every aimed hit also costs her some hull, so the crew can afford about two tries.

Each part of that is a different seat's:

| Part | Who has it | How |
|---|---|---|
| **Which system, probably** | Science | Scanning a system shows its power. A hauler's systems run at 2. The one with the update runs at 5, and stays there |
| **Which system, for certain** | Science | A second scan card reads the system's hand (groundwork M). The infected one is holding a warship's cards |
| **What it's doing** | A different seat each time | See "What the update does" below. It's a hint, and science's readings confirm it |
| **Putting it out** | Tactical | Aiming at that system (groundwork H), with weapons small enough not to hole her |
| **How much hull she has left** | Science and tactical | The scanned hull, which both see, and nobody else |

### Factions

```ts
factions = [hostileToPlayer('ostler')];
```

On success the encounter calls `factionRegistry.setRelationship('ostler', playerFactionId, RelationshipType.Neutral)`.

### New engine pieces

**Groundwork H.** Without it there's no encounter.

**A ship design, `hauler`.** Appearance `armed-freighter`. `fleeThreshold: 0`. Skill 0.7.

- Hull: 4 shield emitters and 12 bare, so 60 shield over a hull of 16.
- Reactor: `reactorCards(2)`, so every system at 2. At hull power 2 her shields absorb 70% of each hit.
- Helm: `slowAndSteady` × 3, `strafe`, `faceTarget`.
- Tactical: `laserArray` × 5, one slot.
- Science: `passiveScan` × 5.
- Engineer: `distributePower` × 3, `drawPower` × 2. No `auxPower` in the deck: it's expendable, so it wouldn't count towards the system's health.

Every crew system has five cards, so each takes five damage to put out.

### What the update does

At `populate()`, pick one of the four crew systems at random. Build the ship by hand, as Standing Orders builds its platform: take the `hauler` setup, add three of that system's reactor cards (so it starts at 5 and draws faster), and swap its deck for a warship's:

| Infected | Its deck | What the crew notices | Who notices |
|---|---|---|---|
| Helm | `zigZag` × 2, `sweep` × 2, `strafe` | A hauler flying like a fighter, and their shots missing | Helm, the viewscreen |
| Tactical | `fusionTorpedo` × 2, `laserCannon`, `fullSpread`, `highYield`, two slots | Torpedoes from a ship that had a cutting beam | The viewscreen, and whoever's hit |
| Science | `tetryonScan` × 2, `antiprotonScan`, `polaronScan`, `chronitonScan` | Status effects landing on their own systems | The engineer |
| Engineer | `redline` × 3, `distributePower`, `drawPower` | Other systems' power jumping to 5 for a few seconds at a time | Science |

The last is the hard case, and it's deliberate. With the update in her engineering, science sees fives come and go on healthy systems. The rule is "five, and stays five", and that takes watching. Reading a hand settles it at once: three Redlines in an engineer's hand, torpedoes in a hauler's tactical. But a hand costs a second card on a system science may be about to rule out, and it's lost the moment they scan another.

### Ships

*Ostler* (scenario id `ostler`) starts 12 units ahead, facing the crew, with `search-and-destroy`. She's the only other ship.

### Rules

1. **The infected system put out** (its health at 0): success. *Ostler* goes neutral, whatever was being said is cut off, and her crew speaks.
2. **A healthy system put out**, the first time for each: the update digs in. Every other crew system of hers gains 1 power (`adjustPowerLevel(1)`), and she says so. Her own engineer may repair it later, which changes nothing.
3. ***Ostler* destroyed:** failure, in silence.
4. No time limit. Her fire is the clock, and her hull is the budget.

What an aimed hit costs her, at her usual hull power of 2:

| Weapon | Shields up: to the system / to the hull | Shields down |
|---|---|---|
| Laser array (10) | 2 / 1 | 6 / 4 |
| Laser cannon (20) | 4 / 2 | 12 / 8 |
| Fusion torpedo (40) | 8 / 4 | 24 / 16, which destroys her |

Her 60 shield lasts four or five cannon hits. So the first system costs about 4 hull, the second about the same with her shields nearly gone, and a third is taken out with her shields down, at 8 hull a hit from what's left of 16. A shot that isn't aimed lands on a system at random, and one time in six all of it lands on her hull.

### What each station has

| Station | Sees | Does |
|---|---|---|
| Science | One system's power at a time, live, after finding which of four scan slots it is. That system's hand, for a second card. *Ostler*'s hull and shields | Reads each system, calls the one that's at five and staying there, and decides whether a hand is worth a card. Says when her hull is getting short |
| Tactical | The systems science has identified, as targets. The same hull science sees | Puts one system out with the smallest weapon that will, and stops. Never fires unaimed |
| Helm | The flight picture | Holds inside 10 units for the cannon, or 6 for the arrays, of a ship that's hunting them |
| Engineer | Effects arriving on their own systems. Power | Calls it when *Ostler*'s science is what's hitting them. Feeds science for the scans, then tactical |

**Captain's call:** how sure to be before shooting. There are three levels, each slower than the last: the hint, which arrives in seconds; a power reading, which takes finding the right scan slot; and the hand, which takes another card after that. A wrong shot costs a quarter of her hull and makes her hit harder.

### Hails

| When | Speaker | Line |
|---|---|---|
| Start | *Ostler*'s Crew | "It's in one system. One of the four, and it's driving that one flat out. Knock that one out and she stops. Knock out the wrong one and it digs in. Go gently. We're in here." |
| After that | Hauler *Ostler* | "FLEET DOCTRINE NINE. HOSTILE CONTACT. ENGAGING." |
| A healthy system out | Hauler *Ostler* | "SUBSYSTEM LOST. REALLOCATING." |
| After that | *Ostler*'s Crew | "Not that one! She's running hotter." |
| Her hull at half | *Ostler*'s Crew | "We felt that. She wasn't built to be shot at." |
| Success | Hauler *Ostler* | "DOCTRINE... NINE..." |
| After that | *Ostler*'s Crew | "She's stopped. We've got the engine room. Thank you, and sorry about your paintwork." |
| Failure | none | Silence |

*Ostler*'s lines are urgent, so they cut in. The hull line is said once.

### Expected talk

> **Helm:** "She's jinking. Haulers don't jink."
> **Captain:** "So it's her helm? Science?"
> **Science:** "I've found her tactical and it's at two. Helm's the next slot, I need a card."
> **Tactical:** "Tell me which one before I shoot anything."
> **Science:** "Helm's at five. Still five."
> **Captain:** "Helm it is. Arrays only, and count them."
> **Tactical:** "Two hits. Third one puts it out. How's her hull?"
> **Science:** "Fourteen of sixteen."

### Elite form

The update moves, once. When the infected system is put out, it jumps to another crew system that's still working, picked at random: that system gains 3 power and the first loses 3. *Ostler* says "DOCTRINE RESTORED FROM BACKUP." and her crew, "It's moved. It's somewhere else now." Putting that one out ends it.

Only the power moves, not the deck, so the second time there's no hint, and a hand shows nothing but a hauler's cards. Power is the only reading left, with about half the hull budget to spend on it.

**Legacy (for when legacies are built):** on success, *Ostler*'s crew bring the update they pulled out of her to the sector boss. It names one of the Gate's pylons as a slave, so the first phase starts with three to choose from. No failure legacy.

### Tuning

| Constant | Value |
|---|---|
| `ostlerDistance` | 12 |
| Hull / shield / hull power | 16 / 60 / 2 |
| Cards per crew system | 5 |
| `healthyPower` / `infectedPower` | 2 / 5 |
| `digInPower` | 1 |
| Skill | 0.7 |

### Tests

- The infected system starts at power 5 with a warship's deck, and the other three at 2, for each of the four.
- A hand read from the infected system holds only cards from its warship deck, and one read from a healthy system holds none of them.
- Putting the infected system out: success, *Ostler* neutral, reward given.
- Putting a healthy one out: no outcome, the other crew systems gain 1 power, and only the first time for that system.
- Destroying *Ostler*: failure, nothing said, Warp Away still offered.
- Elite: the infection moves once, to a system that's still working, and putting that out is a success. It doesn't move a second time.
- With the real AI: an *Ostler* with infected tactical fires torpedoes, and one with healthy tactical never does.

### Changed from the plan

- **A hand is the second reading, not the first.** The plan had the infected system holding cards the others don't, and when this was first written no scan showed a hand at all, so the tell became power. A hand can now be read for a second card (groundwork M). Power stays as the quick reading, and the cards also show up as behaviour.
- **"Erratic" is more power**, as there's nothing else in the engine that makes a ship worse to fight at a stroke.

### Check first

- That a system at 0 health can't play anything. Every card is damaged, and `playCard` refuses damaged cards, but I haven't watched an AI officer with a dead hand.
- That the encounter sees the infected system at 0 before *Ostler*'s engineer repairs it. The repair is an officer's decision and takes at least a tick. If it can happen first, listen to that system's engineer tile (`scienceScanDataChanged`) instead of polling.
- That an AI science officer playing `antiprotonScan` and the others puts their effects on the player ship. `scanEvaluator` exists for each. I haven't traced what it plays them as.
- That a healthy system's power stays near 2. *Ostler*'s engineer gets an `auxPower` card whenever the reactor offers one, and plays it. A reading of 3 is expected. A healthy 5 would break the tell, so if it happens, switch her engineer off (`priorities: { engineer: 0 }`) when engineering isn't the infected system.
- How long it takes science to find and read one system, in cards and seconds. If it's under five seconds the captain's call disappears, and if it's over twenty the crew will always guess.

### As built

Both forms are built, on `fever-ship`. The design held, but the clock and three of the four tells needed changing to work with the real AI. Only the helm's is as planned.

- **The update raises its system's power by 3 directly, rather than with three reactor cards**, so it draws no faster than the rest. With the cards, an infected tactical drew four times as often, and destroyed a crew that did nothing at 90 and 110 seconds. In the elite form only the power moves anyway.
- ***Ostler*'s reactor runs at 3, not 2** (`reactorCards(2, 'reactorPowerReactor')`). At 2 a healthy tactical drew a card every 15 seconds, needed four to load and charge an array, and took 10 of the crew's 120 shield a minute: no clock at all. At 3 it takes about 22 a minute. Her crew systems still run at 2. The reactor isn't a crew system, though a scan of her engineer system shows it.
- **Her hull lists its 12 bare cards before its 4 emitters.** A hull takes damage in the order its design lists the cards, and a damaged emitter takes its 15 off the shields' capacity, so with emitters first her first few hull hits would have taken her shields with them. (Since the review, cards are damaged in a random order, so this listing no longer protects them.)
- **Her engineer can't repair anything** (`repairCapacity` and `maxRepairCapacity` set to 0). An AI engineer repairs without a card, on every think (one a second), whenever a system is a fifth damaged. It would undo each array hit before the next landed, so no system could be put out with small weapons, and her hull would count double. With nothing repairing her, the encounter can check each system's health in `tick`, as nothing can bring it back within a tick.
- **A healthy system that's put out comes back 20 seconds later** (`rerouteMs`): the update reroutes around it. With nothing repairing her, a healthy tactical put out would disarm her for good, and "shoot tactical first" would cost a few hull and end the clock. Coming back repairs its cards, which leaves them stabilised, so a system put out twice stays out.
- **The infected tactical is torpedo, cannon, torpedo, cannon, torpedo, in one slot**, with no Full Spread or High Yield. The spec's deck in two slots destroyed an idle crew at 74 and 110 seconds. This one does it at 85. The AI also tried to put the torpedo modifiers on the cannon, as `weaponModifierEvaluator` ignores `requiredWeaponTrait`.
- **The infected science is Antiproton Scan × 3 and Chroniton Scan × 2.** The AI only ever scans to reveal a system, and only those two leave a mark when they reveal (Antiproton Residue, Chroniton Saturation). They're also deflector parts, so she looks for the crew's weaknesses, which only the infected science does: she can match one part of a weakness at most, for a weak point worth 25%. In 40 runs against an idle crew she opened one in 29, and hit one in 16. She goes on scanning to do it, so the marks keep landing for the whole fight, where they used to be gone by the second minute. The idle crew lasted a median of 188 seconds either way.
- **The AI couldn't play any scan card but Passive Scan.** `scanEvaluator` named every card it scored as `passiveScan`, and `playCard` refuses a type that doesn't match. It now names the card itself. No other design carries any other scan card, so nothing else plays differently.
- **The infected engineer gives no hint.** An AI engineer only plays power cards on a system that has asked for power, and none of a hauler's cards cost more than 2, so nothing asks. The AI never plays Redline, as it has no evaluator, so the three in the infected engineer's hand stay there, and engineering is the case with only the two readings, power and hand: the hand is the only tell beyond the power readings.
- **Digging in doesn't make her hit harder.** Her healthy cards all cost 2 or less, so more power changes nothing they do. What it changes is the reading: healthy systems read 3 after one wrong guess and 4 after two, and an Aux Power from her reactor can then make one read 5.
- **A scan of her engineer system shows every system's power at once**, which ENGINE-NUMBERS says and this spec didn't. So the quick reading is "find the infected slot or the engineer slot", one card in two on average.
- **A put-out system can't play, load or charge anything from its hand.** As built, it still fired a weapon that was already loaded and charged. That was changed on `tactical-out-holds-fire`: a tactical system with every card damaged fires nothing until one is repaired, and keeps what it had loaded. None of this encounter's tests or measurements moved. When this was built a maneuver under way also ran to its end. A ship whose helm is put out now slows to a stop (see Dead Weight's "As built").
- **Elite: the system the update leaves stays out**, so nothing it does afterwards points back at it. Its power drops by 3 from wherever digging in had taken it, so after two wrong guesses it reads 4, not 2.
- ***Ostler*'s opening line isn't urgent**, so the briefing is read in full first. Every other line of hers is urgent, and so is her crew's reply to each.
- She's called "Hauler Ostler", which is also how she's heard. The objective's subject is "Ostler".

### Measured

From `FeverShipEncounter.balance.test.ts` (`npm run test:balance`), one seed for most cases, with the crew's shots landed directly on the system aimed at, every one a hit. So these are rough, and they say nothing about aiming or about her evasion.

- **A crew that does nothing**, with her tactical healthy: 120 shield down to 32 after four minutes, hull untouched, the same with the update in helm, science or engineering. With it in her tactical: destroyed at 85 seconds, on two seeds.
- **A crew that knows the answer** and lands an array on it every 10 seconds: success at 30 seconds (three hits), with *Ostler* at 13 of 16 hull and 42 of 60 shield. The same in all four cases.
- **One wrong guess first:** success at 60 seconds, with 10 hull left. The wrong system's loss raised the other two healthy ones to 3.
- **Torpedoes only:** two wrong systems put out with one torpedo each, and the third torpedo, on the right system, destroys her.
- **Elite, a crew that follows the update:** success at 60 seconds, with 10 hull left.
- **Science gets a card every six seconds**, after the one it starts with. So the power reading takes 0 to 17 seconds, and a hand reading another 6. That's inside the five-to-twenty window.
- **Her healthy systems read 2 throughout**, in all eight idle runs of four minutes. Nothing ever asked for power, so her engineer never played anything.

So once the crew knows, arrays win with room to spare. The question is how long knowing takes against a clock of about four minutes, or 85 seconds under torpedoes, and a wrong guess costs about 3 hull of 16 with her shields up.

**Since the review changes** (an AI goes for its target's hull about half the time, cards are damaged in a random order, a damaged weapon leaves its slot, an AI unloads a weapon it can't use), on seeds 3, 7, 11, 13 and 17:

- **A crew that does nothing no longer always lives.** With her tactical healthy it's destroyed in 4 runs of 15, at 150 to 226 seconds (two with the update in helm, one each in science and engineering). Those are the runs where she goes for its hull: her arrays land on every system, the reactor and hull among them, so the crew's shields weaken as they go. Where she goes for its tactical system it ends at 30 to 32 of 120 shield, as before. With the update in her tactical: destroyed at 38 to 103 seconds.
- **Knowing the answer:** success at 30 seconds with 13 of 16 hull, every seed and case, with 15 to 42 of her 60 shield. **One wrong guess first:** 60 seconds and 10 hull, every time. **Torpedoes only:** a failure at 30 seconds, every time. **Elite:** success at 60 seconds, with 10 or 13 hull.

**Why the idle count kept flipping** (December 2026), on seeds 1 to 20 with the update in helm, science and engineering, played to the end rather than for four minutes:

- **An idle crew is always destroyed in the end**, at 97 to 330 seconds. Four minutes cuts through the middle of that.
- **Which side of four minutes it falls is a coin.** On taking the crew as its target, she goes for its hull or its systems, an even chance (`HULL_FOCUS_CHANCE`). Going for its hull, 23 runs of 27 were over inside four minutes, at 97 to 278 seconds. Going for its systems, 6 of 33, at 174 to 330. So of the test's 15 runs, the number destroyed is about the number of times the coin came up hull: 7.5 on average, with the test's "fewer than half" sitting right on it. Any change that moves the random numbers by one draw re-flips every coin, which is why it passed and failed as unrelated changes went in.
- **Nothing was retuned.** Where she goes for its systems the crew still ends at 25 to 33 of its 120 shield at four minutes, as first measured. The test now checks each run against its coin: more than half of those where she went for the hull are destroyed inside four minutes, and fewer than half of those where she went for its systems.

### Still to check, by playing it

- Whether a crew finds the engineer-scan shortcut, and whether, having found it, they ever pay for a hand.
- Whether anyone notices the science marks in the first minute, or the helm jinking, or connects either to her.
- Whether the engineer case, with no hint, feels like the hard case or just an unfair one.
- Whether 20 seconds back is right for a healthy system put out, and whether crews start knocking out her tactical on purpose to buy quiet.
- Whether a crew under torpedoes reacts in time. Idle, it's dead at 85 seconds, and losing the crew ends the run.
- Whether the hull budget is too generous: with arrays her shields last about ten hits, so two or three wrong guesses fit before they go, against the plan's "about two".
- Each clue on its screen. It hasn't been run in the game yet: the dev build only serves the game once Start is pressed in the Electron main menu.

---

## 5. Dead Weight

| | |
|---|---|
| **Question** | Restrain |
| **Class / id** | `DeadWeightEncounter extends Encounter` / `deadWeight` |
| **Request** | Halden Ring: repossession. "A Receivership tug has our water plant on a line, and it's leaving. That module is nine hundred people's water. Stop the tug. Don't stop the module." |
| **Objective** | `{ type: 'recover', subject: 'the water module' }` |
| **Target length** | 3 minutes |
| **Pool** | Sector 1, not the first two layers |

### The idea

The tug lets go if its engines are put out, or if both its escorts are driven off. It can't be destroyed while the line is attached, because the module goes with it. Torpedoes that hit the tug hit the module too. And the whole time, the tug is leaving.

### Factions

```ts
factions = [
    hostileToPlayer('receivership'),
    { id: 'ring', relations: { [playerFactionId]: RelationshipType.Friendly } },
];
```

The module is the ring's. Nothing declares how the ring and the Receivership relate, so they're neutral, and the escorts never shoot at what they're being paid to take.

### New engine pieces

**Groundwork H, I, K and L** (`recover`).

**A ship design, `tug`.** Appearance `tug-and-tow`. `fleeThreshold: 0`. `priorities: { engineer: 0 }`, so nobody aboard repairs its engines. Skill 0.7.

- Hull: 2 shield emitters and 18 bare, so 30 shield over a hull of 20. Hull power 2.
- Helm: `slowAndSteady` × 12. Twelve cards is what makes the engines a three-hit job.
- Tactical: `laserArray` × 2, one slot.

**A ship design, `waterModule`.** Inert (groundwork K). Appearance `mining-barge`. A hull of 40 bare cards and no shields.

**A tow line**, `encounters/deadWeight/TowLink.ts`, as it's the only encounter with one. It keeps one object a fixed distance astern of another: whenever the tug's motion changes, it rebuilds the module's from it, each keyframe moved `towLength` back along that keyframe's own heading. `release()` leaves the module where it is.

### Ships and timeline

| Scenario id | Design | Position | Goal | Notes |
|---|---|---|---|---|
| `tug` | `tug` | 10 units ahead, facing away | `travel-route`, one waypoint `towDistance` (150) further on | "Receivership Tug *Lien*" |
| | `waterModule` | `towLength` (2.5) astern of the tug | none | "Water Module" |
| | `harrier` | 3 units to the tug's port | `guard-ship: tug` | "Bailiff One". Skill 0.7 |
| | `harrier` | 3 units to the tug's starboard | `guard-ship: tug` | "Bailiff Two" |

At *Marrow*'s speed the tow takes about 170 seconds. Halden Ring says when the tug is a third and two thirds of the way, as nothing shows it.

### Rules

1. **Engines out** (the tug's helm at 0 health): the encounter stops the tug where it is, and 3 seconds later it cuts the line. Success. The bailiffs withdraw. The tug jumps away 5 seconds after that.
2. **Both bailiffs gone**, destroyed or fled: the tug cuts the line and withdraws. Success.
3. **A torpedo that hits the tug** while the line is attached also hits the module, for half the torpedo's damage, straight to its hull. Heard through `hitReceived`: any hit whose traits include `torpedoWeapon`. One torpedo takes half the module. Two destroy it.
4. **The tug destroyed** with the line attached: the module is destroyed with it. Failure.
5. **The module destroyed:** failure. The tug and bailiffs withdraw.
6. **The tug reaches the end of its route** with the line attached: it jumps away, and the module with it. Failure. The bailiffs withdraw.

What an aimed hit on the engines costs the tug, at hull power 2:

| Weapon | Shields up: engines / hull | Shields down | To the module |
|---|---|---|---|
| Laser array (10) | 2 / 1 | 6 / 4 | nothing |
| Laser cannon (20) | 4 / 2 | 12 / 8 | nothing |
| Fusion torpedo (40) | 8 / 4 | 24 / 16 | 20 of its 40 |

Its 30 shield is gone by the third cannon hit, which is also the one that finishes the engines: 4, 4, then 10. That leaves it 10 hull of 20, which is one stray shot. A torpedo and one cannon hit does the same job a cannon cycle sooner, for half the module.

### What each station has

| Station | Sees | Does |
|---|---|---|
| Science | The tug's systems, once found. The hull of whichever it scanned last: the tug's or the module's, not both | Finds the tug's helm among four scan slots, so tactical can aim at it. Then chooses whose hull to watch |
| Tactical | "Helm" on the tug as a target, once science has it. Its weapons. The hull science is watching | Three aimed cannon hits and then stops. Keeps torpedoes for the bailiffs |
| Helm | The flight picture | Stays inside 10 units of a ship that's flying away, with two harriers trying to make it turn |
| Engineer | Power, and hits arriving | Keeps helm fast enough to hold range and tactical able to load, which at baseline is one or the other |

**Captain's call:** engines or bailiffs. Engines means flying into both bailiffs to hold range. Bailiffs first is safer, and the tug gets further away the whole time. And whether to spend one torpedo on the tug.

### Hails

| When | Speaker | Line |
|---|---|---|
| Start | Halden Ring | "That's our water on that line. Its engines are the weak point: put those out and it has to let go. Don't sink it while it's holding on. And no torpedoes on the tug. What hits it hits the module." |
| After that | Receivership Tug *Lien* | "This asset is under lawful recovery. Interference will be invoiced." |
| A third / two thirds of the way | Halden Ring | "They're a third of the way to the marker." / "Two thirds. Past the marker we can't follow." |
| First torpedo to hit the tug | Halden Ring | "That hit the module! No more torpedoes!" |
| First bailiff flees | Bailiff One (or Two) | "This wasn't in the contract. Out." |
| Both bailiffs gone | Receivership Tug *Lien* | "Escort's gone. Not worth the invoice. Cutting the line." |
| Engines out | Receivership Tug *Lien* | "Drive's dead. Fine. Keep it. Cutting the line." |
| Success | Halden Ring | "Line's parted. Our own tugs are on the way. Nine hundred people say thank you." |
| Failure, towed away | Receivership Tug *Lien* | "Asset recovered. Good day." |
| Failure, module lost | Halden Ring | "...That was the water." |

The torpedo line is urgent.

### Expected talk

> **Science:** "Got its helm. Third slot. It's on your list."
> **Tactical:** "I see it. Cannon's loaded but I'm at eleven units."
> **Helm:** "I'm closing as fast as I can. Bailiff Two's on our tail."
> **Captain:** "Leave Two. How long to the marker?"
> **Science:** "They said a third. Call it two minutes."
> **Tactical:** "I've got a torpedo ready. One hit and I only need the cannon once."
> **Captain:** "What does that do to the module?"
> **Science:** "Half of it. I'd have to scan the module to tell you more, and then tactical loses the tug's hull."

### Elite form

The module's coolant is failing. It loses one hull card every `coolantIntervalMs` (8 seconds), which over the whole tow is about half of it, so a single torpedo is now fatal and a slow rescue is close to it.

The engineer is kept supplied with **Transfer Power**, a new card: no target, cost 4. "For 20 seconds, the nearest friendly ship within 6 units is powered from yours." It puts a `powerReceived` effect on that ship's hull tile, and while the module has it, its coolant holds. The cost is the point: 4 is one more than the engineer normally has, so covering the module means the engineer boosting itself first. Its range is the same idea as Extend Shields: the module is 2.5 units behind the tug, which is where the cannon wants the ship anyway.

Halden Ring's opening line gains: "Her coolant's going too. If you can spare her power, she'll hold."

**Legacy (for when legacies are built):** on success, Halden Ring's water tenders are at the sector boss, and the crew's repair capacity is refilled once mid-fight. No failure legacy.

### Tuning

| Constant | Value |
|---|---|
| `tugDistance` / `towLength` / `towDistance` | 10 / 2.5 / 150 |
| Tug hull / shield / helm cards | 20 / 30 / 12 |
| Module hull | 40 |
| `torpedoSpill` | 0.5 |
| `lineCutDelayMs` / `tugJumpDelayMs` | 3 000 / 5 000 |
| `coolantIntervalMs` (elite) | 8 000 |
| Transfer Power cost / duration / range (elite) | 4 / 20 000 ms / 6 units |
| Skill | 0.7 |

### Tests

- The module stays `towLength` astern of the tug as it flies, and stops when the line is cut.
- Engines out: the tug stops, cuts the line, success, the bailiffs withdraw, the tug leaves.
- Both bailiffs gone: the same, with the tug withdrawing under its own power.
- A torpedo hit on the tug damages the module by half as much. A cannon hit doesn't. A torpedo hit on a bailiff doesn't.
- The tug destroyed with the line attached: the module goes too, failure.
- The tug destroyed after it has cut the line: still a success.
- The tug at the end of its route: failure, both gone, Warp Away offered.
- Elite: the module loses a card each interval, and none while it's receiving power.
- With the real AI: the tug flies its route with the bailiffs alongside, and the bailiffs go for the crew, never the module.

### Changed from the plan

- **Area weapons don't exist.** The `area` trait is a stub. Spill is the encounter's own rule, for torpedoes only, on the tug only.
- **Helm's job is range, not the stern arc.** A system target has no facing in the engine (its `aspect` is null), so there's no stern shot to hold. The precise weapons are the short ones, and the tug is leaving.
- **Focus Shields aft is gone**, as shields have no sides.

### Check first

- **That putting the helm out stops the ship.** A maneuver already under way runs to its end, and one `slowAndSteady` may reach all the way to the waypoint. Rule 1 has the encounter stop the tug by setting its motion for that reason. Check the bailiffs don't have the same problem when they're meant to turn.
- How motion keyframes interpolate between headings, which decides whether shifting each keyframe astern keeps the module behind the tug through a turn. The route is straight, so it only matters if the tug dodges.
- That tactical's target list leaves out friendly ships, so the module can't be shot at directly. If it doesn't, that's a second way to lose it, which may be no bad thing.
- That a tactical deck of two cards and an inert ship's one-card decks work at all.
- The tug's real speed, and the crew's on its usual helm cards. If the crew is much faster the chase is nothing. If it's slower, the engines route can't be done at all.
- Whether three aimed cannon hits in about 150 seconds is achievable with the starting tactical deck, which has one cannon.

### As built

Both forms are built, on `dead-weight`. The question held: the tug gets away on its own clock, the engines are a three-hit cannon job, and a torpedo on the tug costs half the module. What changed was the pace of the tow, and how the bailiffs fight.

- **The tow is 122 units (130 at first, see "Since helm power counts" under Measured), not 150, and its pace isn't steady.** The AI flies the whole route on one Slow and Steady, which has no maximum distance, and motion between two keyframes eases in and out. So the tug covers its first 5 units in about 20 seconds, does 1.1 a second halfway, and averages 0.76. At 150 the tow took 197 seconds. At 130 it takes 161, with Halden Ring's third at about 70 seconds and two thirds at about 110.
- **The crew's speeds:** Slow and Steady averages 0.75, and Zig-zag and Sweep go forward at 1 unit a second, as their sideways steps cost no time. As the tug starts slowly, a crew that goes straight after it is in cannon range for the first minute, even at 0.75.
- **Putting a helm out now stops the ship, for every ship.** As first built, a maneuver under way ran to its end: one Slow and Steady goes all the way to the marker, so the encounter had to stop the tug itself. That was the engine's accident, not a rule anyone chose, so it was changed on `helm-out-stops-ship`: a ship with every helm card damaged slows to a stop, as it does when a maneuver is cancelled or it loses the power for one. The crew's own ship does the same. The encounter's own stopping is gone.
- **The tow line is exact on a straight course** (Check first). Each keyframe is moved back along its own heading, so through a quarter turn over 14 units the line goes from 1.8 to 2.7. The tug only turns once it has let go.
- **Tactical can shoot the module** (Check first). Its target list is every object but its own ship, friendly ones included, and firing doesn't check whose a target is. Left in, as a second way to lose it. Science can scan the module too, which is the only way to see its hull.
- **Three aimed cannon hits are one load** (Check first). The cannon is the fourth card of the starting tactical deck, which draws about every 6 seconds, so it's loaded at about 18 seconds and charged at about 30. A full charge is four shots. They land as the spec's table says: engines 12, 8, 4, 0, and the tug's hull 20, 18, 16, 10.
- **A tactical deck of two arrays, and an inert ship's one-card decks, work** (Check first). The arrays load. Nobody has watched the tug fire them.
- **The bailiffs come out to fight.** A guard goes for any hostile within 30 of what it guards, and flies at it, not beside its ward, so they leave the tug for a crew that's close. That's the spec's "trying to make it turn".
- **The bailiffs can only be driven off with torpedoes.** With a torpedo loaded they hold 12 to 20 units from a crew that chases them, outside cannon range, and their engineers repair what does land. One torpedo takes a bailiff's shields and all but one hull card, and it flees. The crew's deck has one torpedo, back round in about a minute. So "bailiffs first" is two torpedoes, and is the slow way, not the safe one.
- **A bailiff that flees is gone for good:** the encounter has it withdraw, and the first one says its line. "Both gone" is each one destroyed, departed or withdrawing. Otherwise a fleeing bailiff would come back once its engineer had repaired it, and leaving takes about 20 seconds.
- **With both bailiffs gone the tug cuts the line at once**, and withdraws.
- **The tug jumps away 5 seconds after the line is cut, with `afterOutcome`**, as the outcome comes with the cut and `complete()` cancels every other timer.
- **The tug destroyed while towing destroys the module**, so it's the module's failure, with its line, "...That was the water.". The spec had no line for it.
- **Spill is a hit on the module's hull** through `Ship.damage`, half the torpedo's amount, rounded, so shields extended over the module would take it.
- **The tug is called "Tug Lien"**, as a ship and as a speaker: "Receivership Tug Lien" is long on the target lists. The module is "Water Module", in the ring's faction, spawned in its own batch. The bailiffs are "Bailiff One" and "Bailiff Two".
- **The tug's design:** 18 bare hull cards then 2 emitters, reactor `reactorCards(2)`, 12 Slow and Steady, 2 arrays in one slot, science and engineer as a fighter's, `priorities: { engineer: 0 }`. Its skill, 0.7, comes from the encounter. The water module is `inertTemplate('mining-barge', 40 bare)`.
- **Transfer Power** is an engineer card with no target, cost 4, 20 seconds, 6 units. It puts Power Received on the nearest friendly ship's hull tile (`Ship.nearestFriendlyShip`), and won't play with none in range. It's in the engineer's shop pool, as Extend Shields is, where it does nothing.
- **Elite: the coolant fails whether or not the line is attached**, until the outcome. The briefing is five sentences, about 17 seconds to read.
- **Adding Dead Weight to the pool shifts every seeded test** that starts a campaign, as the sector is generated from the same random numbers. Standing Orders' played-out test now uses seed 2: with seed 3 its platform is armed with an array, whose arc is so wide that it never has to turn.

### Measured

From `deadWeight/DeadWeightEncounter.balance.test.ts` (`npm run test:balance`), seeds 3 and 7. The crew is a script: helm steers straight for a point behind its target every half second, and every shot lands. So these say what each plan costs, not whether a crew can carry it out.

- **A crew that does nothing:** towed away at 161 seconds on both seeds, with its shields untouched: once the tug is 30 away, the bailiffs go back to it.
- **Engines, at 1 unit a second, 7 behind the tug, a cannon hit every 8 seconds from 35:** success at 54 seconds, the tug at 10 of 20 hull, the module untouched, the crew at 90 to 120 shield.
- **The same at 0.75:** success at 54 seconds, but the crew down to 30 to 75 shield, as it's slower to leave the bailiffs behind.
- **Sitting at array range (4) for the whole tow, shooting nothing:** half the crew's shields or more, and on one seed the ship.
- **One torpedo on a bailiff, then the cannon on the other:** a gamble, since a helm that's put out now stops its ship. On seeds 3, 11 and 13 it's a failure: the second never comes within 10, and the tug is away at 161 seconds. On seeds 7 and 17 a cannon hit lands on the second bailiff's helm, it stops where the next shots reach, gives up, and the tug lets go at 56 seconds, as quick as the engines route. A bailiff that has given up with its engines out counts as gone, though it sits there. Before the change this plan failed on every seed. With Quiet Running in the pool the random numbers moved, and over seeds 3 to 23 it goes either way about half the time: failure on 3, 5, 9 and 13, success on 7, 11, 17, 19 and 23. The test now uses 3, 9 and 13.
- **A torpedo on each bailiff, a minute apart, chasing them:** success at about 100 seconds, the tug untouched.
- **A torpedo on the tug at 25 seconds, then the cannon:** success inside 50 seconds, with the module at 20 of 40.
- **Elite, nothing done:** towed away with the module at 20 of 40. **One torpedo on the tug and nothing else:** the module is lost to its coolant at 160 seconds, just short of the marker. **One torpedo, then the cannon:** success at 38 seconds, the module at 16.

So engines is the faster plan, at about a third of the clock, and the bailiffs are what staying close costs.

**Since the review changes** (see Fever Ship's), on seeds 3, 5, 7, 9, 11, 13, 17, 19 and 23:

- **Doing nothing:** towed away at 161 to 163 seconds, every time, but no longer always untouched: 30 to 60 of the crew's shield lost on four seeds.
- **Engines at 1 unit a second:** success at 54 seconds every time, the tug at 9 or 10 of 20 (a hit that takes one of its emitters lets more through), and the crew at 45 to 90 shield, down from 90 to 120. **At 0.75:** success at 54 seconds, the crew at 11 to 101.
- **Sitting at array range:** the ship destroyed at 84 seconds on five seeds of nine; towed away on the rest, with 0 to 75 shield.
- **One torpedo on a bailiff, then the cannon:** success on 7, 11 and 19 only, three of nine, where it was five; 17 and 23 now fail. The test uses 7 and 19.
- **Two torpedoes:** success at 100 seconds every time. **A torpedo on the tug, then the cannon:** success at 38 seconds with the module at 20 of 40, every time.
- **Elite:** unchanged. One torpedo on the tug and nothing else loses the module every time; one torpedo then the cannon wins at 38 seconds with the module at 16.

**Since helm power counts** (December 2026: each level of helm power above a card's cost makes a maneuver 10% faster, and cost-1 cards were slowed by a tenth to match):

- **The tow is 122 units, not 130.** The tow had come to take 172 seconds (172 to 179 on seeds 1 to 12), not 161, so an elite crew that did nothing lost 21 of the module's 40 to its coolant, not half. The tug's helm runs at 2, so the helm change alone doesn't account for it. At 122 the tow takes 162 seconds again, and the idle elite module ends at 20 of 40 on all twelve seeds. Every other plan stays inside its measured bounds.
- **Finding: chasing the bailiffs always works now, and that weakens the captain's call.** One torpedo on a bailiff, then the cannon on the other, succeeds on 23 seeds of 24 (1 to 24), at 40 to 128 seconds, most at about a minute, with the tug untouched and the crew at 90 to 120 shield. Going for the engines takes 54 seconds and leaves 45 to 90. The second bailiff never keeps its distance. A crew holding 7 behind it backs off as it closes, dragging the fight more than 30 units from the tug, the guard's leash, so the bailiff drops its target and flies back to the tug past the crew, its torpedo loaded and never fired, and three cannon hits destroy it. The "sometimes stops it in its tracks" premise is wrong too: on seeds 16 and 19 the second is destroyed, not stopped. Nothing the encounter sets changes this. Bailiff skill 1 or 0.4, engineer or helm priority 3, helm power 4 or 5, and a bailiff that turns on whoever shot it each still lost the second bailiff on 20 seeds of 20. What would change it is in the AI: a guard that's shot while past its leash should fight back, and a ship being chased with only a torpedo loaded should keep out of the chaser's reach. That, or a redesign of the call, is the designer's. The test now says the plan works (seeds 3, 9 and 13, inside 90 seconds), and its companion (16 and 19) that it's often as quick as the engines.

### Still to check, by playing it

- Whether a helm holds cannon range on a tug that's speeding up, and whether its slow start reads as a chance to close.
- Whether bailiffs that come out to fight feel like escorts, and whether a crew ever goes after them, with only torpedoes that reach.
- Whether anyone shoots the module by mistake, now that it's on tactical's list.
- The viewscreen draws the module's and tug's labels over each other at 2.5 units, and the `tug-and-tow` shape may already show a tow, so the module looks doubled.
- Elite: whether the engineer finds Transfer Power's 6 units and its cost of 4 (Aux Power first), and whether anyone watches the module's hull, which costs science the tug's.
- Whether the elite briefing, at about 17 seconds, gets read.
- The tug firing its arrays.
- It has been run in the game, both forms, built with dev tools, with four crew pages joined and nobody playing: the briefing, the objective "Recover the water module", the module towed astern, the bailiffs leaving the tug for an idle crew, the module on tactical's and science's target lists, and Transfer Power in the elite engineer's hand all reach their screens.

---

## 6. Last Shuttle Out

| | |
|---|---|
| **Question** | Endure, graded |
| **Class / id** | `LastShuttleOutEncounter extends Encounter` / `lastShuttleOut` |
| **Request** | Corrie Deep Station: evacuation cover. "Reactor's going, and the old defence grid is coming apart around us. Six shuttles, one every forty seconds. We can launch them. We can't cover them." |
| **Objective** | `{ type: 'protect', subject: 'the shuttles' }` |
| **Target length** | 4 minutes |
| **Pool** | Sector 1, not the first two layers |

### The idea

Six shuttles launch on a schedule the crew doesn't control, each down one of three lanes. With each comes a handful of the station's old defence grid, drifting across the lanes. Most of it is dead. Some of it still has a gun, and only science can tell which before it fires.

What the crew is enduring is its own shields. They don't recharge, covering a shuttle spends them, and there are six shuttles.

### Factions

```ts
factions = [
    { id: 'corrie', relations: { [playerFactionId]: RelationshipType.Friendly } },
    { id: 'shuttles', relations: { [playerFactionId]: RelationshipType.Friendly, grid: RelationshipType.Hostile } },
    hostileToPlayer('grid'),
];
```

The station is in a faction of its own so that nothing shoots at it.

### New engine pieces

**Groundwork K.** Three ship designs:

- **`miningStation`:** inert. Appearance `drydock-tender`. Hull of 30 bare.
- **`shuttle`:** appearance `ring-courier`. One shield emitter and 3 bare, so 15 shield over a hull of 4. Reactor `reactorCards(2)` plus two more hull cards, so hull power 4. Helm `slowAndSteady` × 4. `priorities: { tactical: 0, science: 0 }`. `fleeThreshold: 0`. Skill 1, so it flies straight.
- **`gridFragment`:** appearance `sentry-drone`. One emitter and 2 bare, so 15 shield over a hull of 3. Helm `zigZag`, `strafe`, `slowAndSteady` × 2. Tactical `gridCannon` × 3, one slot: the encounter's own cannon, the Laser Cannon as it was when this was tuned (57° either side, where the Laser Cannon now has 34°), so a fragment gets its shot at a shuttle crossing its bow. `fleeThreshold: 0`. Skill 0.6.

A fragment is spawned **live** or **dead**. A live one hunts: `search-and-destroy`, preferring the shuttle it arrived with. A dead one drifts: `travel-route` straight across the lane and out the other side, with `priorities: { tactical: 0 }`, so it never loads its gun. They're the same design, with the same shape and the same kind of name.

That's the clue. Scanning a fragment's tactical system shows its weapon slot: a live one has a cannon in it, charging. A dead one's is empty.

`extendShields` is kept in the engineer's hand, as in Slow Boat.

### What a hit does

A fragment's Grid Cannon does 20 and reaches 10 units.

- **A shuttle alone** survives one hit and dies to the second.
- **A shuttle under the crew's extended shields**, at their usual hull power of 3, takes nothing to its hull, and loses 3 of its own 15 shield. Each hit costs the crew 13 of their 120. That's nine covered hits across the whole evacuation, and ten with the hull at full power, which also spares the shuttle's own shields.
- **A fragment** dies to one torpedo or two cannon hits.

### Timeline

The station is 8 units to port of where the crew starts. The three lanes run 35 units from it, fanned 40 degrees apart: port, centre and starboard. A shuttle takes about 40 seconds to fly one, so the next launches as it arrives. The crew can't walk each one home.

| Time | Event |
|---|---|
| 0 s | The station's briefing |
| 5 s before each launch | The station calls the shuttle and its lane. Never the same lane twice running |
| 10, 50, 90, 130, 170, 210 s | Shuttle One to Six launches. Its fragments spawn 29 units from the middle of its lane, spread around it: `fragmentWaves[n]` of them, of which `liveInWave[n]` are live |
| 135 s | The station's question (see below) |
| A shuttle reaches the end of its lane | It jumps away, and counts as saved |
| A dead fragment reaches the end of its drift | It leaves |

A live fragment whose shuttle has gone hunts whatever's nearest, so what the crew ignores is still there for the next launch.

### Rules

1. **It's over when all six shuttles are accounted for**: saved, or destroyed.
2. **Graded.** `complete('success', saved / 6)`. With none saved, `complete('failure')`.
3. **The station counts aloud**, each shuttle as it goes or is lost. Nothing else keeps score.
4. Whatever's still live stays live until the crew warps away.

### The question

After the fourth launch the station asks:

> **Corrie Deep Station:** "Reactor's ahead of us. I can send Five and Six together, right now, and we're all gone a minute sooner. Or I hold the schedule. Your call."

**Send both** or **Hold the schedule**, 15 seconds, and silence holds the schedule.

- **Send both:** Five and Six launch together 5 seconds later, down two different lanes, each with its own fragments. One ship can't cover both.
- **Hold:** the schedule runs. That's 80 more seconds of spending shields.

### What each station has

| Station | Sees | Does |
|---|---|---|
| Science | One fragment's tactical system at a time: a gun charging, or nothing | Calls the live ones by name. There are more fragments than it has time for, so it chooses which to check |
| Tactical | Its weapons. The scanned fragment's hull | Kills what science calls. Leaves the rest: a shot at a dead one is a shot wasted |
| Helm | The flight picture | Gets to the right lane, inside 4 units of the shuttle, and decides how far down the lane to go before turning back for the next |
| Engineer | Power, their own shields, Extend Shields | Decides when a shuttle gets the shields, and whether the hull gets the power that would make them last |

**Captain's call:** the station's question. And every launch, which fragment to leave.

### Hails

| When | Speaker | Line |
|---|---|---|
| Start | Corrie Deep Station | "Six shuttles, forty seconds apart. I'll call each lane before it goes. Most of what's drifting out there is dead. Some of it still has a gun, and from here they look the same. Your sensors can tell." |
| 5 s before a launch | Corrie Deep Station | "Shuttle Two, port lane, in five." |
| A shuttle saved | Corrie Deep Station | "Two's away." |
| A shuttle lost | Corrie Deep Station | "We've lost Three." |
| All six saved | Corrie Deep Station | "All six. Every one of them. Now go, before she blows." |
| One to five saved | Corrie Deep Station | "Four away. That's four more than we'd have managed. Go." |
| None saved | none | Silence |

The launch call is a tell: urgent, and dropped if it can't be said within 3 seconds. "Away" is chatter, and waits for a gap. "Lost" queues.

### Expected talk

> **Station (viewscreen):** "Shuttle Three, starboard lane, in five."
> **Helm:** "Starboard. I'm twenty units off. I'll meet it halfway down."
> **Science:** "Fragment Seven's dead. Checking Eight."
> **Tactical:** "Nine's closing on the lane. Is it live?"
> **Science:** "I haven't done Nine. Eight's live. Eight's the one."
> **Engineer:** "We're at a third. I can cover this one or the next, not both."
> **Captain:** "Then kill Eight before it gets there and save the shields."

### Elite form

The station can't keep its schedule, and asks a different question, after the third launch:

> **Corrie Deep Station:** "She won't last the schedule. I can skip the checks and launch every twenty-five seconds. They'd go out with their shields cold."

**Launch them cold** or **Keep the checks**, 15 seconds, and silence keeps them.

- **Keep the checks:** the reactor fails at 200 seconds, ten seconds before Six was due. Six never launches. The best this can score is five.
- **Launch them cold:** Four, Five and Six launch at 115, 140 and 165 seconds with no shields, so one hit destroys one that isn't covered. Their fragments overlap.

The later question isn't asked.

**Legacy (for when legacies are built):** with four or more saved, Corrie's engineers crew a repair tender at the sector boss. With fewer, nothing.

### Tuning

| Constant | Value |
|---|---|
| `launchIntervalMs` / `firstLaunchMs` | 40 000 / 10 000 |
| `laneLength` / `laneSpread` | 35 / 40 degrees |
| `fragmentWaves` | 3, 3, 4, 4, 4, 5 |
| `liveInWave` | 1, 1, 2, 2, 2, 3 |
| `fragmentSpawnDistance` | 29 (was 30: see below) |
| `launchWarningMs` | 5 000 |
| `questionTimeoutMs` | 15 000 |
| `coldLaunchIntervalMs` / `reactorFailsAtMs` (elite) | 25 000 / 200 000 |

`launchWarningMs` is a tell, for the tell multiplier.

### Tests

- Six shuttles launch on schedule, each called 5 seconds ahead, no lane twice running.
- Each wave has the stated number of fragments and of live ones.
- A live fragment's scanned tactical slot holds a weapon. A dead one's never does, however long it drifts.
- A shuttle at the end of its lane leaves and is counted. A dead fragment at the end of its drift leaves.
- The score is the share saved. None saved is a failure with no reward. Three saved pays half.
- Each answer to the question, and silence, does what it says.
- Elite: each answer, and that Six is never launched if the checks are kept.
- Balance: a crew that does nothing saves fewer than three. A crew that only covers, and never fires, runs out of shields before Six.

### Changed from the plan

- **Fragments are ships, not debris.** There's no collision in the engine and no point defence. A fragment of a defence grid with a gun that still works is the same decision, "which one is real", and science's scan already answers it.
- **The lane shifts by being one of three**, called aloud, not by drifting.

### Check first

- That a hunter whose preferred ship has gone falls back to the nearest hostile. `updateTarget` reads that way.
- That Extend Shields covers a shuttle: it needs the two factions to be friendly, which they're declared as.
- A shuttle's real time down a lane, and whether a fragment 30 units out gives science time for two or three scans before it's in range.
- Whether nine covered hits is too few or too many across six shuttles. It's the whole difficulty.
- That a `shuttle` with tactical switched off, and a hull of 4, isn't destroyed by a single unaimed hit that lands on its hull: 2 of a cannon's 20 gets past its shields, so no.
- Whether spawning up to 24 ships over four minutes troubles anything.

### As built

Both forms are built, on `last-shuttle-out`. The schedule, the lanes, the waves and the grading are as specified. What changed is who the grid shoots, and when.

- **The grid never fires on the crew.** As specified, hostile to the crew, a live fragment whose shuttle had gone hunted the nearest hostile, which was usually the crew, and each one takes four shots a load. A crew that did nothing was destroyed at 105 to 110 seconds on seeds 3, 7 and 11, and one that covered and killed was destroyed on two seeds of three, at 100 and 170 seconds. Losing the ship ends the run, and the shields went on the crew's own defence, not on covering anyone. So the grid is a faction of its own, `{ id: 'grid' }`, and the shuttles declare it hostile: its targeting only knows what's launching from the station. The crew can still fire on it, as firing doesn't check whose a target is. Nothing in the game is hostile to the crew, so the crew's shields go only on Extend Shields, which is the spec's economy.
- **A live fragment first fires 40 to 50 seconds after it arrives**, and a shuttle takes 41 seconds to fly its lane. So it almost never reaches its own shuttle: it fires on the next one. Its gun isn't what's slow: arriving with its cannon loaded and five of its eight charge made no difference. It's the approach from 29 or 30 units, at a helm card every 13 seconds, onto a shuttle that's leaving. So Shuttle One is almost always saved for nothing, and each wave's live fragments are the threat to the shuttles after it, "still there for the next launch" as the spec says. Science has a whole lane, about seven of its cards, to find a wave's live ones before they fire.
- **A live fragment's slot holds a cannon from its first second** (it starts with one in hand, and loads it at once), and has one about 98% of the time after that. A dead one's never does. The tell works.
- **Helm can guess, science is sure.** A live fragment jinks and turns after its shuttle; a dead one drifts in straight legs. With one waypoint, every dead fragment in a wave flew the same single Zig-zag in lockstep, which gave them away at a glance. So a dead fragment's drift is five legs, each up to 4 units off a straight line at random (`driftWander`), through its crossing point and out to twice as far. Its course still settles into straight legs after about 15 seconds, while a live one's keeps turning 70 to 110 degrees.
- **The first launch is at 20 seconds, not 10**, so every time in the timeline is 10 seconds later: launches at 20, 60, 100, 140, 180 and 220, the question at 145, and in the elite form the question at 105, cold launches at 125, 150 and 175, and the reactor failing at 210. The briefing takes 13 seconds to read, and the first launch call is urgent, so at 5 seconds it would have cut it short.
- **The designs.** `shuttle`: `ring-courier`, 3 bare hull cards then one emitter (the emitter first would lose its 15 shield with the first hull damage), reactor `reactorCards(2)` plus two hull, so hull power 4, four Slow and Steady, one array it never loads, a fighter's science and engineer, `priorities: { tactical: 0, science: 0 }`, skill 1. `gridFragment`: `sentry-drone`, 2 bare then one emitter (since the review, cards are damaged in a random order, so neither listing protects the emitter any more), a fighter's reactor (`reactorCards(2, 'reactorPowerTactical')`), as the cannon costs 3 and two reactor sets give tactical 2, the spec's helm, three cannons in one slot, skill 0.6. `miningStation`: `inertTemplate('drydock-tender', 30 bare)`.
- **What a hit does, checked** (Check first): a shuttle alone keeps its hull through one cannon hit (2 of 4 cards gone if it lands on the hull) and is destroyed by the second. Under extended shields, a cannon hit costs the crew 10 to 13 of their 120 (10 while reinforced) and the shuttle at most 3 of its 15, and nothing reaches its hull. A fragment dies to one torpedo, or to two cannon hits, though one in six cannon hits that lands on its hull destroys it outright.
- **A hunter whose shuttle has gone goes after the next shuttle** (Check first): with no hostile in reach it has no target, and once the next launches it's the only one there is.
- **Extend Shields covers a shuttle** (Check first). It's kept in the engineer's hand.
- **Fragments spawn 29 units out, not 30.** Once helm power above a card's cost sped maneuvers up (and cheap cards were slowed to match on 2 power), a crew that did nothing saved three on seed 11, where the spec wants fewer than three. A unit closer brings every plan back within its bounds.
- **Thirty ships** in all (six shuttles, 23 fragments, the station) play out in about half a second of computer time per four minutes of game time, in a test with nothing drawing it.
- **Lines.** The launch call is urgent with a `maxDelayMs` of 3 seconds. "Away" and "lost" both queue: the station's count is the only score, so neither is ever dropped. For two together it's "Shuttles Five and Six, port and centre lanes, in five." The shuttle that settles it gets the closing line in place of its own. With none saved nothing is said, and the last "lost" is dropped with it. The elite reactor failing, with a shuttle still unlaunched, is a line the spec didn't have: "Reactor's gone. Six won't be launching." (urgent).
- **Sending both** cancels the schedule and calls both at once, launching 5 seconds later. **Launching cold** sets each later shuttle's shields to 0 as it launches. In the elite form the reactor fails at 210 seconds whichever was answered, and anything not yet launched counts as lost.
- **Fragments are numbered across the whole encounter**, "Fragment One" to "Fragment Twenty-Three", as the expected talk has them. Shuttles are "Shuttle One" to "Shuttle Six". The station is "Corrie Deep Station", spawned with scenario id `corrieDeep`, and does nothing.
- **`Encounter.test.ts`'s standalone check** expects something hostile at the start of every request. This one has nothing hostile at all, so it checks for something there instead.

### Measured

From `LastShuttleOutEncounter.balance.test.ts` (`npm run test:balance`), seeds 3, 7, 11, 13 and 17. The crew is a script: helm keeps 1.5 behind the newest shuttle at 1 unit a second and waits by the station between launches; the engineer keeps Extend Shields up; science finds out about the nearest unscanned fragment every 12 seconds; tactical lands a cannon hit on the nearest known live fragment every 16 seconds from 30 seconds in, and a torpedo every 70 from 40, only ever on live ones, and every shot hits. So these say what each plan comes to, not whether a crew can carry it out. Five seeds is rough: one shuttle more or less on one seed moves a mean by a fifth.

- **Doing nothing:** 1 saved on every seed, Shuttle One. Over at about 225 seconds.
- **Only covering:** 2 saved on every seed, and the crew's shields at 0 before Six launches, on every seed.
- **Only killing:** 2 to 5 saved, mean 3.6, and no shields spent.
- **Covering and killing:** 3 to 5, mean 4.2, with 0 to 120 of the shields left. With the cannon twice as often, 4 to 5, mean 4.6. Nothing saved all six on the schedule.
- **Send both** (covering and killing): 3 to 6, mean 4.6, against 4.2 for holding, and over at 180 to 190 seconds against 225 to 260.
- **Elite, nothing done:** 1 saved, over at 210 seconds when the reactor fails. **Keeping the checks:** 3 to 5, mean 4.0. **Launching cold:** 2 to 5, mean 3.8. Neither dominates.
- **A live fragment's first shot** comes 40 to 50 seconds after it arrives, unless it arrived near the end of its shuttle's lane, which happened on one seed of three (seed 11, at 23 to 31 seconds). Measured on seeds 3, 7 and 11 before the dead fragments' drift had its five legs.
- **With the grid shooting the crew, as specified:** the crew was destroyed in 17 of 21 runs over seven plans and seeds 3, 7 and 11, at 80 to 220 seconds, and in every run where it did nothing, at 105 to 110.

So the encounter's central trade-off only partly holds. **The shields are a small part of it.** Covering alone spends all 120 and saves one more shuttle than doing nothing; killing alone saves two or three more and spends none; covering on top of killing adds about half a shuttle. A live fragment's load is four shots in four seconds, so the crew's shields absorb two or three loads, not nine separate hits spread across the evacuation. What decides the score is science finding the live fragments in the 40-odd seconds before they fire, and tactical killing them. The question it asks in practice is closer to Diagnose under a clock than to Endure.

**Since the review changes** (see Fever Ship's), on the same seeds:

- **Doing nothing:** 0 to 2 saved (one on three seeds; none on seed 17, a failure). **Only covering:** 1 to 3, mean 2.0, the shields at 0 before Six launches on four seeds and 17 on the fifth. **Only killing:** 2 to 4, mean 3.4.
- **Covering and killing:** 4 to 5, mean 4.2, with 20 to 120 shield left. **With the cannon twice as often:** 4 to 6, mean 5.0, and **all six saved on one seed** (7), which nothing managed before.
- **Send both:** 4 to 6, mean 4.4, against 4.2 for holding, and over at 190 seconds against 225 to 261.
- **Elite, nothing done:** 0 to 2. **Keeping the checks:** 3 to 4, mean 3.8. **Launching cold:** 4 to 5, mean 4.2. Still neither dominates.

### Still to check, by playing it

- Whether science reaches for fragments on the scan list fast enough. It holds five scan cards by the first launch, and the list starts with the station.
- Whether helm reads live fragments from their motion before science does, and whether that's talk or a shortcut.
- Whether the crew covers at all, given how little it buys, and whether the engineer's call ("this one or the next") ever comes up.
- Whether blue (neutral) fragments read as harmless on the viewscreen, as the grid now never fires on the crew. A briefing line may need to say "they won't fire on you".
- Whether Shuttle One being free makes the first forty seconds dull, or a useful time to scan.
- The station's and a newly launched shuttle's labels overlap at the moment of launch.
- Most fragments arrive outside the viewscreen's frame, so the first the room sees of a wave is on the phones. (The viewscreen's auto-zoom should now make room for them, unless it's turned off. Not yet seen with a wave.)
- Nobody has watched a scan of a live fragment's tactical system on a phone: it has been run in the game, both forms, built with dev tools, with four crew pages joined and nobody playing. The briefing, the objective "Protect the shuttles", the station to port, Shuttle One and Two launching down different lanes, the fragments, the targets on tactical's and science's lists, Extend Shields in the engineer's hand, and the elite question at 105 seconds all reach their screens.

---

## 7. Quiet Running

| | |
|---|---|
| **Question** | Reach |
| **Class / id** | `QuietRunningEncounter extends Encounter` / `quietRunning` |
| **Request** | Keeper, Ketch Relay: parts run. "The Wardens have a cordon round my relay and I'm down to one good coupler. You've got the spare. Come in quiet. They watch for power, not for ships." |
| **Objective** | `{ type: 'reach', subject: 'Ketch Relay' }` |
| **Target length** | 3 minutes |
| **Pool** | Sector 1, not the first two layers |

### The idea

A ring of pickets surrounds the relay. They're not hostile. They watch for power, and their sensors breathe: low, middle, high, middle, ten seconds each. On high they see any ship in sight; lower, they let some power past. So a gap can only be crossed while both its pickets are off high, and the crossing is as long as their cycles are in step. One gap facing the crew is in step; the rest fall as they fall. Science reads pickets to find two that breathe together and calls the moment they come down. The engineer takes power away from people who want it. Helm flies the crossing inside the window. If they're seen, it's a run, and the relay pays half.

This is the redesign (see "Redesigned" under "As built"). The first version's distance-based allowance is gone.

### Factions

```ts
factions = [
    { id: 'wardens', relations: { [playerFactionId]: RelationshipType.Neutral } },
    { id: 'keepers', relations: { [playerFactionId]: RelationshipType.Friendly } },
];
```

Being seen is `setRelationship('wardens', playerFactionId, RelationshipType.Hostile)`.

### New engine pieces

**Groundwork I, J, K and L** (`reach`).

**Two ship designs.** `picket`: appearance `wedge-destroyer`, the `fighter`'s hull and decks with two weapon slots and `laserCannon` added, `fleeThreshold: 0`, skill 0.7. `relay`: inert, appearance `ring-vessel`, hull of 30 bare.

**An engineer card, `runQuiet`.** Targets a system. Cost 1. "This system runs 2 power lower. Play it again to bring it back." It puts a `runningQuiet` effect on the system, with no time limit, which takes 2 power while it's there. Played on a system that has it, it removes it. The encounter keeps one in the engineer's hand.

**The `flare` card made real.** It exists, costs 2, and logs a line. It now puts `flareBurning` on its ship's tactical tile for 8 seconds. The encounter keeps one in tactical's hand until it has been used once (see rule 5).

### How a picket sees

The ship's **signature** is the sum of its six systems' power: 18 as it arrives, 2 less for each system running quiet, and 6 with all of them. Nothing displays it. The engineer can add it up.

Every `watchIntervalMs` (500), for each player ship: if it's within `sightRange` (16) of any picket, **the two pickets nearest it** watch it, and it's seen if its signature is more than either one allows with its sensors where they are:

| Sensors | Allows a signature up to |
|---|---|
| Low (1) | 14: helm, science and tactical lit, the rest quiet |
| Middle (3) | 10: helm and one other lit |
| High (5) | nothing: it sees any ship it's watching |

Each picket's sensors step 1, 3, 5, 3 and round again, one step every `sensorStepMs` (10 seconds), each starting at a random point in the cycle. The encounter mirrors the level onto the picket's science power every tick, so a scan of that picket's science system reads it, and nothing the picket's own engineer does can change what the scan shows. The elite form's defector reads 0 and never sees.

Two pickets watch, not each picket alone, because alone a picket's sight leaves a lane: with six pickets on a ring of 28, a ship flying 2 or 3 units off a gap's middle line toward one picket is out of the other's 16 units, and in the first's for only 21.6 units of flying. That's one picket's 30-second window, every cycle, at any gap, and the pair's timing wouldn't matter. With the two nearest watching, flying nearer one picket only lengthens the crossing.

**The crossing.** Six pickets sit on a ring of radius 28 around the relay, turned by a random angle each time. A gap's middle is 14.5 from the picket either side, and a ship on its middle line is in sight from 32 units out from the relay to 16.5: 15.5 units of flying, the shortest crossing there is. From a point a unit outside sight that's 16.5 seconds with helm at full power (1 unit a second) and 22 with helm running quiet (Slow and Steady, 0.75). Inside 16.5 units of the relay nobody sees anything.

**The window.** A picket is off high for 30 seconds in every 40, so a gap whose two pickets' cycles are `d` seconds apart is open for `30 - d` seconds of every 40, and shut for the rest. At `populate`, after the random phases, the encounter picks one gap on the crew's side (its middle within `facingArc`, 75 degrees, of the line from the relay to where the crew starts: two or three gaps qualify), at random, and moves its second picket's cycle to within `inStepMs` (4 seconds) of the first's. The others fall as they fall:

| Pickets' cycles apart | Window | All dark (22 s) | Helm lit (16.5 s) |
|---|---|---|---|
| 0 to 4 s (the in-step gap) | 26 to 30 s | fits, 4 to 8 s to spare | fits, 9.5 to 13.5 to spare |
| 4 to 8 s | 22 to 26 s | only just | fits |
| 8 to 13.5 s ("tight") | 16.5 to 22 s | no | fits, 0 to 5.5 to spare |
| over 13.5 s | under 16.5 s | no | no, without the flare |

**The flare.** While one burns (8 seconds) no picket sees anything. When it goes out every picket is on high for `alertMs` (20 seconds), seeing anything it watches, so a ship still in sight then is seen. So a flare only helps at the end of a crossing: it carries a ship with helm lit through its last 8 units. Two launched back to back burn for 16 seconds, which is a whole crossing at full power: so tactical is given one.

### Ships and timeline

The relay ("Ketch Relay") is 70 units ahead. The pickets ("Warden Picket One" to "Six") are on their ring around it, each with `defend-position` on its own position, radius 30. Nothing can see the crew until it's within 44 units of the relay.

The keeper can hold the relay's door for `windowMs` (180 seconds), and says so at the start, with a minute left, and with 20 seconds left.

### Rules

1. **Success** when a player ship is within `arrivalRadius` (3) of the relay. Unseen, it's `complete('success')`. **Seen, it's worth half:** `complete('success', seenScore)`, `seenScore` 0.5.
2. **Failure** when the window closes. If they were never seen, the pickets are still neutral.
3. **Seen** (see "How a picket sees"): the Wardens turn hostile, every picket is given `search-and-destroy` (groundwork J), and the picket that saw them says so. The window doesn't change. On arrival, every picket stands down.
4. **Firing on a picket** is being seen, at once (`hitReceived`, with the crew as its source).
5. **A flare:** while one burns, no picket sees anything. When it goes out, every picket's sensors go to 5 for `alertMs` (20 seconds), then pick up their cycle. Tactical is given one, and not another once it's used. One bought from a shop still works.
6. **One gap facing the crew is in step** (normal form only). Which, is random.

### What each station has

| Station | Sees | Does |
|---|---|---|
| Science | One picket's science power at a time: 1, 3 or 5, stepping every ten seconds | Reads pickets to find two whose cycles are together: watches one until it steps, then the next. Calls the moment both come off high. Still needs 1 power to scan: running quiet, only Passive Scan |
| Engineer | Every system's power. Run Quiet | Adds up the signature. Decides who goes dark and when: helm lit for speed, then science (to go on reading) or tactical (for the flare), not both until the pickets are on low |
| Helm | The flight picture | Gets the ship to the chosen gap out of sight, and crosses its middle line on the call, as fast as its power allows. On 1 power that's `slowAndSteady` and `strafe` and nothing else |
| Tactical | Its weapons, and a flare | Holds fire. Keeps tactical lit for the flare (2 to launch), or gives it up to the engineer |

What running quiet costs each system: helm loses every maneuver that costs 2, so it crosses at 0.75 in place of 1. Science keeps only the basic scan. Tactical can't load anything, or light a flare. The hull's shields absorb 60% in place of 80%, which matters if the crossing goes wrong. The reactor deals every system its cards four times slower. The engineer can still play Run Quiet, and little else.

**Captain's call:** the tight gap in front of us now, with helm lit and a second or two to spare, or the in-step gap a minute's flying round the ring, with time to spare in the gap and less on the door. And whether to keep tactical lit, for a flare that can rescue a crossing that's going wrong.

### Hails

| When | Speaker | Line |
|---|---|---|
| Start | Keeper, Ketch Relay | "They add up all your power. Their sensors breathe: low, middle, high, middle. High sees anything. Middle lets you show ten, low fourteen. Find two breathing together, and go between them as they drop. I can hold the door three minutes." |
| Seen | Warden Picket Three (whichever) | "Contact in the cordon. Unregistered. All pickets, converge." |
| After that | Keeper, Ketch Relay | "They've seen you. Run for it. The door's open." |
| A minute left | Keeper, Ketch Relay | "One minute, then I have to go dark." |
| 20 seconds left | Keeper, Ketch Relay | "Twenty seconds." |
| Success, unseen | Keeper, Ketch Relay | "I didn't see a thing, and neither did they. That's the coupler. Thank you." |
| Success, seen | Keeper, Ketch Relay | "Subtle. Still, that's the coupler. Go on, before they work out where you went." |
| Failure | Keeper, Ketch Relay | "That's my window. Going dark. Don't lead them here." |

The briefing is 235 characters, read in 15.4 seconds; the elite one, with roll-call, in 18.9. The time warnings are urgent.

### Expected talk

> **Science:** "Two just went to three. Four's still on five."
> **Science:** "Four's down. They're two seconds apart. That's our gap."
> **Captain:** "How long?"
> **Science:** "Twenty-eight seconds, from now. Then Two goes up."
> **Engineer:** "Everything dark but helm, that's eight. On middle we can show ten: do you want science or tactical?"
> **Captain:** "Tactical. Keep the flare. Helm, go."

### Elite form

One picket has defected, and will let them past. There are eight pickets on the ring, so a gap's middle is 10.9 units from each side, and in sight from 37.8 units out from the relay to 14.0: a crossing of 23.8 units. That's 24.8 seconds from a holding point with helm lit, and 33 with it quiet. No gap is put in step. The defector's sensors read 0 and never change, and it never sees anything, so each gap beside it is watched by one Warden: open for 30 seconds of every 40. **So beside the defector, helm has to be lit**, with 5 seconds to spare; all dark, it's seen as it leaves sight. Between two Wardens, it takes a pair whose cycles are within 5 seconds of each other. The defector is one of the pickets on the crew's side (within `facingArc` of the straight line in), as one on the far side is too far round to reach in the window.

The defector is in its own faction, neutral to everyone. If the crew is seen, it turns on the Wardens (hostile to them, friendly to the crew), is given `search-and-destroy`, and says: "Picket Five to the unregistered ship. Go. I'll keep them looking at me."

The keeper's opening line gains: "One of them's stopped answering roll-call. I don't know which."

**Legacy (for when legacies are built):** if the crew reached the relay, the defector is at the sector boss, on the crew's side for the last phase. On failure, nothing.

### Tuning

| Constant | Value |
|---|---|
| `relayDistance` / `ringRadius` / pickets | 70 / 28 / 6 (elite: 8) |
| `sightRange` | 16, from the nearest picket; the two nearest watch |
| Allowance (low / middle / high) | 14 / 10 / nothing |
| `sensorStepMs` / `watchIntervalMs` | 10 000 / 500 |
| `inStepMs` / `facingArc` | 4 000 / 75 degrees |
| `windowMs` | 180 000 |
| `arrivalRadius` | 3 |
| `seenScore` | 0.5 |
| Run Quiet cost / power taken | 1 / 2 |
| Flare cost / burn / `alertMs` / how many | 2 / 8 000 ms / 20 000 ms / 1 |

`sensorStepMs` is the nearest thing here to a tell.

### Tests

- The allowance is 14 on low, 10 on middle and nothing on high. Helm and one other system lit is 10; helm and two is 12, past middle and inside low.
- At a gap's middle, with its pickets at each pair of levels, a ship is seen exactly when its signature is past either one's allowance.
- A ship near one picket, out of its neighbour's 16 units, is still seen by that neighbour on high.
- A ship out of every picket's 16 units, inside the ring, isn't seen with everything lit and every picket on high.
- One gap facing the crew has its pickets within `inStepMs` of each other; the elite form has none.
- A picket's scanned science power is its sensor level, and stays so when its own engineer boosts it.
- Seen: Wardens hostile, pickets hunting; reaching the relay is a success worth `seenScore`, and the pickets stand down. Unseen, it's worth 1.
- A hit on a picket from the crew counts as being seen.
- A flare stops every picket seeing for its burn, then puts them all at 5 for the alert. Tactical gets one, and no second.
- The window closing is a failure: no reward, Warp Away offered, and pickets that never saw them are still neutral.
- Run Quiet takes 2 power from a system and gives it back when played again, including on a system already at 1.
- Elite: the defector never sees, a gap beside it has one watcher, it's on the crew's side, and it turns on the Wardens only if the crew is seen.
- Balance: see "Measured".

### Changed from the plan

- **Science reads a sensor level, not a "scan state".** A scan shows a system's power, so that's where the picket's attention is put.
- **Being seen isn't the failure, and neither is being slow by itself.** The window is the one clock, and being seen halves what getting in is worth.
- **The cordon is a ring, not a line**, so there's no way round it.

### Check first

The first version's list, all answered in its "As built":

- **What power does to a maneuver.** I've assumed it only decides which cards can be played. If speed scales with helm power too, running helm quiet costs more than the spec says, which is fine, but the 180 seconds needs checking against it.
- That a system's power can be pushed below what Run Quiet leaves and come back right. `adjustPowerLevel` keeps an underlying value for this. Test it with a boost and Run Quiet together.
- That mirroring the sensor level onto a picket's science power every tick doesn't fight its engineer in a way a scan can see flicker.
- That neutral ships don't shoot and aren't shot at by the AI, and how a neutral ship looks on the crew's screens. Standing Orders ends neutral. Nothing has started that way.
- That nothing else in the game raises a system's power above baseline for long without the engineer choosing it. The reactor hands the engineer `auxPower` cards. Playing one is the engineer's choice, and adds to the signature.
- Whether the engineer can really add up six numbers under pressure, or whether this needs the total shown on their screen. I'd try it without first: saying the numbers aloud is the talk.

### As built

Both forms were built, on `quiet-running`, as the first version specified, except that the pickets carry only a cannon, and its captain's call didn't hold: see "Measured, first version". The first build's notes follow, and still hold except where "Redesigned", after them, says otherwise.

- **Power doesn't change a maneuver's speed** (Check first): `applyMotionCard` leaves that as a TODO. But a maneuver under way stops, the ship slowing to a halt within a second, as soon as helm's power drops below the card's cost (`HelmState.update`). So running helm quiet in the middle of a Zig-zag or Sweep stops the ship where it is. On 1 power helm has Slow and Steady (0.75 a second on average, one card to the relay), Strafe (4 units at most) and Face Target.
- **Run Quiet and a boost together work, either way round, and below nothing** (Check first). `adjustPowerLevel`'s underlying value carries them: Aux Power then Run Quiet on 3 reads 2, and Run Quiet on a system pushed to 1 reads 0 and gives back exactly what it took.
- **Effects were dropped at the end of an encounter without undoing their power**, so a system left running quiet would have stayed 2 down for the rest of the game, and an Aux Power running at warp left its system 1 up for good. Fixed for every effect: each system's power goes back to what its reactor cards give it when an encounter ends, and on a station's full repair (`SystemState.clearEffects`). A reactor card damaged for good still costs its system a level, now as a visible Reduced Power. (Since then, critically damaged cards are stabilised when an encounter ends, like damaged ones, so no reactor card stays damaged into the next encounter.)
- **The mirror doesn't flicker** (Check first). The encounter sets each picket's science power to its sensor level on every campaign tick, which runs after the ships in the same game tick, so the state the phones are sent never shows the picket's own value. Power pushed past either end of its range takes more than one step to show, so it steps until it does. Tested with Aux Power, a level 3 Divert All Power gain and Reduced Power 5 on a picket's science, read through the crew's own scan.
- **Neutral pickets sit still and hold fire** (Check first): a crew 6 units from the relay, inside every picket's reach, was untouched for a minute and no picket moved a unit. Nothing else in the game raises the crew's power unasked (Check first): Aux Power is the engineer's to play, and the crew's own scans only change their target's power.
- **The pickets carry two cannons in one slot, not the fighter's torpedo, Low Yield and Full Spread with a cannon added.** As specified, being seen killed the crew in 23 of 27 played-out runs where it happened, as six pickets with Full Spread torpedoes converged; and the fighter's torpedo modifiers can't go on a cannon. With only a cannon, being seen is the run the spec meant: a crew at full power is seen 45 to 52 units out and reaches the relay every time, with 45 to 120 of its shield left. A crew seen with its hull running quiet (shields absorbing 60%) was destroyed in 4 of 14 such runs.
- **The sensor cycle is 1, 3, 5, 3 and round again**, 40 seconds, each picket starting at a random point in it, to the millisecond, so no two step together. The spec's "1, 3, 5, 3, 1" read as five steps would have held 1 for twenty seconds.
- **Both of a gap's pickets are at 1 together only if their cycles are within ten seconds of each other**, so about half the gaps never get that at all. On four seeds of five the gap nearest the straight line in never did in three minutes. Some gap always does, at least four times, but going round the ring to it means flying outside everyone's sight, which is over 50 units from the relay.
- **Being seen** sets the Wardens hostile, gives every picket `search-and-destroy`, and is urgent: the picket's line cuts the briefing short. The keeper's line follows, queued. **Reaching the relay has every picket stand down** (`standDown`, groundwork J), "before they work out where you went", so a crew that made it under fire isn't shot while it warps away. The door closing does nothing to the pickets: if they're hunting, they hunt on.
- **Firing on the elite defector isn't being seen.** It isn't a Warden.
- **The flare**: each one launched is counted from its effect's start time, so one launched while another burns counts and restarts the burn. After the second, `stopKeeping` takes it from tactical's hand. A flare tactical bought from a shop still works, as many times as it has them. When the last one burning goes out, every picket's sensors are 5 for `alertMs`, and their cycles carry on underneath, so they come back wherever they'd have been.
- **Run Quiet and the flare are in the shops** (engineer's and tactical's), as Transfer Power and Extend Shields are, where they do nothing outside this encounter.
- **Pickets are spawned one at a time, in order round the ring.** Target lists show ships in the order they were spawned, and in the elite form a defector spawned in its own batch came last on every list, which gave it away.
- **The relay's speaker is "Ketch Relay"**, as stations speak by their names elsewhere ("Corrie Deep Station", "Halden Ring"). The request is from "Keeper, Ketch Relay". The pickets are "Warden Picket One" to "Six" (elite "Eight"), which is also how they speak; the defector says "Picket Five to the unregistered ship." with its own number.
- **The designs**: `picket` is the fighter's hull, reactor (`reactorCards(2, 'reactorPowerTactical')`, so tactical 3), helm, science and engineer, with tactical two cannons in one slot, `wedge-destroyer`, `fleeThreshold: 0`, skill 0.7 from the encounter. `relay` is `inertTemplate('ring-vessel', 30 bare)`, in a faction of its own, friendly to the crew.
- **`Encounter.test.ts`'s standalone check** expects something hostile at the start of every request; this has nothing hostile until the crew is seen, so it checks for something there instead, as Last Shuttle Out does.

**Redesigned (2026-11-13).** The first version didn't ask its question (see "Measured, first version"): with every system but helm running quiet, the ship was never seen on any reading, so science's readings were worth nothing, waiting was never better than going, and the engineer's choice was "everything off". There were three faults under that. Going dark cost nothing while nobody was shooting. The sensors' timing didn't matter, because the darkest setting beat their worst reading. And being seen cost nothing that lasted, as shields are restored for the next encounter, so a crew that ran for it at full power usually got in and lost nothing. So:

- **The distance term is gone.** A picket on high sees anything it's watching, so nothing gets past high, and a crossing is a window between two pickets' highs. Middle allows 10 and low 14, so going dark is still a choice: helm lit for speed, then science or tactical.
- **`sightRange` is 16** (was 24), and **the two pickets nearest a ship watch it**, not each picket alone. The design as given had each picket see alone, which leaves a lane past every gap: a ship 2 or 3 units off the middle line toward one picket is out of the other's 16 units, and in the first's for 21.6 units, inside one picket's 30-second window, every cycle. Worked through, a lane like that always exists when one picket alone sees, and is at most 1.4 times the middle line's crossing, so no choice of sight range closes it while keeping a dark crossing inside the in-step window. With the two nearest watching, the gap's middle line is the shortest crossing and needs both pickets down.
- **One gap facing the crew is put in step** (`inStepMs`, `facingArc`), so there's always a good one, and it's science's to find.
- **Being seen halves the reward** (`seenScore`).
- **Tactical is given one flare, not two.** A flare launched while one burns restarts the burn, so two back to back blind every picket for 16 seconds, which is the whole crossing at full power: measured, a crew that did that, reading nothing, got in unseen on every seed. With one, it's the last 8 units.
- **The elite defector is placed on the crew's side.** Placed anywhere, it was 124 and 139 degrees round on two seeds of five, and a crew that had found it couldn't fly round to it and cross before the door closed.
- **The briefing** says the rule with its numbers, in 15.4 seconds.

### Measured

From `QuietRunningEncounter.balance.test.ts` (`npm run test:balance`), seeds 3, 7, 11, 13 and 17, each plan and seed its own run. The crew is a script, and better than any crew: science watches every picket at once and knows each one's cycle once it has seen it go to high, so it has chosen its gap 22 to 39 seconds in; helm flies at exactly 1 unit a second (0.75 with helm quiet), half a second at a time, out of everyone's sight round the ring to the chosen gap's middle line, holds a unit outside sight, and goes when both pickets are off high with time to cross and a second to spare. It runs helm quiet only for the crossing, and the engineer brings everything back the moment the crew is seen.

**Findings first.**

- **The cheapest unseen win is the one the design meant**: science finds the in-step gap, the engineer takes everything but helm down (or helm too), and helm crosses on the call. Unseen on every seed, all dark and helm lit. Nothing cheaper wins every time: every plan that reads nothing is seen on every seed, and a crew 4 seconds late into a gap is seen on every seed.
- **The captain's call holds in shape, but for a perfect crew going round costs little and the door doesn't bind.** Through a tight gap (cycles 12 seconds apart, an 18-second window) with helm lit, the script gets in unseen every time, with 1.5 seconds of window to spare; all dark there it's seen every time. Through the in-step gap it has 4 to 13.5 seconds to spare. But the in-step gap was 16 to 65 degrees round, and the script got in at 103 to 138 seconds, with 42 seconds of the door left at worst. What a crew that reads one picket at a time takes to find the gap is what decides whether the door binds, and only playing it will say.
- **The flare is too good.** With helm and tactical lit (10), a crew that goes into the worst gap facing it (cycles 10 to 18 seconds apart, windows of 12 to 20 seconds) as both come down, and launches the flare as the first goes back up, gets in unseen on every seed. The flare covers 8 seconds of a 16.5-second crossing, and the worst gap is open for 10, so it opens every gap in front of the crew, and the tight-or-round call has a third answer that's always right while the flare is unused. A real crew's margin is the window less 8.5 seconds, 1.5 seconds at the worst gap. One flare bought from a shop as well gives the 16-second chain, which got in unseen at full power reading nothing. Whether to drop the given flare, let only one burn at a time, or have a flare in the cordon count as being seen for the score, is the designer's.

The runs:

| Plan | Seen | Outcome | In at (s) | Least shield |
|---|---|---|---|---|
| Nothing (both forms) | never | door closes at 180 | | 120 |
| Full power, straight in | every seed, 26 to 34 s in, 36 to 44 from the relay | in, half, every seed | 67 | 30 to 120 |
| Helm lit, rest dark, straight in, no reading | every seed, 27 to 39 s in | in, half, every seed | 67 | 75 to 120 |
| All dark, straight in, no reading | every seed, 35 to 67 s in | in, half, on 3; destroyed on 2 (7, 17), its hull quiet when seen | 89 | 0 to 120 |
| All dark, in-step gap, timed | never | in, full, every seed | 108 to 138 | 120 |
| Helm lit, in-step gap, timed | never | in, full, every seed | 103 to 132 | 120 |
| All dark, in-step gap, 4 s short | every seed, as it leaves sight | in, half | 119 to 146 | 120 |
| Helm lit, tight gap (18 s window), timed | never | in, full, every seed | 103 to 120 | 120 |
| Helm lit, tight gap, 4 s short | every seed | in, half | 109 to 125 | 120 |
| All dark, tight gap, as they drop | every seed | in, half | 108 to 124 | 120 |
| Helm and tactical lit, worst gap facing, flare | never | in, full, every seed | 91 to 117 | 120 |
| Full power, two flares (one bought), no reading | never | in, full, every seed | 70 to 87 | 120 |
| Elite: full power, straight in | every seed | in, half, on 4; destroyed on 1 (3) | 67 | 0 to 120 |
| Elite: helm lit, beside the defector, timed | never | in, full, every seed | 83 to 125 | 120 |
| Elite: all dark, beside the defector | every seed, as it leaves sight | in, half | 90 to 132 | 120 |
| Elite: helm lit, best pair of Wardens facing | never | in, full, on 3 (pairs 0.9 to 2.8 s apart); door closed on 2 (best pairs 11 and 15.6 s apart) | 116 to 152 | 120 |

So in the elite form, finding the defector is the way through: every time with helm lit. A pair of Wardens in step is a way through on some seeds only, and running dark is no way through at all.

Being seen is now properly worse than getting through unseen: half the reward, and a crew seen with its hull running quiet was destroyed on two seeds of five even with the engineer bringing everything back at once.

### Measured, first version

The first version's findings, kept for the record: these were what the redesign answered. From the same file and seeds, before the redesign. The crew is a script: helm steers at 1 unit a second (0.75 with helm quiet) half a second at a time, straight at the relay, or to the middle line of the gap nearest the straight line in, outside everyone's sight, and then in along it. Run Quiet is played on the systems named at the start. Science is perfect: a plan that waits reads both of the gap's pickets at once. So these say what each plan comes to, not whether a crew can carry it out.

- **Doing nothing:** a failure at 180 seconds, never seen, untouched, on every seed, both forms.
- **Full power, straight at the relay:** seen on every seed, 45 to 52 units out, at 18 to 25 seconds. Reaches the relay at 67 seconds every time, with 75 to 120 of its shield left.
- **Full power through a gap's middle:** seen 43 to 44 units out, success at 70 to 82 seconds, every time.
- **Everything but helm running quiet (signature 8), through a gap's middle:** **never seen, on any seed, success at 70 to 82 seconds.** The least the pickets allow on a gap's middle line is `6 + 14 / 2 + (3 - 5) * 2 = 9`, at 14 units from a picket at 5, so 8 is never seen there, whatever their sensors are doing. Flown straight at the relay instead, the line passes nearer a picket, and it's seen on four seeds of five; destroyed on one, as its hull was running quiet.
- **All six quiet (signature 6), through a gap's middle:** never seen, success at 93 to 109 seconds.
- **Three quiet (tactical, science, hull), waiting outside for both neighbours at 3 or lower:** seen on every seed, as a sensor rises while the ship is in the gap and the script doesn't answer it. Destroyed on two seeds, succeeded on three.
- **One quiet, waiting for both neighbours at 1:** the nearest gap never got there on four seeds, so the door closed on them unseen. On the fifth it went in, was seen, and made it.
- **Flares, launched on entering sight and again as the first goes out:** seen on every seed once the second goes out and the sensors flare, about 28 units from the relay, and in every time.
- **Elite, everything but helm quiet through a gap's middle:** seen on three seeds of five (the least allowed is 7.4 there), in every time. **All six quiet:** never seen, success at 90 to 101 seconds. Through the defector's place at full power: seen 29 to 48 units out, destroyed on two seeds, as the script flies on to its holding point before turning in.

So **the captain's call doesn't hold.** "Go now through a gap that needs five dark, or wait for one that needs three" assumes five dark costs something. It costs nothing while nobody is shooting: science has nothing it needs to scan, tactical nothing it needs to load, and helm can keep its 3. A crew that takes every system but helm down and flies a gap's middle line gets through every time, without science reading anything, with 100 seconds of the window to spare; in the elite form, all six and Slow and Steady do the same. Waiting for the sensors is never better than that, and the window never comes close to closing on a crew that moves. What science picks is worth nothing; what the engineer takes down and the line helm holds are the whole of it. Whether to retune (an allowance whose floor is below what six systems at 1 show, a reason to want power during the crossing, such as a sensor sweep that has to be answered) or redesign is the designer's.

**Since the review changes** (see Fever Ship's), on the same seeds, the call still doesn't hold: everything but helm quiet through a gap's middle is never seen, and succeeds at 68 to 79 seconds every time. What moved:

- **Full power, straight at the relay, no longer always gets there:** seen 41 to 51 units out, at 19 to 29 seconds, and destroyed on one seed (7) at 66 seconds; the others arrive at 67 seconds with 10 to 120 shield. **Through a gap's middle at full power:** in every time, at 68 to 79 seconds, with 30 to 120 shield.
- **Everything but helm quiet, straight at the relay:** seen on every seed, destroyed on one. **All six quiet, straight at the relay:** never seen, now on every seed. **All six through a gap's middle:** never seen, 90 to 106 seconds.
- **Three quiet, waiting for threes:** seen on every seed, destroyed on one, where it was two. **One quiet, waiting for ones:** in on two seeds, where it was one.
- **Flares:** in every time; seen about 28 units out on four seeds, and 44 on the fifth.
- **Elite, everything but helm quiet through a gap's middle:** seen on three seeds, and **destroyed on one** (17), where before it got in every time. **All six:** never seen, 90 to 101 seconds. **Through the defector's place at full power:** destroyed on four seeds, where it was two; with three quiet, on three.

### Still to check, by playing it

- **How long science takes to find the in-step gap**, reading one picket at a time, each switch a scan card. That's what decides whether the door binds on a crew that goes round, and so whether the captain's call has two sides for a real crew. The script knew every cycle by 39 seconds.
- Whether a crew works out from the briefing that "two breathing together" means watching each picket step, and that the call to go is "both just came down".
- How much entry error a crew has: the in-step gap allows 4 to 13.5 seconds, a tight one 1.5 or less. Whether the tight gap is ever taken, and how often it goes wrong.
- Whether the flare is used as a rescue or as a way through any gap, and whether that's wanted (see "Measured").
- Whether the engineer adds up six numbers, or needs the total shown.
- Whether helm holds a gap's middle line with Slow and Steady: off the line the crossing is longer, and the window doesn't stretch.
- **Nobody sees the cordon at the start.** The relay is 70 units ahead, outside the viewscreen's usual frame and outside helm's view at its furthest zoom. (The viewscreen's auto-zoom now shows all of it from the start, unless it's turned off. Helm still can't see it.) The pickets are on tactical's and science's target lists, in order round the ring.
- How neutral pickets look on the viewscreen and helm's view, and how they look once hostile. The redesign was run in the game, both forms, built with dev tools, with four crew pages joined and nobody playing: the new briefing fits the viewscreen's hail box in four lines (five in the elite form, with roll-call) and reads in full; the objective, Run Quiet in the engineer's hand, the flare in tactical's, and the pickets on tactical's and science's target lists in order round the ring (six, or eight) all reach their screens. Nothing in the cordon came into any view, as the ship didn't move.
- Whether being seen in the elite form, with the defector turning, reads as help or as one more ship in the fight.

---

## 8. The Gate That Never Closed

| | |
|---|---|
| **Questions** | Diagnose, then Coordinate, then Endure |
| **Class / id** | `QuarantineGateEncounter extends Encounter` / `quarantineGate` |
| **Request** | The Shallows: the quarantine gate. "Thirty years shut, over an outbreak nobody remembers. The relay keepers can lift it for good, if somebody gets them to the door." |
| **Objective** | `{ type: 'disable', subject: 'the Quarantine Gate' }`, then `{ type: 'protect', subject: 'the keepers\' boat' }` |
| **Target length** | 5 to 6 minutes |
| **Pool** | Sector 1's boss. Replaces `bossA` in `sectorThemes.ts` |

It has no elite form, and can't be failed except by losing the ship. It uses nothing the sector hasn't already taught: reading a shield through a scan (Toll Collectors), taking shields down and then stopping (Standing Orders), a clue only the engineer sees (Standing Orders), and covering something that flies its own course (Slow Boat).

### Factions

```ts
factions = [
    hostileToPlayer('gate'),
    { id: 'keepers', relations: { [playerFactionId]: RelationshipType.Friendly, gate: RelationshipType.Hostile } },
];
```

### New engine pieces

**Groundwork J and L** (`setObjective`).

**A ship design, `gatePylon`.** The customs platform again, with a shape of its own: appearance `outrigger-pod-cruiser`, helm of nothing but `faceTarget`, 6 emitters and 60 bare for 90 shield over a hull of 66, hull at full power, tactical `laserCannon` × 2 and `fusionTorpedo` × 2 in one slot, `fleeThreshold: 0`, skill 0.5. Its hull deck has no tuning cards, as the gate sets its tuning.

**A ship design, `keeperBoat`.** Appearance `trimaran-cutter`. *Marrow*'s hull: 5 emitters at full hull power, 75 shield, and almost nothing under it. Helm `slowAndSteady` × 4. `priorities: { tactical: 0 }`. `fleeThreshold: 0`. Skill 1.

**A status effect, `gatePulse`.** 4 seconds, does nothing. It's there to be seen by the engineer.

**Four key cards**, one per station, as every card belongs to one system: `shutdownKeyHelm`, `shutdownKeyScience`, `shutdownKeyTactical`, `shutdownKeyEngineer`. No target. Cost 4. "Turn your key. It stays turned for 5 seconds." Each puts a `keyTurned` effect, lasting `keyWindowMs`, on its own system's tile. All four are called "Shutdown Key" on the card.

### Ships

Four pylons at the corners of a square 24 units on a side, its centre 30 units ahead: "Pylon One" to "Pylon Four". Each has `defend-position` on its own position, radius 30. One, picked at random, is the **master**.

Each carries torpedoes so that it can't be shelled from outside its own reach, and the square is small enough that anywhere near one pylon is in range of two more.

### Phase 1: find the master

The master changes its shield tuning, between energy and torpedo, every 9 to 15 seconds. Each of the other three copies it `copyDelayMs` (3 seconds) later. The encounter sets each pylon's tuning every tick, so nothing its own hull cards do can change it.

Each time the master changes, a `gatePulse` lands on one crew system of each player ship.

| Part | Who has it | How |
|---|---|---|
| **When the master changed** | Engineer | The pulse, the moment it lands |
| **When this pylon changed** | Science and tactical | The scanned pylon's shield tuning. One pylon at a time |

A pylon that changes on the pulse is the master. One that changes three seconds after is a copy. Checking a pylon takes one change, so about twelve seconds each, and the master could be the last one checked.

Then the crew has to act on it: **take the master's shields down.** That's 90 shield, tuned against one weapon type or the other at every moment, so science calls the tuning and tactical loads the other type, as with the *Assize*.

- **The master's shields reach 0:** phase 2.
- **A copy's shields reach 0:** the gate reseats it. Five seconds later its shields are full again, and the gate says so. The crew has spent its own shields finding out.
- **The master is destroyed** (it has 60 hull under its shields, so two or three hits too many): the gate promotes one of the others, at random. Phase 1 starts again with one pylon fewer, and the keepers say so.
- **The last pylon is destroyed:** the gate is open, and can't be closed or kept open by anybody. `complete('success', 0.5)`.

### Phase 2: four keys

The keepers put a key in each station's hand (`keepInHand` for each role). The gate accepts them when **all four of one ship's crew systems have `keyTurned` at once**, and that ship is within `keyRange` (8) of the master.

- A key costs 4. Every station has 3. So each needs a boost from the engineer, the engineer included, and an `auxPower` lasts 30 seconds and arrives one card at a time. Getting four systems to 4 at once is a countdown the engineer runs aloud.
- Eight units from the master is inside every weapon it has, and two other pylons'.
- If the keys lapse without all four: the gate says "SEQUENCE INCOMPLETE", once per attempt. Keys come back to hand as they're played, so the crew tries again.
- If all four are turned out of range: "NO HANDSHAKE."
- The master's shields stay down. It still has to survive.

**All four, in range:** phase 3.

### Phase 3: hold the door

The keys are taken back. The objective changes to protecting the keepers' boat. The engineer is kept supplied with Extend Shields. The master stands down (`standDown()`), and the other pylons don't.

- "Keeper Boat *Tally*" arrives 30 units from the master, on the side away from the other pylons, and flies to it.
- From the handshake on, each pylon that's still fighting launches a `drone` every `droneIntervalMs` (20 seconds), up to `maxDrones` (4) at once. They hunt, preferring the boat.
- When *Tally* is within 2 units of the master, the keepers say they've docked, and `boardingMs` (90 seconds) starts.
- **If *Tally* is destroyed**, another launches 10 seconds later, and the 90 seconds start again when it docks. There's no limit, and each one costs the crew another approach under fire.
- **When the 90 seconds are up:** every pylon stands down, the drones leave, and `complete('success')`.

### What each station has

| Station | Phase 1 | Phase 2 | Phase 3 |
|---|---|---|---|
| Engineer | Sees the pulse. Calls it | Boosts four systems in turn and calls the count | Extend Shields over *Tally* |
| Science | Scans a pylon. Says whether it changed on the call or after | Its key | Calls which drone is on a run |
| Tactical | Sees the same tuning. Loads the type the master isn't tuned against. Stops at 0 | Its key. Doesn't hit the master | Drones |
| Helm | Keeps to the edge of the square while they work it out | Its key, from inside 8 units | Stays inside 4 units of *Tally* |

**Captain's calls:** which pylon to spend the ship's shields on, when the evidence is one reading. "On my mark" for the keys. And in the last phase, whether to take *Tally*'s hits or shoot what's making them.

### Hails

| When | Speaker | Line |
|---|---|---|
| Start | Keeper Team | "Four pylons, one master. The other three copy its shield setting a moment late. Find the one that changes first and take its shields down. Only its shields. We need it working." |
| After that | Quarantine Gate | "QUARANTINE IN EFFECT. DAY TEN THOUSAND NINE HUNDRED AND FIFTY-EIGHT. TURN BACK." |
| A copy's shields down | Quarantine Gate | "PYLON TWO RESEATED." |
| After that | Keeper Team | "Wrong one. It's put its shields back." |
| The master destroyed | Keeper Team | "That was the master! It'll pick another. Start again, and go easier." |
| The master's shields down | Keeper Team | "That's the master. Keys are on your consoles, one each. All four inside five seconds, and get close. It can't hear you past eight units." |
| Keys lapse | Quarantine Gate | "SEQUENCE INCOMPLETE." |
| Keys out of range | Quarantine Gate | "NO HANDSHAKE." |
| Keys accepted | Quarantine Gate | "INSPECTION OVERRIDE ACCEPTED. DEFENCES TO AUTOMATIC." |
| After that | Keeper Team | "We're in the door. Boat's launching. Ninety seconds once we dock. Keep them off us." |
| Docked | Keeper Boat *Tally* | "Docked. Ninety seconds." |
| Halfway | Keeper Boat *Tally* | "Halfway." |
| *Tally*'s shields at half, and a quarter | Keeper Boat *Tally* | "Shields at half." / "Shields nearly gone." |
| *Tally* destroyed | Keeper Team | "We've lost the boat. Second crew's launching." |
| Success | Quarantine Gate | "QUARANTINE LIFTED. DAY ONE." |
| After that | Keeper Team | "It's open. Thirty years, and it's open, and it'll stay open. Go and tell them." |
| The last pylon destroyed | Keeper Team | "Well. It's open. It won't ever close again, which isn't what we came for. But it's open." |

The gate's lines are urgent.

### Expected talk

> **Engineer:** "Pulse! On tactical."
> **Science:** "Three hasn't changed. Now it has. That's late. Three's a copy."
> **Captain:** "Two down. Science, take Four."
> **Engineer:** "Pulse."
> **Tactical:** "Four changed. Same moment. It's on torpedo."
> **Captain:** "Four's the master. Lasers, then. Helm, take us in."

> **Engineer:** "Helm's at four. Science at four. Tactical, you're next, and then me. You've got about ten seconds once I say."
> **Helm:** "Seven units. I can hold this for one pass."
> **Captain:** "Keys on my mark. Engineer?"
> **Engineer:** "I'm at four. Go."
> **Captain:** "Mark."

### Legacies

For when legacies are built. This is the list the boss reads, in one place:

| From | If | Then |
|---|---|---|
| Toll Collectors | Success | Local 12's spare emitters: the crew's shields are restored once, at the start of phase 3 |
| Slow Boat | The stores were handed over | Two Stranded harriers fight for the keepers in phase 3 |
| Slow Boat | Refused, and *Marrow* made it | *Marrow* is there: the crew's repair capacity is refilled at the start of phase 3 |
| Standing Orders | Success | Tessaly Yard's tender: the same, at the start of phase 2 |
| Fever Ship | Success | *Ostler*'s crew name one copy at the start |
| Dead Weight | Success | Halden's water tenders: repair capacity refilled once |
| Last Shuttle Out | Four or more saved | Corrie's tender: the same |
| Quiet Running | Reached the relay | The defector fights for the keepers in phase 3 |

### Tuning

| Constant | Value |
|---|---|
| Square side / distance to its centre | 24 / 30 |
| Pylon shield / hull | 90 / 66 |
| `modeIntervalMs` | 9 000 to 15 000 |
| `copyDelayMs` | 3 000 |
| `reseatDelayMs` | 5 000 |
| Key cost / `keyWindowMs` / `keyRange` | 4 / 5 000 / 8 |
| `boardingMs` | 90 000 |
| `droneIntervalMs` / `maxDrones` | 22 000 (was 20 000: see below) / 4 |
| `secondBoatDelayMs` | 10 000 |
| Pylon skill | 0.5 |

`copyDelayMs` is a tell, and the one that matters most at a fast clock: at 1.4× it's about two real seconds.

### Tests

- The master's tuning changes within the stated interval, and each copy's follows by the delay. A pulse lands on each player ship at each change.
- A copy's shields at 0 are restored after the delay, and nothing else changes.
- The master's shields at 0: each station has a key, and only then.
- Four keys turned in the window, in range: phase 3. Three keys: nothing, and one line from the gate. Four out of range: nothing, and the other line.
- A key comes back to hand when played, and all four are gone in phase 3.
- The objective changes at the handshake.
- The master stops firing in phase 3, and the others don't.
- *Tally* docks, and 90 seconds later it's a success: every pylon stood down, drones gone, the boss reward paid.
- *Tally* destroyed: another arrives, and the count starts again.
- The master destroyed: another pylon becomes master, and its shields have to come down in turn.
- All four destroyed: success at half the reward.
- With the real AI: a pylon turns, stays put and fires, as the platform's test checks.
- Balance: how much of the crew's 120 shield a careful crew has left at the start of each phase. If it's none by phase 3, the pylons need fewer torpedoes.

### Changed from the plan

- **Tactical doesn't see the delay alone.** The scanned hull goes to science and tactical alike. The seat that has something nobody else does is the engineer, with the pulse. So it's engineer and science, and tactical is the one who uses the answer.
- **Phase 1 ends in an action**, taking the master's shields down, because working something out doesn't change anything the game can see.
- **"In the master's arc" is "close to it".** The pylon turns to face whatever it's shooting at, so its arc is wherever the ship is.

### Check first

- **Whether a crew survives it.** Four pylons with torpedoes, 120 shield that doesn't recharge, three phases. Nothing in the first three encounters asks this much. The balance test above is the first thing to write.
- That setting a pylon's tuning every tick reads steadily through a scan. An emitter card played from its hull sets `shieldReinforced` and clears the other tunings until the next tick puts it back. If that shows as a flicker, give the pylon no hull power from its reactor, so its hull never draws, and raise its hull power directly.
- That four `auxPower` cards can be got and played inside one card's 30 seconds. The reactor only offers one while the engineer isn't holding one. If it can't be done, the keys cost 4 for three stations and 3 for the engineer.
- That `keepInHand` with four card types across four roles behaves on a second player ship.
- How a boss node is named and labelled when its definition has a request.
- That the viewscreen copes with an objective that changes: it may need to announce it.
- Whether 3 seconds between the pulse and a copy changing is long enough to say aloud and act on. It's the whole of phase 1.

### As built

Built, on `quarantine-gate`, and registered as Sector 1's boss in place of `bossA` (which stays registered, for the dev tools). The three phases and their lines are as specified. What changed, and the Check first list:

- **Phase 2 couldn't be done with Aux Power** (Check first). Aux Power takes itself off every other system of the ship as it's played (`auxPower`'s `apply` in `getEngineSystemEffectDefinition.ts`; the card's own text says so), so it only ever boosts one system, and four keys at 4 at once can't be had however fast the cards come. The fallback (the engineer's key at 3) still needs three at once. **A fifth card, Key Power**, is kept in the engineer's hand alongside the keys: +2 to a system for 10 seconds (+1 at first: see "Since helm power counts" under Measured), cost 1, on any number of systems at once, played again restarting the time. The engineer powers four systems in turn and calls the count; the keys then have to go inside 5 seconds. It's `priority`, so never on sale. The crew's starting engineer deck has nothing else that could do it: two Distribute Powers with hull and reactor swapped into the middle row would, but the crew doesn't own them.
- **The pylons carry two fusion torpedoes in one slot, no cannons, start with nothing in hand, and fire about every 45 seconds.** As specified (2 cannons, 2 torpedoes, one slot, the customs platform's reactor), a pylon that had loaded a cannon held it, and an AI ship never unloads a weapon it can't fire, so beyond 10 units it never fired at all: a crew with only its torpedo, standing off at 15, took no damage in phase 1 on any seed. Up close, a cannon load (four hits in four seconds, about 50 shield) destroyed a careful crew on two seeds of five. Torpedoes alone reach as far as any crew weapon, which is what "can't be shelled from outside its own reach" needs. With the platform's reactor they killed a crew that flew into the square in 28 seconds, so the reactor feeds helm and engineer twice more, and science three times (23 cards, tactical a card about every 15 seconds), and tactical starts with an empty hand, so the first torpedo comes 30 seconds or more after a crew comes in reach. Two weapon slots were tried: with as many slots as weapon cards nothing is left to charge them, and the pylon never fired.
- **The pylon's hull lists its 60 bare cards before its 6 emitters**, so damage that gets through doesn't cost it shield capacity before a reseat. (Since the review, cards are damaged in a random order, so it now does, about one hit in eleven.) Its reactor has three extra hull cards (hull 5), so its hull draws emitters, which set Reinforced and clear the tuning; the gate reasserts the tuning on every campaign tick.
- **The tuning reads steadily through a scan** (Check first). The campaign ticks after the ships in each game tick, so an emitter's Reinforced never reaches a phone. Tested with the real AI for a minute, reading the crew's own `scannedHull.shieldTuning` every tick: it only ever showed the tuning the gate had set. Reinforcement never lasts long enough to count.
- **Keys on a second player ship** (Check first): each ship gets its own five cards, and each ship's keys are counted on their own. Tested with two ships.
- **The boss node** (Check first) is named after the definition, "The Gate That Never Closed", as bosses are, not after who called. `SectorGenerator` now carries a boss definition's request text onto the node too, so science reads it on long range sensors as for any request. Its objective is the definition's, "Disable the Quarantine Gate", where a boss's was always "Defeat the boss".
- **The objective changing** (Check first): the viewscreen's box shows the new label, "Protect the keepers' boat", and nothing else marks it: the keepers' line does. Not seen in the game (see "Still to check").
- **Geometry.** "Anywhere near one pylon is in range of two more" is only true inside the square. Eight units out from the master on the side away from the square, the nearest other pylon is 30 away, out of every weapon's reach; that is also where the boat docks, which is what keeps the docked boat out of the other pylons' torpedoes. A square small enough to make the claim true everywhere (13.5 or less) puts the docked boat inside three pylons' reach. The square stays 24, and the claim is recorded as false.
- **The crew starts out of every pylon's reach** (the near two are 21.6 away), so it can find the master without being shot. Phase 1 has no clock.
- **The last pylon destroyed, whichever it is**, opens the gate for good, at half the reward. The master destroyed in phase 2 takes the keys back; in phase 3 the boat departs, drone launches stop (those out fight on), and the objective goes back to the gate.
- **The mode cycle and its pulse stop once the master's shields are down**, and start again if a new master is picked. The pulse lands on one crew system, picked at random, of each player ship.
- **A copy's shields are put back 5 seconds after they reach 0**, by `restoreShields`, so to their capacity then. "PYLON TWO RESEATED." is the gate's, urgent, and the keepers' "Wrong one" follows.
- **"SEQUENCE INCOMPLETE."** is said when a ship's keys all lapse without four having been turned together; **"NO HANDSHAKE."** once per attempt when four are turned more than 8 units from the master. Four turned out of range that come within range while still turned open the door.
- **The boat** spawns 30 units out on the line from the square's middle through the master, flies `travel-route` to a point 1.5 out, and is docked within 2. Drones prefer it (`prefer: 'tally'`), and are given the preference again when a new boat launches. Drones are the `drone` design, launched beside each fighting pylon, named "Drone One" onwards.
- **Drones launch every 22 seconds, not 20.** Once a weapon that can't make another shot was discarded, rather than sitting spent in its slot, a drone whose torpedo had decayed loaded a fresh one, so drones kept firing, and a careful crew got the boat in on three seeds of five. At 22 seconds it's four again, and a crew that does neither still loses boats on three of the four runs that reach the last phase.
- **Speakers**: "Keeper Team", "Quarantine Gate", "Keeper Boat Tally". The request is from "The Shallows". The briefing isn't urgent; the gate's opening line queues behind it. The gate's other lines, "That's the master", the docking line and the boat-lost line are urgent.
- `Campaign.test.ts`'s `completeEncounter` met every boss by destroying scenario id `boss`; it now plays the gate through, and `SectorGenerator.test.ts` expects a boss's objective and request from its definition.

### Measured

From `QuarantineGateEncounter.balance.test.ts` (`npm run test:balance`), seeds 3, 7, 11, 13 and 17. The crew is a script: helm flies at 1 unit a second, tactical lands a cannon every 8 seconds and a torpedo every minute from 30 seconds in, every one a hit, firing only the type the target isn't tuned against; the master is known at 25 seconds; the keys go 10 seconds after closing to 7 units, with Key Power and the real cards. So these are a ceiling. The crew's 120 shield is given as it stood when each phase began.

Findings from steps 2 and 3 first:

- **The spec's pylons made standing off free.** See "As built": no damage at all to a torpedo-only crew at 15 units; destroyed 2 of 5 at 9 units even fighting the master alone.
- **A torpedo kills through shields that are up.** The crew's hull is 12 cards; at hull power 3 a torpedo puts 8 through, and an unaimed one lands all of it on the hull one time in six. Four torpedoes, one from each pylon, destroyed a crew with 16 shield left.
- **Aux Power is exclusive**, so phase 2 needed Key Power (see "As built").
- **Science can find the master alone**, without the pulse, holding two scan cards: scan one pylon, and when it changes, scan another within 3 seconds; if that one has already changed, the first is a copy. The pulse makes it one card a test.

Then the plans:

- **Doing nothing:** untouched for five minutes on every seed. Losing nothing, getting nowhere.
- **Flying into the middle of the square and shooting the nearest pylon:** destroyed on every seed, at 78 to 80 seconds.
- **Careful (round the square outside everyone's reach, the master from its far side, drones in the last phase):** success on every seed, at 240 to 294 seconds. Shield at phase 2: 15, 90, 60, 75, 75. At phase 3: 15, 90, 15, 75, 75; at the end the same, and hull 1 to 8 of 12. The two worst are the seeds where the master is a far corner, which is the longest way round.
- **The same, worked from inside the square:** destroyed on every seed, at 78 to 83 seconds. Three pylons reach it there.
- **Not finding the master, trying the nearest pylon not yet tried:** destroyed on every seed, after two or three wrong pylons (240 to 372 seconds). No run died after only one wrong guess.
- **Standing off at 15 with only the torpedo:** destroyed on every seed, at 196 to 211 seconds. Patience isn't free.
- **The last phase, covering the boat only (Extend Shields kept up):** the boat lost on two seeds, the crew destroyed on those two, and the crew's shield at 0 at the end on all five.
- **Shooting drones only:** success on every seed, no boat lost, and the crew ends with exactly the shield it had at phase 3.
- **Neither:** one to three boats lost on every seed; destroyed on two.

So: **a careful crew survives**, with between an eighth and three quarters of its shield, and the encounter's first two questions hold (finding the master is decisively worth it, and the keys have to be turned in reach of the master's torpedoes). **Two wrong guesses in phase 1 are fatal on every seed**, which for a boss whose only failure is losing the ship ends the run. **The last captain's call doesn't hold**: taking *Tally*'s hits is never better than shooting the drones. Extend Shields moves every drone hit onto the crew's own shields, and with drones coming every 20 seconds that is all of them, while the scripted crew's cannon keeps the drones off the boat without any. Whether to make covering worth it (fewer, harder drones; the boat's shields weaker; Extend Shields cheaper to drop) or drop the call is the designer's.

**Since the review changes** (see Fever Ship's), on the same seeds:

- **Guessing is no longer fatal on every seed.** Trying the nearest pylon not yet tried, the crew is destroyed on three seeds, at 241 to 284 seconds, and **gets the boat in on two** (11 and 17, at 309 and 319 seconds, with 30 shield and 4 hull).
- **Careful:** success on every seed, at 239 to 298 seconds. Shield at phase 2: 90, 75, 75, 105, 30. At phase 3: 90, 75, 75, 105, 4; at the end the same, and hull 2 to 10 of 12.
- **Straight in:** destroyed at 78 to 79 seconds. **From inside the square:** destroyed on every seed, at 54 to 80 seconds. **Doing nothing:** untouched.
- **Standing off at 15 with only the torpedo:** destroyed on every seed, at 198 to 490 seconds; on one it reached the door first.
- **The last phase, covering only:** the crew's shield at 0 at the end on all five, and destroyed on one seed (17, which began phase 3 with 4 shield), losing three boats. **Drones only:** unchanged, success on every seed. **Neither:** boats lost on every seed, destroyed on two.

So the last call still doesn't hold, and a careful crew still survives. What changed is the cost of guessing: two wrong pylons used to end the run every time, and now it's three seeds in five.

**Since helm power counts** (December 2026), on seeds 1 to 24:

- **Key Power is +2, not +1: a crew could be locked out of the door.** A hit that damages one of the crew's reactor power cards puts Reduced Power on that card's system, and a card damaged a second time is critical, which repairing doesn't bring back. A key costs exactly one level more than a station has, so a station that had lost one couldn't turn its key with Key Power, and with two stations down (seed 5, science and tactical at 2) nothing in the crew's hands could open the door. The gate's only failure is losing the ship, so the crew sat in the master's reach until it was. That was the "guess" plan's refused key on seeds 3 and 29, where the script assumed a station always has 3. At +2 a station down a level still makes 4. The careful crew now gets the boat in on 21 seeds of 24, where it was 18, and the script waits rather than fails while a station can't afford its key (a breached reactor, or two levels lost).
- **A third of the crews that fly into the middle die to the first volley.** All four pylons' first torpedoes land within about two seconds of each other, at 35 to 39 seconds. Three drain the 120 shield, which doesn't recharge, so the fourth gets 8 to 40 through, onto a system picked at random. On the hull or the reactor (a breach) the ship is destroyed: 8 seeds of 24. The rest die to the second volley, at 78 to 79 seconds. That's this spec's own finding, that four torpedoes can kill through shields that are up. The 78 to 80 seconds above came from five seeds that happened to survive the first. Nothing was retuned: the plan dies inside a minute and a half every time, which is what the test now asks.
- **A careful crew is destroyed about one time in five.** 5 seeds of 24 (2, 4, 8, 9 and 21), as retuned for torpedoes' spare charge (below). It was 3 of 24 when first built, every one with the master at a far corner, the longest way round. Working the master at 9 units it takes three or four of its torpedoes before the door, and once one lands on the reactor and costs the hull a level, the shields absorb less and drain faster, and the next gets 12 to 40 through. The test now asks for success on most seeds, not every one. Pylons with 75 shield, not 90, were tried: the careful crew got through on 23 of 24, but guessing then survived two times in three and working the master from inside the square on 3 seeds of 24, which loses the first question. Left at 90.
- **Retuned when fusion torpedoes got a point of charge to spare.** Once weapons used a whole number of charge per shot, a fusion torpedo became 4 charge at 3 a shot, so a loaded one waits a minute for its shot before decay uses it up, not half a minute. A pylon then got off a torpedo it would have lost, and the careful crew's successes over 24 seeds fell from 18 to 16 (guessing stayed at 8). The pylon's reactor gained a science card, so tactical comes round a little less often (a hull card did the same, but put the hull's power above full): 19 of 24 careful crews succeed, 8 of 24 guessing ones, and every crew that flies into the square is destroyed. The balance tests' seeds became 3, 7, 13, 17 and 21, as the old five (with 11) had become kinder than the whole: every careful crew and three guessing ones got through.
- **The last phase is judged on the runs that reach it.** A careful crew destroyed before the door made "drones only" 4 boats of 5. Every run that reached the door, 21 of 24, got the boat in by shooting drones. On 19 of them the crew ended with the shield it had at the door; on seeds 4 and 19 it lost 30. Covering only ended at 0 shield on 20 of the 24, and destroyed the crew on 6.
- **The rest:** doing nothing untouched on all 24. Inside the square and standing off with the torpedo, destroyed on all 24. Guessing, destroyed on 12 of 24.

### Still to check, by playing it

- Whether a real crew finds itself unable to turn a key, and whether "your station's down a level" ever gets said aloud. The script only waits.
- Whether a real crew lands anything like the script's hits. It's a ceiling, and the worst seeds already reach phase 3 with 15 shield and 1 or 2 hull.
- Whether a crew finds the master before guessing. Two wrong guesses kill it.
- **The pulse on the engineer's screen** is a round grey icon of a pulse in a gateway, with a 4-second ring, on one tile, with no name until it's tapped. The game was run (before it had an icon of its own), built with dev tools, with four crew pages and nobody playing: it showed on tactical at 13 seconds and science at 22, nine seconds apart. Whether an engineer notices it and says it in time for science to watch a pylon, and whether 3 seconds is enough to say "pulse" and look (Check first), needs people.
- That run also showed the briefing, then the gate's line, the objective "Disable the Quarantine Gate", and the four pylons on tactical's and science's target lists in order, One to Four. **Pylons Two and Three, 42 units ahead, are outside the viewscreen and helm's view**, where only One and Four show. (The viewscreen's auto-zoom now shows all four, unless it's turned off.) Nobody played, so nothing past phase 1 was seen: the keys and Key Power in hand, the objective changing, the boat, the drones.
- Whether the engineer can run four Key Powers and a count, and whether 10 seconds is right.
- Whether the crew works out that the master's far side is out of the other pylons' reach, or fights it from inside the square, which kills.
