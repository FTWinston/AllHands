# Status effect icons

How to draw a status effect's icon, so that it fits in with the others. It goes beside the effect's definition, in its content folder's `effects/`, as an svg named after it.

Each icon marks a status effect on one of a ship's systems, drawn on a small badge: a circle for good and neutral effects, a square with two corners cut off for bad ones. The badge's colour (green, grey, red) already says good, neutral or bad, and a ring round it shows the time left. The icon's job is to say *which* effect it is, at a glance.

They're only seen on the engineer's screen, at **18 pixels across** on most phones and under 15 on the smallest, by someone busy. Judge every icon at that size, never by its big version. If it turns to mush or could be mistaken for its neighbour, it's wrong, however nice it looks big.

## The look

Hard-edged ship's instrument markings, like stencilled military or aerospace symbols, not app icons.

- `viewBox="0 0 64 64"`. Fill it: the longer side should be 52 to 62 units. Keep the four extreme corners empty (the badge is round).
- One colour, solid. Only `fill="currentColor"` (the default, so usually left out), or `fill="none" stroke="currentColor"`. No opacity, gradients, masks, clip paths, ids, classes, styles, text or letters.
- Elements: `path`, `circle`, `ellipse`, `rect`, `polygon`, `polyline`, `line`, `g` (with `transform`).
- Main strokes 6 to 8 wide, never under 5. **Gaps between shapes at least 5**, or they close up. No detail smaller than 5 either way.
- Butt caps and mitred joins (the SVG defaults). Straight lines and angles, with 45 or 60 degree cuts, over curves. No rounded corners. Circles and arcs only for things that are truly round: a particle, a wave, an orbit.
- Two or three shapes at most. One should clearly dominate, as a solid mass; the others modify it. All-thin-outline icons vanish at this size.
- Cut a shape out of another with `fill-rule="evenodd"`, leaving a gap of 5 or more.
- Everyday phone and app symbols are banned: wifi, signal bars, battery, bell, gear, bug, magnifying glass, clock face, padlock, trash, play or pause, refresh circle, tick, warning triangle with an exclamation mark, no-entry sign, hamburger menu.

## The level badge

Effects that use levels show a number that covers the icon's **bottom right**: beyond x 42, below y 34 for one digit, and beyond x 29, below y 34 for two. What tells the icon apart has to be outside that.

## Shared symbols

When one of these things appears in an icon, draw it like this (scaled, moved, turned, or cut down as needed), so it's the same thing everywhere. They don't have to be used where a better idea has none of them in it.

| Thing | Drawing |
| --- | --- |
| Power | Bolt: `<path d="M38 3 12 37H28L24 61 52 25H36Z"/>` |
| Charge (stored energy) | Slanted cells: `<path d="M14 8H26L16 56H4ZM32 8H44L34 56H22ZM50 8H62L52 56H40Z"/>` |
| Flux (dangerous excess energy, like heat) | Zigzags: `<path d="M22 5 11 18 23 32 11 46 22 59M44 5 33 18 45 32 33 46 44 59" fill="none" stroke="currentColor" stroke-width="7"/>` |
| Shield | Outline: `<path d="M32 6 54 14V34L32 57 10 34V14Z" fill="none" stroke="currentColor" stroke-width="6"/>`, or solid: `<path d="M32 3 57 12V35L32 61 7 35V12Z"/>` |
| A ship | Dart, nose up: `<path d="M32 4 54 58 32 46 10 58Z"/>` |
| A ship's system | Tile with two corners cut: `<path d="M9 9H42L55 22V55H22L9 42Z" fill="none" stroke="currentColor" stroke-width="6"/>` |
| A card | Upright, one corner cut: `<path d="M14 7H39L50 18V57H14Z" fill="none" stroke="currentColor" stroke-width="6"/>` |
| A shot | `<path d="M32 3 40 20V44H24V20ZM24 50H40V61H24Z"/>` |
| Aim or lock | Corner brackets round a diamond: `<path d="M8 22V8H22M42 8H56V22M56 42V56H42M22 56H8V42" fill="none" stroke="currentColor" stroke-width="6"/><path d="M32 21 43 32 32 43 21 32Z"/>` |
| Moving, giving, taking | Arrow, solid head: `<path d="M32 4 52 28H37V60H27V28H12Z"/>` |
| Faster or slower, more or less | Chevrons, pointing up or down |
| Signal, ping, pulse | Angular waves off a diamond: `<path d="M32 25 39 32 32 39 25 32Z"/><path d="M18 14 8 32 18 50M46 14 56 32 46 50" fill="none" stroke="currentColor" stroke-width="6"/>` |
| Antiproton | Hexagon with a minus cut out: `<path fill-rule="evenodd" d="M32 3 58 18V46L32 61 6 46V18ZM18 27V37H46V27Z"/>` |
| Chroniton (time) | Two triangles, point to point: `<path d="M10 5H54L32 32ZM32 32 54 59H10Z"/>` |
| Polaron (power) | Disc split in two: `<path d="M28 6V58A26 26 0 0 1 28 6ZM36 6A26 26 0 0 1 36 58Z"/>` |
| Tetryon (targeting) | Pyramid in three facets: `<path d="M29 6V33L6 47ZM35 6 58 47 35 33ZM32 39 54 53H10Z"/>` |
| Graviton (gravity) | Disc with chevrons falling to it: `<circle cx="32" cy="50" r="10"/><path d="M8 6 32 18 56 6M12 23 32 33 52 23" fill="none" stroke="currentColor" stroke-width="6"/>` |
| A station | Its own icon, from `packages/common-ui/src/icons/systems/`, by itself: they're too detailed to share the space |

Up is more, faster or gained; down is less, slower or lost. An arrow into something gives to it, and one out of it takes away.

## Fitting in

- **Related effects match.** Where effects are a pair or a set (a gain and its loss, one per particle), they're the same idea carried through the set.
- Even so, any two effects have to be told apart at 18 pixels, including a gain and its loss, without relying on the badge's colour. The exception is effects that mean the same to the engineer: a system whose power is diverted to another one shows Power Drawn's icon, whichever station it came from.
- Look at it on the real indicator (`EffectIndicator`), beside the others and with its level, before settling on it.

`content/general/effectIcons/` has icons that were drawn for one effect but kept for something else.
