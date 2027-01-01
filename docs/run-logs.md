# Run logs

Every game writes a log of how it went, for tuning the game's balance: what the crew was offered and chose, what they did, what became of each card, and how each encounter ended. One file per run, on the computer that hosts the game. **Nothing is sent anywhere.**

The code is in `packages/engine/src/runLog/`. `runEvents.ts` has every event and its fields, and `report/` is what reads them.

## The report

```
npm run run-report -- --help
npm run run-report                                 # every test and real run in run-logs, with the latest content
npm run run-report -- --source dev                 # development runs instead
npm run run-report -- --content all                # whatever content they had
npm run run-report -- C:/logs/from-a-friend        # other folders, or single logs
```

It's printed, and written to `run-log-reports/` (which git ignores) as `report.md` to read, and `report.json` with the figures. It has tables of:

- **Runs:** which logs were counted, and how each ended.
- **Encounters:** how often each was won, how long it took, and what it cost the ship.
- **Stations:** how much of the time each crew member had nothing to do, and how much they did.
- **Cards:** what became of each, how long it was held, and how much of that it was damaged or unaffordable. It's counted as in the crew bots' report (`docs/crew-bots.md`), so the two can be compared.
- **Cards offered, and routes:** how often each was taken, next to how often it would be by chance.
- **Cards sold**, or used for a work order.

It leaves out runs that shouldn't be added together, and says how many and why: those with other content than the latest run's, those that used dev tools, and `dev` runs, unless asked for. It also warns if the runs it kept differ in commit or speed. Fights that the game was closed or killed during are only counted as unfinished.

## Where they go

| | Folder | `source` |
|---|---|---|
| Run from the repository | `run-logs/`, which git ignores | `dev` |
| Packaged app | `run-logs` in the app's data folder | `real` |

`RUN_LOG_DIR` puts them somewhere else, and `RUN_SOURCE` says what the run is for. **For a test game with people, set it to `test`**, so that it isn't counted with development runs:

```powershell
$env:RUN_SOURCE = 'test'; npm run start
```

To keep no logs, add `"runLogs": null` to `packages/game-app/config/server.json`. Unit tests, the profiler and the crew bots don't make any.

## What's in one

A line of JSON for each event. Each is in the file as soon as it happens, so if the game crashes or is force closed, everything up to then is kept. All that's lost is what's only added up when an encounter is decided: its `encounterDecided`, and the `handCard` of any card still in a hand. Each has its `type`, `at` (real time) and `t` (game time since the run started, which stops while paused, and is scaled by the time scale).

| Events | What they say |
|---|---|
| `runStarted` | Commit, content hash, source, seed, time scale, starting decks, and if it was continued from a save, `continuedFrom` |
| `sectorEntered`, `routesOffered`, `routeChosen` | The way through each sector, and what else was on offer |
| `encounterStarted` | Which encounter, each deck, and the ship's condition |
| `encounterDecided` | Outcome, score, how long it took, the ship's condition, and how long each station had an empty hand, nothing ready to play, or a full hand |
| `encounterLeft` | When the crew moved on, and how |
| `handCard` | One card's stay in a hand: how long, how much of that it was damaged or unaffordable, and its fate |
| `offered`, `taken` | Every outfitting pick, bundle, salvage, shop and delivery, with all the options, and what was taken. `offerId` ties them together |
| `command` | Everything a crew member asked for, the card it named, and whether the game allowed it |
| `paused`, `resumed`, `timeScaleChanged`, `stationEmptied`, `stationFilled` | What else explains a gap |
| `devCommand` | A dev tools command, which means the run says little about balance |
| `runEnded`, `closed`, `recordingFailed` | How the log ends |

A card's fate is `played`, `spent` (on a weapon's charge or on repairs), `discarded`, `lost` (the game took it) or `held` (still there when the encounter was decided).

An encounter that comes before the first `sectorEntered`, such as a tutorial, is in sector 0. The report leaves it out of its tables, though not the run it's from, as it says nothing about balance.

## Runs that are saved and continued

A single-crew game can be quit and continued later, which starts a new log, with its own `runId`. Its `continuedFrom` is the `runId` of the log that it carries on from, and it starts with the decks as they were then, and a `sectorEntered` for the sector they were in. The report has all of a run's logs in one row of its table of runs.

Continuing goes back to the start of the encounter that the crew was in, or to the map if they'd left it. So a fight that was quit partway through is in one log as `abandoned`, and in the next with how it went. Likewise, what was taken at a station, or as salvage, can be in both, so is counted twice.

## Reading them

The report does all of this. For anything that it doesn't cover:

- **Only compare runs with the same `contentHash`.** It covers the `*.shared.ts` and `*.engine.ts` files in `content/` (for the demo, only those that it has, so its runs are never mixed with the full game's), so it changes whenever a card, effect, ship or encounter does, even by a comment. It doesn't cover rules in `packages/`, which `commit` does. A commit ending in `+` had other changes on top.
- **Leave out** runs with a `devCommand`, and encounters marked `standalone`, which dev tools started.
- **Every encounter but a station has one `encounterDecided`**, even if the ship was `lost` first, or the game was closed (`abandoned`). One without it means that the app was killed.
- **Don't ask how often decks with a card win.** Longer runs collect more cards, so every card looks good. Ask how often it's taken when offered, and compare results in the same encounter.
- **Hands are followed only until an encounter is decided**, and looked at once a tick, so hold times are good to about 50ms at normal speed.
- **Playing a weapon loads it.** Firing is a `command` whose card is `from` a `slot`.
- **The shot that wins a fight comes after its `encounterDecided`**, as commands are written once they've been carried out. It has `decisive` set.
- **"Nothing ready" is only about damage and power.** A card counts as ready even if there was nothing to play it on.
- **Commands the phones don't allow never arrive**, so a low count of refused ones doesn't mean that nobody was confused.
- **Object ids are used again** once an object has gone, so an id in a command's `message` only means something within its encounter.

## Privacy

Logs never hold names, addresses, session ids or rejoin tokens. Keep it that way when adding to them. Uploading any of this would need the crew's agreement first.

## Adding to them

- `RunRecorder` only listens and looks: `Campaign.happened`, `Economy.offered` and `Economy.taken`, `GameState.ticked`, and what `GameRoom` tells it. If it fails, it logs the error, stops, and the game carries on.
- A new way of offering cards should fire `offered` and `taken`.
- Raise `runLogVersion` if a change would trip up the report reading older logs. It refuses any other version.

Not logged yet: who damaged whom and with what, as `Damage` doesn't say which card caused it, and the length of each tick, which replaying a run from its seed would need.
