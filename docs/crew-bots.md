# Crew bots

Bots that play all four crew stations, with real decks, through whole encounters, without a browser, a network or anyone watching. They're for trying a change to the cards, enemies or encounters many times over in a minute or two, and for finding things that break.

They live in `packages/engine/src/crewBots/`. The last section is about whether they could play alongside people; none of that is built.

## Running them

```
npm run crew-bots -- --help
npm run crew-bots                                              # every sector 1 encounter, 5 runs each
npm run crew-bots -- --encounter slowBoat,ambush:elite --runs 20
npm run crew-bots -- --deck helm=tag:momentum --deck tactical=cards:laserCannon,laserCannon,fusionTorpedo
npm run crew-bots -- --encounter feverShip --seed 4 --runs 1 --trace   # replay one run, with everything each bot did
npm run crew-bots -- --try-everything --runs 3                 # look for bugs, not balance
```

Runs are spread over up to four worker processes, and take a second or two each. The report is printed, and written to a new folder in `crew-bot-reports/` (which git ignores) as `report.md`, and as `report.json` with every run's results. It says which commit it's from, and what the options were.

- **Seeds**: a run with the same seed, skill, decks and code always goes the same way. A change to anything can send every later moment of a run another way, so compare success rates over many runs, not the same seed before and after.
- **Skill** (0 to 1) sets how long a bot takes to act (half a second to two and a half), how often it misses its moment, and how badly it misjudges what's worth doing. These are the enemy AI's own measures of skill.
- **Decks**: `starting`, `tag:<synergy tag>` (cards a shop could sell that provide or want the tag, up to the 12 a deck can hold, topped up with starting cards), or `cards:` with an exact list. **A bigger deck is also a sturdier station**, as its cards are its health, so compare decks of the same size. The report gives each one's size.
- **Answers** says what the crew replies when it's asked something over comms: the first option, a random one, or nothing. The bots don't understand the question.

## Reading the report

**Encounters**: `success` and `failure` are the encounter's own outcomes. `lost` is the ship destroyed, `timeout` is still undecided after `--max-seconds`. **Likely rate** is the range that the true success rate is probably in: after five runs it's too wide to say anything, and telling 50% from 65% takes about 200. **Score** is how well they went on average, from 0 to 1, with anything but a success as 0. It's the game's own measure, which sets the reward. Some encounters count a poor result as a success and grade it: *Last Shuttle Out* succeeds with one shuttle of six. Look at this as well as the successes. Runs that crashed are left out of the rate and every average. **Damage hostiles took** is from anyone, not just the crew.

**Cards**, for each card in all runs together:

- Drawn, then what became of it: played, spent (as weapon charge or repair capacity), discarded from a full hand, taken by the game, or still held at the end. A card that comes back to the hand can be played more often than it's drawn.
- Shots: a weapon's own. A card that fires several weapons at once doesn't add to them.
- Never playable: copies that weren't once playable for as long as they were held.
- Mostly held because: the commonest reason a card wasn't being played. `damaged`, `unaffordable` (not enough power) and `noTarget` are what they say. `refused` means that when the bot tried it out in its mock-up (see below), the game turned it down on everything, so what it needs wasn't there. That's not the same as the **Refused** column, which counts plays and shots the real game turned down. **`pointless` is the bot's opinion**: the game would have allowed it, but the bot saw no good in it.
- Judged by: how the bots decide to play it, which says how far to trust its row (see below).

**Cards the bots can't use sensibly** lists the ones whose numbers say more about the bots than about the card. **Problems** are errors the engine logged, exceptions, workers that hung or died, and stretches of 90 seconds where nothing happened. Each comes with a run that shows it. **Drawn and never once playable** is worth looking at too, as it can be a card that never works.

## How the bots decide

Each bot looks at its station twice a second, scores everything it could do, picks the best, and does it after a reaction time. It acts through `crewCommands`, as a player's phone does, so it's held to the same rules, and a bot that sends something its station's phone couldn't is treated as a bug.

No card is mentioned by name anywhere in the bots. A card is judged by whichever of these applies:

| Judged by | Which cards | How |
|---|---|---|
| judged | Those with an `aiEvaluator` in the content, shared with the enemy AI | Its evaluator scores it. If that sees no reason to play it, it's rehearsed as well, unless it's a manoeuvre. |
| aimed | Scans, and manoeuvres with no evaluator of their own | By what it finds out or loads into the deflector, or where the ship ends up. |
| rehearsed | Everything else | The bot tries it out (see below). |
| never | Those that ask others to confirm them, like Auto-destruct | Not played. |

**Rehearsing**: the bot builds a small mock-up of the game holding only what its station can see, and plays the card in it, by the game's own rules. It compares how things stand over the next 14 seconds with how they'd stand without the card: power that's wanted, cards that can be played, damage, shields, good and bad effects, shots landed, and for helm where the ship is. `worth.ts` has what each of those counts for, and none of it is about particular cards. So a card that's renamed, changed or added is judged by what it does now, with nothing to update.

**What each bot knows**: the mock-up has copies of what's on that station's screen, and an ordinary ship's stand-ins for everything else (another station's hand, an unscanned enemy's power). Everyone but the engineer knows which cards are in their draw pile, and how many of those are damaged, but not which, or what comes next. A test checks that changing something a station can't see changes nothing in its mock-up. What stations have to tell each other goes through `CrewTalk`, a second and a half late: tactical says what's loaded, and anyone can ask the engineer for power. Everyone knows the objective, and takes the ship it names as the one to protect, disable or reach.

**What's reused from the enemy AI**: card evaluators, firing solutions, charging, unloading and repairing. Not reused: its commander, which sees every station at once.

Cards an encounter deals into a hand get a bonus, as they're there for a reason that the bot can't see.

## How far to trust it

Good for:

- Finding crashes, stuck states and cards that can't be played.
- Whether an encounter is wildly easier or harder than another that asks for the same sort of play, or than it was before a change.
- How often cards are drawn, damaged, short of power, or have nothing to be played on.

Not good for:

- **How hard an encounter is for people.** Bots never hesitate or mishear, and act every couple of seconds for minutes on end. But they don't plan, and don't agree on anything beyond weapons and power.
- **Encounters that ask the crew to work something out.** *Standing Orders* wants a signal pieced together from three screens, *Fever Ship* wants the one infected system found before anything's shot at, *Quarantine Gate* wants four keys turned together. The bots shoot at the ship they've been told to stop, aiming at its systems, and win or lose by luck. Their success rates there say nothing about the tuning.
- **Combinations.** A rehearsal shows what a card does in the next 14 seconds by itself. It doesn't show that Momentum is worth saving for another card, or that science is about to do something with it. Cards that set others up are undervalued.
- **Whether a card is weak.** Compare a card's row with itself, before and after a change, sooner than with another card's.
- **Timing cards to a call from someone else**, which is most of what the encounters are about.

Where a result matters, look at a run or two with `--trace` before believing it.

Things the bots never do: Warp Away (a run is played to its end), choose which weapon to charge for a later plan, hold a card for someone, or play anything between encounters. Every run starts with a new ship and the given decks.

### A sample

Starting decks, December 2026, with cards still being reworked. Successes out of runs, at each skill, with the mean score in brackets where it isn't simply the share that succeeded:

| Encounter | 0.3 | 0.7 | 1 | 0.7, elite |
|---|---|---|---|---|
| skirmish | 4/6 | 12/12 | 6/6 | 2/8 |
| ambush | 2/6 | 11/12 | 6/6 | 3/8 |
| survive | 3/6 | 12/12 | 6/6 | 6/8 |
| tollCollectors | 1/6 | 10/12 | 6/6 | 6/8 |
| assault | 2/6 | 9/12 | 6/6 | 3/8 |
| escort | 1/6 | 7/12 | 5/6 | 0/8 |
| slowBoat | 0/6 | 5/12 | 6/6 | 8/8 (0.50) (1) |
| standingOrders (2) | 1/6 | 3/12 | 0/6 | 2/8 |
| feverShip (2) | 3/6 | 3/12 | 2/6 | 0/8 |
| deadWeight | 5/6 | 12/12 | 6/6 | 7/8 |
| lastShuttleOut (3) | 6/6 (0.17) | 12/12 (0.22) | 6/6 (0.19) | 8/8 (0.23) |
| quietRunning (3) | 6/6 (0.50) | 12/12 (0.50) | 5/6 (0.42) | 8/8 (0.50) |
| quarantineGate (2) | 0/6 | 0/12 | 0/6 | has none |

1. The bots took the first answer offered, which in *Slow Boat* buys the attackers off.
2. Asks the crew to work something out, so this says nothing about its tuning (see above).
3. Successes, but poor ones. In *Last Shuttle Out* the bots save one or two shuttles of six, and in *Quiet Running* they're always seen.

The fights that are only fights get easier with skill and harder in their elite forms, as they should. That's the most that this shows.

## Could bots play alongside people?

Yes, and most of the work is in how they talk, not how they play. A crew of two or three could have its empty stations filled, and a station someone has dropped out of could be kept going until they're back.

### Recommendation

**Bots speak out loud from the viewscreen, with a caption, a few seconds at a time and rarely, and people steer them by tapping a request on their phones.**

Speech, because of where people are looking. During a fight everyone's eyes are on their own phone, so a popup on the viewscreen gets missed, and a bot's message on someone's phone turns the game's one rule upside down: the phones hold the answers, and what's on them is shared by saying it. A bot that says "Science here. I need four power" does what a person in that seat would do. The caption is there for when it's misheard, for anyone who can't hear it, and for when the speech isn't available.

The alternatives, and why not:

- **Popups only**: cheap, and the first step below, but easily missed. A captain could read them out, but a crew that's short of players won't have one.
- **Speech only**: no good in a loud room, or for a player who's hard of hearing, or on a machine with no usable voice.
- **Listening to people**: speech recognition with several people talking at once, and card names that aren't words, isn't reliable enough to build on.

### The voice

The viewscreen is Electron, so the browser's `speechSynthesis` is there with nothing to download, and no text leaves the machine. Its limits:

- The voices are whatever the operating system has, so they differ from one machine to the next, and none might be installed. Many are flat. On this bridge, a ship's computer that sounds like one is a virtue: give each station a pitch and rate of its own, and always start with its name ("Helm: ...").
- It plays outside the Web Audio graph that `features/sound` uses, so it can't have the bridge's echo and filter, or be ducked with the rest. It needs its own volume setting, and it should follow `isSoundEnabled`.
- If it sounds too poor, the lines are few and fixed enough (see below) to record, or generate once with a better voice and ship as files. Numbers and ships' names would then have to be left to the caption.

This hasn't been tried on a real viewscreen. **Listening to twenty lines through the TV speakers is the first thing to do**, before building any of it.

### Not talking over people

The game is people talking to each other, so silence should be a bot's normal state. Every line has to earn its place:

- **One queue for all bots**, one line at a time. `HailQueue` already does this, with urgent lines and ones that go stale. It belongs to the encounter, though, so bots would have one of their own, in a different corner from hails, and wait while a hail or question is up.
- **At least eight seconds between lines** from all bots together, except urgent ones, and never the same line twice in twenty.
- **Six words or so.** "Helm: coming about, port guns." No reasons, unless asked.
- **Only what somebody can act on.** Not what the bot has just done, unless it was asked to.
- **Quieter with more people.** One bot among three people should hardly speak. Three bots with one person can say more.
- A setting for how much they say: requests only, normal, or captions without a voice.

| Kind | When | Example |
|---|---|---|
| Request | It needs something from a person's station to do what it most wants to. Dropped if it's granted first. | "Tactical: need four power." |
| Finding | It knows something nobody else can see, and that matters. | "Science: their helm's running hot." |
| Warning | Something that will hurt within a few seconds. Urgent. | "Engineer: science is nearly out." |
| Intention | It's about to do something that others should fit in with. | "Helm: turning in, five seconds." |
| Reply | It was asked for something. Always answered, at once. | "Helm: can't, engines are damaged." |

Findings are the delicate ones. The encounters split an answer over several phones so that people have to put it together. A bot should say what it sees ("something called Inverted Ping on helm") and never what it means, or it plays the best part of the game for them. In encounters built on working something out, it's better for people to have the stations that hold the pieces.

### Steering them

Tapping works better than orders typed or chosen on the viewscreen, as nobody is holding the viewscreen's keyboard. On each phone, beside the crew menu, a button for each station a bot has opens four to six requests:

| To | Requests |
|---|---|
| Helm | Get closer. Back off. Bring it to bear. Hold steady. Evade. |
| Tactical | My target. Hold fire. Fire at will. Aim for *(a system)*. |
| Science | Scan *(this ship)*. Find a weak spot. Deflector now. |
| Engineer | Power to me. Repair me. Shields first. |

- A request stands for about 20 seconds, or until it's done, then the bot goes back to its own judgement. It changes the scores of what the bot could do, and doesn't pick cards for it.
- Anyone can send one. The latest wins. The bot's spoken reply tells the whole bridge who asked for what, so people still hear the ship being run.
- A captain says it aloud, as they do to everyone else, and whoever is nearest taps it. That keeps the captain's only tool their voice.
- "Hold fire" matters most: without it a bot at tactical can ruin a *Fever Ship*. Tactical is the worst station to give a bot for another reason: it's the one that answers hails. Any question over comms should go to a person's phone when a bot has tactical.

### Fitting in with rejoining

The `reconnect-players` branch lets someone who dropped out take their station back, and anyone without a station claim an empty one. A station is empty when `CrewState` has no client id for it. Bots fit in best by **leaving it that way**: a bot doesn't take the station, it minds it.

- `CrewState` gets a synced list of the stations bots are minding. Claiming one works just as it does on that branch, and the person who left still gets theirs back, with no new rules. The rejoin screen would say "a bot has this one".
- When someone drops out mid-fight, wait about 15 seconds before a bot steps in, as most are back by then. It says so: "Taking helm until you're back."
- When a person takes over, whatever the bot was about to do is dropped. There's nothing to hand over: the hand, the manoeuvre and the slots are all in the ship's state.
- In the lobby, every station has to be claimed before the countdown starts (`allRolesClaimed`), so whoever is hosting needs a way to say that bots should fill the rest.
- Between fights, bots should leave choices to people: go along with the first bundle a person votes for (three votes are needed, so two people can't choose one without them), scrap their salvage, buy nothing. If a bot has helm or tactical, someone else has to be able to choose the route or dismiss a message, or the game stops there.

### What of the harness carries over

- **As it is**: `CrewBot`, rehearsals, candidates, and `CrewTalk` between two bots. `sendCommand` is what `GameRoom` already does with a message, less the client.
- **To change**: `CrewTalk` is where lines to people would come from, as asking for power already goes through it. Power requests from people would go in there too. Bots would use the room's clock and pause with it.
- **To check**: a bot thinks in one go, on the thread that runs the game. On the machine this was written on, helm and tactical mostly took under 10ms, but science took up to 30ms and the engineer 30 to 50ms, a couple of times a second, where a tick of the game is 50ms. Rehearsing a card or two per tick, sooner than a whole hand at once, would spread it out.

### In what order

1. Listen to the voices, on the machine and speakers the game is played on.
2. Bots mind empty stations, with captions only. This shows whether they're any fun to play with, before any more is spent on them.
3. Requests from phones, with replies.
4. Speech, and its settings.
