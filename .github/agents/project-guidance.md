# All Hands - Project Guidance

## For AI Coding Agents

This guidance file is designed to help AI coding agents understand and work effectively with this codebase. When making changes:

1. **Always run the build** - Execute `npm run build` before submitting changes. The CI pipeline requires a successful build.
2. **Follow the workspace structure** - Changes to shared packages (`common-data`, `common-ui`) require rebuilding dependent packages.
3. **Respect the architecture** - Maintain separation between packages (engine has no UI, common-data has no framework dependencies).
4. **Check types carefully** - TypeScript strict mode is enabled. Ensure all packages build without type errors.

## Project Overview

**All Hands** is a cooperative, real-time multiplayer card game designed for local party play. It's a bridge simulator that's also a deck builder, and also a roguelike. The game runs on a central "host" computer (the viewscreen), while players join the game using their smartphones as controllers.

Each player takes on the role of a specific crew member on a starship. You manage a hand of cards specific to your station. Good communication is essential!

**Current Status:** The project is currently under active development and is not yet playable.

## Architecture

### Technology Stack
- **Build System:** npm workspaces (monorepo)
- **Language:** TypeScript
- **Game Server:** Colyseus.js (WebSocket-based real-time multiplayer framework)
- **UI Framework:** React 19
- **Desktop App:** Electron
- **Build Tools:** Vite, TypeScript Compiler
- **Testing:** Vitest
- **Linting:** ESLint with TypeScript, React, and stylistic plugins
- **Component Development:** Storybook

### Package Structure

The project is organized as an npm workspace with the following packages:

#### 1. **engine** (`packages/engine`)
- The core game logic and server implementation
- Uses Colyseus.js to run the game and manage state synchronization
- Implements the game room, state management, AI ships, and game rules
- Key components:
  - `GameRoom.ts` - Main Colyseus room handling game logic
  - `state/` - Colyseus state schema definitions for synchronized game state
  - `classes/` - Game entities (ships, systems, etc.)
  - `ai/` - AI behavior for computer-controlled enemy ships
  - `cards/` - Card gameplay mechanics
- **No UI** - purely server-side logic
- Dependencies: `@colyseus/core`, `express`

#### 2. **player-ui** (`packages/player-ui`)
- The interface for individual players (runs on smartphones)
- Each player sees their own unique view based on their role
- Built with React and Vite
- Uses `colyseus.js` client to connect to the game server
- Dependencies: React, `colyseus.js`, `common-data`, `common-ui`

#### 3. **game-ui** (`packages/game-ui`)
- The "main screen" interface visible to all players
- Displays the shared game view (space, ships, etc.)
- Built with React and Vite
- Uses `colyseus.js` client to connect to the game server
- Includes QR code generation for easy player joining
- Dependencies: React, `colyseus.js`, `common-data`, `common-ui`, `react-qr-code`

#### 4. **game-app** (`packages/game-app`)
- Electron application wrapper
- Hosts both the game server (engine) and game-ui
- Serves player-ui over HTTP for players to access via their devices
- Main entry point for running the complete game
- Dependencies: `electron`, `engine`, `common-data`

#### 5. **common-ui** (`packages/common-ui`)
- Shared React components used by both player-ui and game-ui
- UI utilities and common visual elements
- Dependencies: React, `@base-ui/react`, `colyseus.js`

#### 6. **common-data** (`packages/common-data`)
- Shared TypeScript types, utilities, and constants
- Used by all other packages to ensure type consistency
- Contains card definitions, game configuration types, utility functions
- Pure data/types - no framework dependencies

### Data Flow
1. **game-app** (Electron) starts the **engine** (Colyseus server)
2. **game-ui** connects to engine via WebSocket and displays the main screen
3. Players access **player-ui** via their smartphones (HTTP served by game-app)
4. **player-ui** instances connect to engine via WebSocket
5. **engine** manages all game state and synchronizes it to all connected clients
6. All packages share types from **common-data** for type safety

## Game Mechanics

### Current Gameplay
- **Cooperative multiplayer:** 1 crew of 4 players cooperate together
- **Role-based:** Each player takes on a different crew role (stations on the ship)
  - **Helm:** Navigation and ship movement
  - **Science:** Scanning, creating vulnerabilities and deflector area effects
  - **Tactical:** Weapons and combat
  - **Engineer:** Ship systems and repairs
- **Card-based:** Players play cards specific to their station to control the ship
- **Single player ship:** Players fly a single ship together
- **AI enemies:** Other ships are computer-controlled enemies

### Future Plans
- Multiple player ships (competing or cooperating)
- Additional game modes
- More varied gameplay scenarios

## Development

### Prerequisites
- Node.js and npm
- TypeScript knowledge
- Familiarity with React for UI work
- Understanding of Colyseus.js for game server work

### Common Commands

From the root directory:

```bash
# Install all dependencies
npm install

# Build all packages
npm run build

# Start the game (requires prior build)
npm run start

# Development mode (runs game and auto-launches player UIs)
npm run dev

# As above, but with dev tools on, no build needed first, and changes to the UI showing in the running game
npm run dev:live

# Lint all code
npm run lint

# Run tests
npm run test

# Run Storybook for component development
npm run storybook

# Package the Electron app for distribution
npm run package
```

### Development Workflow

1. **Making changes:** Edit files in the appropriate package
2. **Building:** TypeScript packages need to be compiled with `npm run build`
3. **Testing:** Run `npm run test` to execute Vitest tests
4. **Linting:** Run `npm run lint` to check and auto-fix code style issues
5. **Running:** Use `npm run dev:live` while working on the UI, `npm run dev` to try what's been built, or `npm run start` for production mode

### Development Mode Details

The `npm run dev` command:
- Starts the Electron app with the game server
- Waits for the server to be ready (port 23552)
- Automatically launches 4 player browser windows using Playwright
- Each player window simulates a smartphone interface (412x945px)
- Player windows are positioned in a row for easy testing

This allows you to test the full multiplayer experience locally without needing actual smartphones.

The `npm run dev:live` command does the same, but shows changes to the UI's code in the running game, without a build:
- Vite serves player-ui on port 23553, where the lobby's address and QR code lead, so real phones show changes too. The computer's firewall has to allow Node.js for them to reach it
- Vite serves game-ui on port 23554, to the app's own window only
- Components and styles change in place, without anyone losing their place in the game. For other changes the page reloads and rejoins by itself. If every screen reloads at once, the game is left paused
- The app and engine are bundled when it starts, with the dev tools on, so run it again after changing those
- It leaves what `npm run build` made alone, and a packaged app can't be told to use it

### Testing

- **Framework:** Vitest
- **Test Types:**
  - **Unit Tests:** Traditional tests in `*.test.ts` files (Node environment)
  - **Storybook Tests:** Component tests via Storybook (browser environment with Playwright)
- **Running tests:** `npm run test` from root
- **Smoke test:** `npm run test:smoke` builds the game as it's shipped, and plays a short game with it in a headless browser, failing if anything throws
- **Packaged app test:** `npm run test:packaged` does the same with the app that `npm run package` made
- **Coverage:** Vitest with coverage-v8
- **Browser testing:** Available via `@vitest/browser` and Playwright

### Working with Colyseus

The engine uses Colyseus for real-time state synchronization:

- **State Schema:** Define game state using Colyseus schema classes (in `packages/engine/src/state/`)
- **Room:** Main game logic is in `GameRoom.ts`
- **Messages:** Use Colyseus message handlers for client-server communication
- **State Updates:** All state changes in the server automatically sync to clients

## Linting & Coding Standards

### Linting Configuration

The project uses ESLint with a comprehensive configuration (`eslint.config.js`):

- **TypeScript:** Strict TypeScript linting with `@typescript-eslint`
- **React:** React-specific rules including hooks and refresh plugins
- **Stylistic:** Code style rules via `@stylistic/eslint-plugin`
- **Import Order:** Enforced import organization
- **Accessibility:** JSX accessibility linting with `eslint-plugin-jsx-a11y`

Run linting with: `npm run lint` (includes auto-fix)

### Code Style Guidelines

#### General Style
- **Quotes:** Single quotes preferred (with escape avoidance)
- **Semicolons:** Required (always)
- **Indentation:** 4 spaces
- **Brace Style:** 1TBS (one true brace style)
- **Line Length:** No strict limit, but keep readable

#### TypeScript Specifics
- **Unused Variables:** Allowed if prefixed with underscore (`_variableName`)
- **Type Safety:** Strict mode enabled
- **No `var`:** Use `const` or `let`
- **Module System:** ESNext modules

#### Import Organization
Imports are automatically organized into groups (enforced by linting):
1. Built-in Node.js modules
2. External dependencies (npm packages)
3. Internal workspace packages
4. Parent directory imports
5. Sibling directory imports
6. Index imports
7. Type imports

Within each group, imports are alphabetized (case-insensitive).

#### React Guidelines
- **Hooks:** Follow React hooks rules
- **JSX:** 4-space indentation for props
- **Accessibility:** Follow a11y best practices

#### Object/Array Formatting
- **Trailing Commas:** Required for multiline arrays, objects, imports, and enums
- **No trailing commas** for function parameters

### TypeScript Configuration

- **Base Config:** `tsconfig.base.json` - shared settings
- **Target:** ES2022
- **Module:** ESNext with bundler resolution
- **Strict Mode:** Enabled
- **Path Aliases:** Configured for workspace packages

### Special Considerations

1. **Story Files:** React hooks rules are disabled for `*.stories.tsx` files
2. **Server Packages:** `__dirname` and `process` are available as globals in `engine` and `game-app`
3. **Generated Files:** Some files are auto-generated and excluded from linting

## Additional Information

### File Structure Patterns
- Source code is in `src/` directories
- Built output goes to `dist/` directories
- Tests are co-located with source files (`.test.ts`, `.spec.ts`)
- Stories for components: `*.stories.tsx`

### Configuration Files
- **Server Config:** `packages/game-app/config/server.json`, or `resources/app.asar.unpacked/config/server.json` beside an installed game's `All Hands.exe`, or in `All Hands.app/Contents` on a Mac, where it's `Resources` with a capital
  - `httpPort`: the port that the game is served on
  - `ipAddress`: this computer's address, for the join link and QR code, such as `"ipAddress": "192.168.1.20"`. The game chooses one if this isn't set, avoiding the adapters of virtual machines and VPNs, so it's only needed if it chooses one that phones can't reach
- **Client Config:** `packages/game-app/config/client.json`
- **Resolution:** the viewscreen's Resolution setting is saved in `resolution.json`, in Electron's `userData` folder. `ResolutionSetting` in `game-app` decides when the display changes, and `windowsDisplays.ts` and `macDisplays.ts` ask Windows and macOS to, through `koffi`, which calls the system's own libraries. On a Mac, it's a separate process that changes the display (`macDisplayChanger.ts`), as Electron crashes if the one with the window does. Both put the display back if the game crashes. It's hidden on Linux. On a Mac, resolutions are in real pixels, rather than the "looks like" sizes in System Settings
- **Scenario Data:** `packages/engine/scenarios/default.json`

### Git Workflow
- Build artifacts (`dist/`, `node_modules/`) are excluded via `.gitignore`
- Electron app can be packaged for distribution. GitHub's Package workflow does so for Windows and macOS, for release tags such as `v1.0.0`, pull requests that change `game-app`, or when started by hand, and keeps the installers as artifacts. `npm run package` only makes the one for the computer it's run on
- On a Mac, the window keeps its frame, the app has a small menu (`setMacMenu.ts`), and quitting stops the server in `before-quit`, as Cmd+Q doesn't close the window first

### Key Dependencies to Know
- **Colyseus:** Real-time multiplayer framework
- **Electron:** Desktop app wrapper
- **React 19:** UI framework (latest version)
- **Vite:** Build tool and dev server
- **Base UI Components:** Accessible React components (`@base-ui/react`)
- **dnd-kit:** Drag and drop for card interactions

### Accessibility
The crew's screens aim for WCAG 2.2 AA wherever the game allows.
- Text is at least 12px (`0.75rem`), with a contrast of at least 4.5:1, or 3:1 if it's large. The one exception is a card that hasn't been zoomed in. Icons, bars and edges that mean something need 3:1
- Colour never says anything by itself. Add a shape, a word, or a pattern
- Anything pressed is at least 24px each way, and ideally 44px
- Keyboard focus is shown by one ring, in common-ui's `baseline.css`. Don't remove an outline unless something else shows focus instead
- Whatever covers the screen calls `useInertBehind`, so nothing behind it can be pressed or read out. Mark what must still work, such as **Resume**, with `alwaysUsable`
- The left and right arrow keys move between the cards in a hand (`moveBetweenCards`), as well as Tab. Spread `handAttributes` on any new hand to get this
- Movement that isn't needed to follow the game stops under `prefers-reduced-motion`
- When a card can't be played, say why, in a few words (`getHelmCardProblem`, `getScienceCardProblem`)
- Find cards in tests by their `data-card` attribute
- Anything a card can be dragged onto is a `CardDropTarget`, which is also a button to tap once a card has been picked up with its **Play** button. Give it a `label` that makes sense when heard by itself, such as "Helm, on Alpha Fighter"
- Every button needs a name in words, set with `aria-label` if all it shows is an icon or a number. Every story checks this for the buttons it leaves on screen (`.storybook/preview.tsx`)
- The crew's screens stay readable while the game is paused, but nothing can be done on them (`usePaused`)

### Performance Considerations
- State synchronization happens automatically via Colyseus
- Ping interval and latency can be simulated for testing
- The engine manages game state efficiently for real-time updates

### Debugging Tips
- **VS Code Launch Configuration:** Available in `.vscode/` for debugging
- **Server Port:** The game server runs on port 23552 by default
- **Player UI URL:** Access player interface at `http://localhost:23552/`, or `http://localhost:23553/` with `npm run dev:live`
- **Colyseus Monitor:** Can be added for debugging state synchronization
- **Browser DevTools:** Available for debugging React components in player-ui and game-ui

### Troubleshooting Common Issues
1. **Port in Use:** If port 23552 is already in use, kill the existing process
2. **Build Errors:** Run `npm run build` in root to rebuild all packages
3. **Workspace Dependencies:** After changing common packages, rebuild dependent packages
4. **Type Errors:** Ensure all workspace packages are built (TypeScript needs compiled output)
5. **Phones Can't Join:** If the address in the lobby isn't this computer's address on the phones' network, set `ipAddress` in the server config

### Future Architecture Considerations
- The architecture is designed to support multiple player ships in future updates
- Game modes may expand to include competitive or larger cooperative scenarios
- The modular package structure allows for easy extension

## Contributing Guidelines

### Continuous Integration

The project uses GitHub Actions for continuous integration. All pull requests must pass the build workflow before being merged.

**Build Workflow** (`.github/workflows/build.yml`):
- Runs on: Push to `main` branch and all pull requests
- Steps:
  1. Checkout code
  2. Setup Node.js 20
  3. Install dependencies with `npm ci`
  4. Build all packages with `npm run build`
- **Required to pass:** All PRs must have a passing build before merge

### Before Submitting Changes

**Required checks:**
1. Run `npm run build` to ensure all packages build successfully - **This must pass**
2. Run `npm run lint` to ensure code style compliance
3. Run `npm run test` to verify all tests pass
4. Test the changes in development mode (`npm run dev`)

**Important:** The CI build workflow will automatically run on your PR. Ensure `npm run build` succeeds locally before pushing to avoid CI failures.

### Code Review Considerations
- Keep changes focused and minimal
- Ensure backward compatibility with existing game state
- Document any new APIs or significant changes
- Consider multiplayer implications (state sync, latency, etc.)
- Test with multiple player windows when changing gameplay

### Package Dependencies
When adding dependencies:
- Add to the specific package that needs it (not root)
- Use workspace versions for internal packages (e.g., `"common-data": "1.0.0"`)
- Keep version consistency across packages for shared external dependencies
- Consider bundle size impact for UI packages
