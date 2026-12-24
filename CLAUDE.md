# All Hands

Multiplayer co-op starship bridge game. npm workspaces monorepo (TypeScript, React, Colyseus-style synced state).

## Packages (`packages/`)
- `common-data` – shared types/data (cards, sectors, messages, `*Info` interfaces). No runtime dependencies, only types from `@colyseus/react`; no UI.
- `engine` – server-side simulation: `state/` (synced schema classes), `campaign/` (sector map, encounters flow), `encounters/` (the `Encounter` base class, and stations), `utils/` (e.g. `shipQueries.ts`).
  - `GameRoom` looks after clients, crews and the lobby; what clients ask for is declared in `commands/` (`crewCommands`, and `DevTools` for dev commands), each command saying who may send it and its message's `shape`. Its own `commands` cover the lobby and pausing.
  - `Campaign` (owned by the room) runs the flow, and its `economy` the decks and antimatter between fights. It listens to `GameState`'s `ticked` and `objectRemoved` events; nothing in the state refers back to it, and cards reach it only through `departures`.
  - Game objects, systems, AI and cards take a `World` (`state/World.ts`), the part of `GameState` they may use; encounters and the campaign take the whole `GameState`.
- `common-ui` – shared React components, labels and card UI definitions (e.g. predefined sector/faction labels). Clients hold the room as a `ClientRoom`, which type-checks what they `send` against the server's commands (the types come from the commands themselves, by `engine/commands/messageTypes`, so there's no list to keep in step), and what they listen for against `ServerMessages` (`common-data`), as is what the server sends.
- `player-ui` – per-crew-station client (helm, science, tactical, engineer); `features/<name>/`.
- `game-ui` – main viewscreen client. `game-app` – app/packaging.

Build order: common-data → engine/common-ui → player-ui/game-ui → game-app.

## Content (`content/`)
Cards, status effects, ship designs, encounters and sectors live in `content/`, not the packages: `systems/<system>/` (each system's cards), `general/` (other effects, shared ship designs, unused ship drawings, placeholder encounters) and `sectors/sector<n>/<encounter>/` (an encounter with everything only it uses). A module's cards, effects and ship designs (with their svg drawings and generated shield outlines) are in its `cards/`, `effects/` and `ships/` folders, put together by its top-level `<module>.shared.ts`, `.engine.ts` and `.ui.tsx`. Each folder's files are split by suffix: `*.shared.ts` (data, type-checked by common-data), `*.engine.ts` and `*.test.ts` (engine), `*.ui.tsx` and `*.test.tsx` (common-ui). `content/README.md` has the rest; `eslint.content.js` enforces what may import what.

## Commands (run from repo root)
- Build: `npm run build`; `npm run build:devtools` enables the dev tools (in-game encounter picker etc.), via `DEV_TOOLS=true` in `engine` and `game-ui`'s `.env.devtools`. The engine is bundled, with the `common-data` source it uses, into `engine/dist/index.js` by esbuild (`packages/engine/build.mjs`); `common-data` has no build of its own.
- Typecheck: `npx tsc -b`. Apart from compiling `game-app`, it only emits declarations, so doesn't touch the engine bundle.
- Unit tests: `npm run test:unit -- --run`, with a path after it for only some of them; story tests: `npx vitest run --project storybook` (slow). `vitest.config.ts` has every test project, and `vitest.unit.config.ts`, which the unit test, balance and data scripts use, all but those that need a browser, which are slow to start. Logs are only shown for tests that fail. Tests run with dev tools off unless `DEV_TOOLS=true` is set in the environment.
- Smoke test: `npm run test:smoke` builds the game as it's shipped, into `profiling/dist/shipped`, and plays a short game with it: a server without Electron, and a viewscreen and four phones in a headless browser, playing random cards. It fails if the server or a screen throws or logs an error (so `console.error` is only for faults, never for something that players can cause), or if one can't join, play or rejoin, leaving screenshots and logs in `profiling/dist/smoke-failure`. CI runs it alongside the story tests. It picks free ports, so can run while the game does, or in several worktrees at once. `profiling/game.mjs` does the playing, for this and the profiler (`docs/performance.md`).
- Balance simulations (`*.balance.test.ts`, encounters played out with the real AI to check their tuning): `npm run test:balance -- --run`. Not part of the unit tests, as they're slow and fail whenever tuning changes.
- Music balance (`*.audio.test.ts`, each music band rendered offline in a headless browser to check every layer's loudness): `npm run test:music-balance -- --run`. Also outside the unit tests, for the same reasons. The Music stories in game-ui (`features/music`, with the scores in its `scores/`) are the mixer (its Scripted encounter button plays one out hands-free) and the Balance Check; what the viewscreen plays where, from the main menu to the endings, is heard in the game itself. In a dev tools build, the viewscreen's console has `allHandsMusic` (its `GameMusic`, and the player, whose `timing` counts late steps).
- Lint: `npx eslint <files>` (`npm run lint` runs with --fix over everything, and CI runs `npm run lint:check`, which fails on any warning)
- End-to-end: `npm run dev` serves the game at http://localhost:23552/ (dev mode). Pressing **Start single-crew game** in the main menu also opens 4 mobile-sized Playwright windows (`launch-players.ts`), one per crew role, which auto-join and start the game. Those windows aren't controllable via Claude in Chrome; open the URL there yourself to drive the main screen.
- Live changes: `npm run dev:live` (`dev-live.mjs`) is the same, but with dev tools on, no build needed first, and changes to the screens' code showing in the running game. Vite dev servers serve player-ui (http://localhost:23553/, which the join address and QR code lead to, for real phones too) and game-ui (23554, for the app's window only), and player-ui's passes everything to do with the game on to the real server on 23552.
  - Components and styles change in place. Most other changes, such as to `GameUI`, `PlayerUI`, `common-data` or `content/`, reload the page, which then rejoins. If that reloads every screen at once, the game is paused, as everyone has left it for a moment.
  - The app and engine are bundled into `packages/game-app/live` when it starts, so changes to those, including to card data that the engine uses, need it to be restarted. It doesn't touch what's in any `dist`.
  - React's development build is a lot slower, so don't judge performance by it.

## Conventions
- Match surrounding style; `*Info` interfaces in common-data are implemented directly by engine state classes (`implements SectorNodeInfo`) — don't write `toInfo()` converters. Use `IArray` in interfaces so both `ArraySchema` and plain arrays satisfy them.
- Game flow: `GamePhase` = sectorIntro|map|encounter|sectorOutro; ended/setup come from `GameStatus`. Game clock always advances; ship internals only tick during an encounter (`isSimulatingSystems`). `Ship.startEncounter()` resets timers and deals hands.
- Reviews happen on GitHub PRs; use `gh api graphql` reviewThreads (`isResolved:false`) to list open comments.
