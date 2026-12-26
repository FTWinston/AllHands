# Content

Everything the game is played with, as opposed to how it's played: cards, status effects, ship designs and their drawings, encounters and sectors.
Each content folder holds one piece of the game, and everything that piece needs, for every part of the game.

- `systems/<system>/` – one ship system's module (`engineer`, `helm`, `hull`, `reactor`, `science`, `tactical`): its cards, and its status effects: the ones that its cards cause, or that the engine does for it (such as the reactor's Reactor Breach). An effect that several systems cause is with one of them. Science's deflector cards have a module of their own, `systems/science/deflectors/`, as does what tactical's weapon traits leave on whatever they hit, `systems/tactical/weaponTraits/`.
- `general/` – ship designs used by more than one encounter (`general/ships/`, with their drawings), ship drawings that no design uses yet (`general/appearances/`), status effect icons that nothing uses yet (`general/effectIcons/`), and the placeholder encounters. (The music isn't content: it only exists on the viewscreen, so it's all in `packages/game-ui/src/features/music/`, including which song each encounter plays.) `general.<part>.ts` lists its pieces.
- `sectors/sector<n>/` – one sector: `sector.engine.ts` has its theme, and `sector.<part>.ts` lists its content. Each encounter has a module of its own inside it, with anything that only it uses.

Something a second encounter needs moves out of the first one's folder, to `general/` or `systems/`: no encounter's folder imports from another's.

## A module's files

A module's top-level files put together its content for each part of the game, which their names end with:

| File | Has | Type-checked by |
| --- | --- | --- |
| `<module>.shared.ts` | Card, status effect and ship drawing (appearance) definitions, which the engine and the clients both use: `defineSharedContent`. | common-data |
| `<module>.engine.ts` | What those cards and effects do, and any ship designs and encounters: `defineEngineContent`. | engine |
| `<module>.ui.tsx` | What those cards and effects are called, how they're described and drawn, and the ship drawings: `defineUiContent`. | common-ui |

The cards, effects and ships themselves are in `cards/`, `effects/` and `ships/`, one file per part:

| File | Exports | Defined with |
| --- | --- | --- |
| `cards/<module>Cards.shared.ts`, `effects/<module>Effects.shared.ts`, `ships/<module>Ships.shared.ts` | `cards`, `effects`, `appearances` | `defineCards`, `defineEffects`, `defineAppearances` (common-data) |
| `cards/<module>Cards.engine.ts`, `effects/<module>Effects.engine.ts`, `ships/<module>Ships.engine.ts` | `cards`, `effects`, `designs` | `defineEngineCards`, `defineEngineEffects`, `defineDesigns` (engine) |
| `cards/<module>Cards.ui.tsx`, `effects/<module>Effects.ui.tsx`, `ships/<module>Ships.ui.tsx` | `cards`, `effects`, `drawings` | `defineUiCards`, `defineUiEffects`, `defineUiShips` (common-ui) |

An `effects/` folder also holds its icons: an svg for each effect, named after it (`auxPower`'s is `aux-power.svg`), which its `*.ui.tsx` imports as its `image`. `docs/effect-icons.md` says how to draw one that fits in with the rest. An effect about a station's power can use the station's own icon, from `common-ui/icons/systems`, instead.

A `ships/` folder also holds its drawings: an svg for each appearance, named after it, drawn nose-right, and `shieldOutlines.generated.ui.ts`, the outline each one's shields are drawn along.
Run `npm run generate:shield-outlines` after adding or changing a drawing: `shieldOutlines.test.ts` fails until the generated files match.
A design's appearance is a drawing in its own folder's `ships/`, and every drawing there is some design's appearance: drawings that no design uses yet are in `general/appearances/`, and move to the folder of the first design that does. A drawing that designs in more than one encounter use moves to `general/ships/`, with them.

The engine and UI definers take the shared definitions they're for, so each file has to cover every card or effect in them, and each card's functions are given what its target type has:

```ts
import { defineEngineCards } from 'engine/content/EngineContent';
import { cards as sharedCards } from './helmCards.shared';

export const cards = defineEngineCards(sharedCards, {
    warpAway: {
        play: (world, ship) => world.departures?.warpAway(ship) === true,
    },
    // ...every other helm card
});
```

The `parameters` that a card's functions are given (`parameters.momentumCost`) are the ones in its own shared definition, each a number, so there's no need for a fallback, and a misspelt or missing name doesn't compile.
A function that several cards share says which ones it needs of them, and then only compiles for cards that have those:

```ts
const playMomentumBuilder: LocationTargetCardFunctionality<{ cost: number; momentum: number }>['play'] = (world, ship, cardInstance, cardDefinition, location, parameters) => {
    // ...can use parameters.cost and parameters.momentum
};
```

One that a weapon only has when a modifier card gives it is optional there (see `ShotParameters` in `tacticalCards.engine.ts`). The names given to `adjustParameter` and `getParameter` aren't checked.
The names in a card's text (`<Parameter name="duration" />`) are checked by a test, `getUiCardDefinition.test.tsx`, rather than by the compiler.

Other `*.engine.ts` files hold encounter classes and their helpers; `*.test.ts` files are type-checked with the engine, and `*.test.tsx` files with common-ui.

Each part's content is listed in a manifest: `content.shared.ts`, `content.engine.ts` or `content.ui.ts`, which take in `general.<part>.ts` and each sector's `sector.<part>.ts` list.
common-data builds `cardDefinitions`, `systemEffectDefinitions` and `shipAppearanceDefinitions` (in `ObjectAppearance.ts`) from the shared manifest. The engine (in `index.ts`) and game-ui (in `main.tsx`) register the other two when they start, as do Storybook and the test setup (`vitest.setup.ts`). player-ui registers its content when it loads the in-game UI (in `LazyCrewUI.tsx`), as the lobby doesn't need it.
After that, content is reached through the registries: `getCardDefinition`, `getSystemEffectDefinition`, `createShipSetup`, `getShipDrawing`, `getEncounterDefinition` and `sectorThemes`.

## How long a card's text can be

Keep it to about 125 characters, counting the names of its traits. A card's text shrinks to fit, so much more than that is too small to read on a phone, even zoomed in.

That's only a guide, as how the text wraps matters too, especially around trait names. What counts is that it's at least 12px, which the Card Text Size story checks for every card: `npx vitest run --project storybook CardTextSize`. It lists the cards that were already too long. Take each one off as it's shortened, rather than adding more.

A trait that a card gains during play isn't counted. One of those takes a card that's within the limit down to 11px at worst.

## What can import what

`eslint.content.js` checks that:

- each file only imports what its part of the game has (shared content: only common-data; engine content: no UI; UI content: only the engine's types),
- content files import other folders (even a module's own `cards/`, `effects/` and `ships/`) by their `content/...` path, never `../`,
- nothing imports from a sector except the manifests, and nothing in an encounter's folder imports from another encounter's,
- the packages only import the manifests where content is registered, and otherwise only import content's types.

`registration.test.ts` and `registration.test.tsx` check that every piece of content that a content file exports is in its manifest, that every `cards`, `effects`, `appearances`, `designs` and `drawings` a module's `cards/`, `effects/` and `ships/` files export is put into content in its manifest, that each piece of shared content is given its behaviour (where it has cards or effects) and its look exactly once, and that designs and drawings sit together as above.

## Leaving a sector out

As only the manifests import a sector, leaving one out of all three of them leaves its code out of the build (e.g. for a demo with only the first sector).
Types still come from every sector, so a build like that has to swap the manifests in at build time (an esbuild and a Vite alias), rather than editing them, to keep type-checking the full game.
