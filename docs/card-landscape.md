# Card landscape

The deck styles each crew station can be built towards, and the cards that belong to each. A companion to section 5 of `encounter-design.md`: that says what cards are for, this says what shapes a deck can take. Names are still open to change.

## How to read this

- A **style** is a way of playing a station that a deck can lean into, not a separate deck. Cards from two styles can share a deck, but each style's payoff cards only pay when enough of its builders are there too.
- Each station has at least three styles: one **reliable** (steady value, few ways to go wrong), one **risky** (a bigger payoff with a way to lose it), and one **technical** (strong in the right situation, and usually the one that leans on another station).
- Most styles are built around a **resource**: a levelled status effect that builder cards raise and payoff cards spend. Resources are named so they can be said aloud ("I've got three Charge on tactical").
- Each card's **synergy tags** (its engine definition's `synergy`) follow its style: builders provide the style's tag and payoffs want it, so a work order for one offers the other. Work orders only match cards of the same station, so cross-station pairs (below) are left to the crew to find.
- **Rarity** sets how often a shop offers a card and its price (common 15, uncommon 25, rare 40 antimatter; a rare card is offered a quarter as often as a common one). Builders stay common, a style's payoffs are uncommon, and only game-changing cards are rare (Extreme Measures, Relocate System, Manual Override, Alpha Strike, Photonic Cannon, Siege Lance, Overdrive, Circle Strafe, Pirouette, Coherent Chroniton Scan). Uncommon and rare cards are marked with one or two diamonds.
- **Distances** here are in units, as in the code. Players are told them in cells of the map's grid, to the nearest whole one (`Distance` on a card, `describeDistance` elsewhere). The middles of neighbouring cells are 1.73 units apart, so 4 units is given as 2 cells, and 10 as 6.
- Existing cards are listed under the style they already fit, so the starter deck can stay mostly neutral and the shop and rewards can pull a deck one way.
- Status: **built** cards exist in `content/systems/`; **planned** ones don't yet.

A station's starter deck should hold the neutral cards plus one builder from each of two styles, so that the first shop visit is already a choice of direction.

## Starting decks

Each station starts with 8 cards, apart from science's 10, and a system's maximum health is its card count, so this also sets each station's durability. A card can be sold back at a station for 10 antimatter, down to a floor of 6 cards (`minDeckSize`), so each station can trim 2 of its starting cards, and science 4. Each deck is staples plus one builder from each of two styles.

| Station | Deck | Styles |
|---|---|---|
| Helm | Slow & Steady, Pivot, Strafe, Broadside, Zig-zag, Sweep, Burn, Lock On | Gun Platform (Lock On) and Slipstream (Burn): four Gun Platform cards (Pivot, Strafe, Broadside, Lock On) to three Slipstream ones (Zig-zag, Sweep, Burn), and Slow & Steady |
| Tactical | Laser Array × 2, Laser Cannon, Fusion Torpedo, Efficiency, High Yield, Power Cell, Acquire Lock | Gun Line (Power Cell) and Alpha Strike (Acquire Lock) |
| Science | Jam, Passive Scan, Antiproton Scan, Polaron Scan, Tetryon Scan, Coherent Beam Scan, Phased Burst Scan, Inverted Pulse Scan, Phased Chroniton Scan, Firing Solution | Analyst (Coherent Beam Scan, and Firing Solution to spend its Insight on), Catalyst (Phased Chroniton Scan) and Ghost (Jam). Between them they have every part a projector slot can take. Passive Scan has none, and no effect, but is the only scan here that needs just 1 power: with science running quiet, as in Quiet Running, it's the only one that can be played |
| Engineer | Jury-rig, Purge, Focus Shields, Swap Systems, Priority Feed, Trickle Charge, Redline, Run Quiet | Reserve (Trickle Charge, Run Quiet) and Redline (Redline) |

## Engineer

The engineer's job is deciding which system gets to be good right now. The systems sit in a grid two wide and three tall, so a column (three systems) is a bigger deal than a row (two).

| Style | Feel | Resource | Synergy tag | Risk |
|---|---|---|---|---|
| **Reserve** (reliable) | Bank power in quiet moments, release it when it matters | **Charge**, on a system | `charge` | Low: Charge sits until it's used |
| **Redline** (risky) | Run systems past their limit and manage the consequences | **Flux**, on a system | `flux` | Three Flux damages a card in that system |
| **Rewire** (technical) | Make the layout of the systems itself do the work | none: position | none yet | Set-up time, and enemy effects that move tiles |
| **Dispatch** (technical) | Decide who draws, and what they draw | none: the reactor's next cards | `feed` | Feedback, which damages the engineer, and draws wasted on a full hand |

### Reserve (built)

| Card | Kind | Effect |
|---|---|---|
| Trickle Charge | Builder | +1 Charge on a system. |
| Bank Power | Builder | The system runs 2 power lower for 20s. When that ends, it gains 2 Charge. |
| Run Quiet (existing) | Builder | Also gains 1 Charge every 10s while the system runs quiet. |
| Discharge | Payoff | Spend all of a system's Charge: +1 power per level for 10s. |
| Surge Draw | Payoff | Spend all of a system's Charge: it draws a card per level. |
| Buffer | Payoff | The next hit that would damage one of the system's cards spends a Charge instead. |

Aux Power is not part of this style: it's a free, expendable card that the reactor deals, and it gives power now rather than storing it. Shunt moves Charge sideways, along with every other effect that both systems can have, apart from power transfers.

### Redline (built)

| Card | Kind | Effect |
|---|---|---|
| Redline | Builder | +2 power on a system until removed, and +1 Flux every 5s. Play again to stop. |
| Hot Start | Builder | The system draws 2 cards now, and gains 1 Flux. |
| Vent | Release | Remove all Flux from every system. Shields are down for 3s. |
| Coolant Flush | Release | Move a system's Flux to the hull, where it can still overload a hull card. |
| Burnout | Payoff | Spend all of a system's Flux: +2 power per level for 8s, then the system resets. |

Flux at 3 damages a random card in that system and drops back to 0. The engineer once had an Overcharge that did the same job and shared a name with tactical's (now just Overcharge), so it's gone: the Fever Ship encounter gives its infected engineer three Redlines instead, which the AI never plays, so the hand is the tell. Divert All Power, Reset and Purge fit here.

### Rewire (built)

| Card | Kind | Effect |
|---|---|---|
| Rail Feed | Payoff, built | Every system in the target's column gets +1 power for 20s. |
| Bus Link | Payoff | For 20s, the lower of a system and its horizontal neighbour is raised to the other's power level, as it was when played. |
| Daisy Chain | Payoff | Copy a system's positive effects to the system below it (not Charge, which would make Charge from nothing). |
| Ground Out | Release | Move a system's negative effects to the hull. Any the hull can't carry are lost. |

Existing cards that fit: Swap Systems, Relocate System, Shunt, Distribute Power, Draw Power, Focus Shields.

### Dispatch (built)

The reactor plays a card by itself every second or so, and each makes the system it's for draw one. (The reactor's own cards give the engineer Aux Power instead.) These cards decide where those draws go. A reactor card they change is marked with a trait until it's next drawn, which the engineer can see in the reactor's cards. The reactor's tile also shows which systems its next 4 cards are for (as many as Reroute and Split Feed change), marking any that are rerouted, split or damaged. A damaged reactor card makes nothing draw. None of them changes any system's power.

| Card | Kind | Effect |
|---|---|---|
| Reroute | Builder | The next 4 reactor cards make the target system draw, instead of their own systems. Replaces an earlier Reroute. |
| Split Feed | Builder | Uncommon. The next 4 reactor cards also make the target system draw, as well as their own. The engineer gains 1 Feedback: for 20s, each time it draws, one of its cards is damaged per level. |
| Flood | Builder | Uncommon. The target system draws until its hand is full, now. The engineer gains 1 Feedback. Better than Split Feed for a system that has run dry, but only as good as the room in its hand. |
| Manual Override | Payoff | Rare. The reactor deals Expedite instead of Aux Power. Play again to stop. |
| Expedite | Dealt by the reactor | Free and expendable. Choose an undamaged card in a system's deck: it's drawn next. |

They're meant to be used together: Expedite says what a system draws, and Reroute, Split Feed, Flood or Priority Feed says when. Rerouting the engineer's own draws away is also how to sit out Feedback. A system can hold 5 cards, so feeding one that's nearly full wastes the draws.

Fits here from elsewhere: Priority Feed, Fabricate (which copies whichever card is on top), Surge Draw and Hot Start. Reroute replaced Reactor Priority, which put an extra card for one system before every card in the reactor's deck: far more draws than anything else gives, for 2.

### Extreme Measures (built)

A rare, expensive choice card, outside the styles, for when things have gone badly wrong:

| Option | Effect |
|---|---|
| Auto-destruct | Deals a Confirm Auto-destruct card to each of the other three crew. Once two have confirmed, a 15s countdown starts, with an Abort card dealt to the engineer; if fewer than two confirm within 30s, it lapses. If the countdown runs out, the ship explodes, badly damaging every ship nearby, and is destroyed. |
| Cannibalise | Damage every card in a system, and get a Graft card that fully repairs as many damaged cards in another system. |
| Emergency Power | Every system gets +3 power for 12s, then 2 Flux. |

### Any style

| Card | Status | Effect |
|---|---|---|
| Priority Feed | built | The target system draws a card now. Tagged `feed`. |
| Jury-rig | built | Stabilise a damaged card in the target system. |
| Triage | built | Choose a damaged card in the target system's hand or deck: it swaps conditions with the last working card in the deck. Nothing is repaired, critical damage included, but the crew keep the card they need. |

## Helm

Helm's job is deciding where the ship is and what it's showing the enemy. Each level of helm power above a maneuver's cost makes it 10% faster, at moving and turning (Momentum only speeds up moving). Below its cost a maneuver can't be flown at all, so power never slows one down. Card speeds are what a ship with 2 helm power (as most have) flies them at, so cost-1 cards are a tenth slower on paper than before helm power counted: the crew, on 3, fly everything 10% faster than that, and on 5 a cost-2 card gains a little more than a cost-1 one does. Helm's cards are cheap, so power the engineer gives helm shows up as speed, and power taken away for other stations costs it. Slow & Steady (turn, then fly straight) is the baseline: every other location card moves while turning, or takes a route of its own. Facing matters: cards turn to face the way they're going before they move, rather than setting off backwards, though most finish the last of the turn on the move. Strafe, Back Away and Drift move without facing the way they go, and Sharp Turn and Punch It are for changing course without stopping to turn first. Only one card offers a left/right choice (Sweep); Evasive Maneuvers offers three set patterns.

| Style | Feel | Resource | Synergy tag | Risk |
|---|---|---|---|---|
| **Gun Platform** (reliable) | Deliberate, and the other stations do better for it | none: posture | `steadyPlatform` | Low evasion |
| **Slipstream** (risky) | Never stop moving; each maneuver feeds the next | **Momentum**, on helm | `momentum` | Bleeds away when the ship sits still, and with each hit |
| **Dogfighting** (technical) | Fly relative to another ship, not to a point | none: relative position | none yet | Needs the other ship to behave |

### Gun Platform

| Card | Effect |
|---|---|
| Slow & Steady | Turn towards a point, then fly straight to it. |
| Back Away | Turn away from a point, then reverse slowly to it. |
| Pivot | Turn quickly on the spot to face a point: twice as fast as anything else turns. Tagged `steadyPlatform`. |
| Strafe | Move a short way without turning. Tagged `steadyPlatform`. |
| Lock On | Pick a hostile ship: stop, and keep facing it for 8s. Weapons are more accurate meanwhile. Tagged `steadyPlatform`. |
| Stand Off | Pick a hostile ship: for 9s, keep facing it, backing away to keep at least 8 units off (or the range it started at, if further). It never closes in. Tagged `steadyPlatform`. |
| Broadside | Turn to face the point, then a brisk move that swings side-on halfway (towards the nearest hostile) and straightens up by the end, sweeping the guns across whatever is beside the path. Tagged `steadyPlatform`. |
| Hold Fast | Uncommon, and not a maneuver, so it doesn't replace the one being flown or count as starting one. Only while a Gun Platform maneuver (one tagged `steadyPlatform`) is being flown: makes it last 6s longer, and weapons 10% more accurate until it ends. A maneuver that flies to a point or turns to a facing (Pivot, Strafe, Broadside) ends with the ship holding still there for the extra time, as Lock On does but with no target, so Momentum's follow-on window opens after the hold. Stacks if played again. Wants `steadyPlatform`: the payoff the style was missing. |
| Whip Round | Uncommon. The bridge between Slipstream and Gun Platform: needs at least 1 Momentum and spends all of it (drawing a card), to snap round onto a hostile ship (faster than Pivot) and hold it in the sights for 2s plus 1s per level spent, weapons 5% more accurate per level. Provides `steadyPlatform` (so Hold Fast can extend it) and wants `momentum`. |

### Slipstream

Momentum is gained by starting a Momentum card (one whose synergy provides or wants `momentum`) soon after the last maneuver ended, whatever that was: other styles' maneuvers don't quietly build it. Starting one while another is still being flown replaces it, and gains nothing (Snap Roll is the exception): the aim is to follow straight on, within 2s of the last one finishing. A ship sitting still loses a level every 3s (so the 2s to follow on in costs nothing), and a hit knocks one off. Every card that spends Momentum draws a card, so a burst of maneuvers that builds it up and cashes it in leaves something to keep going with. Each level makes maneuvers faster and the ship harder to hit, and counts towards helm's power when breaking free of a tractor beam. Helm sees its Momentum on the helm screen.

| Card | Kind | Effect |
|---|---|---|
| Burn | Builder | A fast straight move. +2 Momentum. |
| Thruster Kick | Builder | Cheap (1). A quick hop of 4-8 units to a point within 60 degrees ahead, so well off to one side, turning on the move. +1 Momentum: the card for keeping a chain going. |
| Zig-Zag | Route | Gentle swings from side to side towards a point, facing it (long, shallow legs, so it isn't jarring to watch). Longer moves have more legs, not wider ones. 25 evasion. |
| Sweep | Route | Curve anticlockwise or clockwise to a point, in an even arc, swinging round over the last part of it to finish facing the closest hostile. 20 evasion. |
| Sharp Turn | Route | Carry straight on for 5 units without turning first, then turn hard onto the point. 20 evasion, less than Zig-Zag. |
| Punch It | Payoff | Race to a point within 45 degrees of the way the ship faces, turning on the move. Fast, and faster with more evasion for each level of Momentum. Spends all of it, drawing a card for each level. |
| Drift | Payoff | Cut the engines: slide on the way the ship is moving, further with more Momentum, while turning to face a point. Spends all of it. |
| Juke | Payoff | Spend 2 Momentum on a sharp sidestep away from the nearest hostile. Every ship aiming at this one loses its aim: its Lock, and any shot a Cumbersome weapon is holding its aim for. Greyed out without the Momentum, as Drift is with none. |
| Snap Roll | Builder | Cheap (1), and only playable while another maneuver is being flown (greyed out otherwise). Cuts it short with a 0.9s flip to face back the way the ship is going (or the way it faced, if it's hardly moving), sliding on that way as it slows to a stop (no more than 2 units), turning through the side the nearest hostile is on: for shooting back at what it's leaving behind. 35 evasion. It counts as that maneuver ending: +1 Momentum as a follow-on would, and when it finishes the 2s window opens even though it's short, so Burn → Snap Roll → next maneuver chains. Cutting short another Snap Roll, or any maneuver too short to follow on from, gains nothing. Where Juke spends Momentum to sidestep and break enemies' aim, Snap Roll builds it, carries on the way the ship was going, and needs something to interrupt. |
| Overdrive | Builder | Rare, and not a maneuver. For 15s, every maneuver started gains an extra level of Momentum, and puts 1 Flux on the helm system for engineer to deal with. |

### Evasive Maneuvers

A choice of three set patterns, Alpha, Beta and Gamma, each 8s long and up to about 12 units across, looping back across their own paths, and ending in a known place and facing, never far from where they started: Alpha loops to starboard and carries on, Beta breaks to starboard and cuts back to beside its start, and Gamma hooks to port and comes back facing the way it came. High evasion while flying them, but the ship's own weapons are less accurate. It sits outside the three styles.

### Dogfighting

These are ship-targeted cards: dragging one over a hexagon on the helm map picks the nearest eligible ship to it and highlights it before the card is dropped (or, when playing it by tapping, before the hexagon is tapped again), and the server checks the choice again. They re-plan the ship's motion every moment while they last.

| Card | Effect |
|---|---|
| Orbit | Close to 7 units from the target and circle it at a steady 1.5 units a second for 20s (about two thirds of the way round), side-on to it. Gains Momentum as it goes. |
| Circle Strafe | Rare. Close to 6 units from the target and circle it at a steady 1.4 units a second for 14s (about half way round), facing it. |
| Interpose | For 8s, hold the point between a friendly ship and the hostile ship nearest it. Shots at the friendly ship hit you instead while you're in the way. |
| Shadow | For 8s, stay just behind the target, facing it. While you're in its rear arc, its evasion doesn't count against your weapons. |
| Work the Angle | Uncommon choice of bow, port or starboard: for 8s, keep 4 units off that side of the target, facing it. While within 45 degrees of straight out from that side, your weapons are 15% more accurate against the systems on it. Helm can't see which systems are where, so tactical has to call the side. |
| Slingshot | A location card: fly at the nearest hostile, whip round its far side, and out to the point, however close. +2 Momentum. |
| Attack Run | Make a pass at the target, facing it: in alongside it, then round behind it. Tactical has extra power meanwhile. |
| Pirouette | Rare. Spend 3 Momentum to dart in to 2 units from the target, swing half way round it (whichever way the ship is already going round it, or facing off the line to it, whatever way the target faces), facing it all the way, and stop on its far side, looking at the side of it opposite the one it started from. Where Attack Run and Shadow get behind a ship, Pirouette gets to its other side. Bridges Dogfighting and Slipstream. |

Each crew system is on one side of its ship: by default weapons at the bow, engines at the stern, sensors to port and engineering to starboard (a design can move one with its system setup's `side`). A system can be hit from anywhere but within 60 degrees of straight out from the opposite side, where tactical sees it as obscured: so a ship coming head-on can't hit the target's engines, which is what Shadow and Work the Angle are for. The hull and reactor are on no side. A vulnerability (a sub-target with an id of `system:vulnerabilityId`, added with `TacticalState.addVulnerability`, such as the weak point that science's projector opens) is on its system's side unless it says otherwise, and can only be hit from within 60 degrees of straight out from its own side, so it needs the helm to get the ship there. Work the Angle's bonus goes by the side the thing aimed at is on, so it works for a vulnerability on a different side to its system.

Brace moved to engineer, as Brace for Impact. Hard Brake, Hold Steady (merged into Lock On), Match Course, Evasive Pattern, Break Away and Hairpin were cut (Hairpin as Sharp Turn can already turn right round): Momentum now helps break a tractor beam instead, and Juke took Break Away's loss of aim.

## Tactical

Tactical's job is deciding what gets shot, with what, and when. Ships have two weapon slots, and holding a target in a firing arc for long takes a good helmsman, so nothing here depends on that.

**Shots.** Every weapon loads with some charge, and each shot uses a whole number of it, which its card gives along with its total: "Shots use 2 of 8 total charge, dealing 15 damage". The card leaves the number of shots for the player to work out, as that's one number too many, and a modifier's effect on it is clearest from the charge per shot. Any charge left over once it's short of another shot is spare. A loaded weapon loses a point of charge for every 30s it goes without firing, so its meter (a cell per point of charge, with the cells its next shot will use solid once it's loaded, and the rest hatched) always shows just what it has. A weapon that fires only one shot loads with a point or two to spare, so it can wait a little longer for its shot. A loaded weapon is discarded as soon as it hasn't enough charge for another shot, decay included, unless it's Energised, as that can still be topped up (the AI ejects one of those, as it never tops up a weapon), or Rechargeable, as that can be charged again. Modifiers work on any weapon, apart from High Yield, Low Yield, Proximity Fuse and Plasma Warhead (torpedoes only), and Dynamic Lensing and Capacitor Bypass (energy weapons only), and change its charge per shot or what it takes to load, or both, so some do more for one weapon than another: Capacitor Bypass gives a Laser Array half of what it takes to load, but a Siege Lance only a sixth. What makes a weapon stronger or weaker overall is a percentage, so it means the same to every weapon. What's added per hit for something wrong with the target (Exploit's negative effects) is a fixed amount, which favours weapons with lots of light shots. A few only go on some weapons for other reasons, which have to be plain from the card's own text, as a card that's refused is spent as charge instead: Overcharge is for a weapon with several shots, Disabling Shot and Cripple for one that uses 2 or more charge a shot, and Efficiency, Recharge and Phase Shift for one that doesn't already have what they give. Any modifier on the wrong kind of weapon is still worth its cost as charge, so the choice is between priming the weapon it suits and charging the one that's loaded. A ready weapon's slot says how many shots it has left, and the weapon's card shows what modifiers have done to its accuracy ("+30% accuracy"). That's only the weapon's own part of its chance to hit: the target's evasion is for science to find and pass on.

**Power.** Each level of tactical power above a weapon's cost adds 1 damage to each of its shots, going by the power there is as it fires, so there's a reason to keep power up once a weapon is slotted. At 5 power, a Laser Cannon (cost 3) does 17 a shot rather than 15. A weapon that costs 5 gets nothing, as those are the strongest already. The damage in the slotted card's text includes it, and "+2 damage" on its picture says how much of it there is. It isn't multiplied by Lock.

**Spending cards as charge.** Any of tactical's cards, apart from priority ones such as Flare, can be spent on a weapon's charge meter, for its cost in charge, and then does nothing else: a Hold Fire gives one weapon 2 charge, and no Lock. Until 2027, only weapons and modifiers could be, which left Alpha Strike's hands full of Lock cards with nothing to charge a weapon for the volley. The cards don't say so, as it's true of them all: while one is picked up, each meter with room is outlined, and pulses with the charge it would gain. Cards that can't be played, as the system is hacked, can't be spent either. A weapon takes one modifier, played on its card before it's given any charge, and anything else dropped on it goes on its meter. Once it has charge, everything goes on its meter. So every modifier is a choice: played on the weapon it does what it says, and on the meter it's only charge. Only science's Calculated Shot is worth something other than its cost there (`chargeValue`), as it costs nothing.

| Style | Feel | Resource | Synergy tag | Risk |
|---|---|---|---|---|
| **Gun Line** (reliable) | Keep weapons loaded and firing; win on tempo | weapon charge | `weaponCharge` | Low damage per shot |
| **Alpha Strike** (risky) | Build towards one volley that ends it | **Lock**, on tactical | `lock` | Lock fades, and the volley empties both weapons |
| **Saboteur** (technical) | Shots that leave something behind on the target | effects on the target | `sabotage` | Little damage of its own: needs someone to exploit it |

### Weapon effects

| Effect | What a hit does | Style | Carried by |
|---|---|---|---|
| **Jolting** | The ship hit is 15% less accurate for 3s, wherever the hit lands | Gun Line | Pulse Array |
| **Overloading** | Drains the target's shields twice as much | Gun Line | Ionic Surge |
| **Phasing** | The shields absorb half their usual share | Alpha Strike | Quantum Torpedo, Siege Lance, Phase Shift |
| **Cumbersome** | Once fired, it holds its aim for 2s before it shoots, unless helm holds steady. If the target leaves its arc or range first, or stops being hostile, the shot is called off, and the charge kept. Alpha Strike has to wait for it too | Alpha Strike | Siege Lance |
| **Irradiating** | The system hit takes 1 damage every 2s for 8s | Saboteur | Plasma Warhead |
| **Draining** | The system hit loses 1 power for 8s | Saboteur | Ion Wave |
| **Hacking** | The crew system hit can't play cards, or spend them on charge or repairs, for 4s (longer from Cripple) | Saboteur | Disabling Shot, Cripple |
| **Telemetry** | Science identifies the system hit, so tactical can aim at it. An unaimed hit lands on a crew system that science hasn't identified yet, if any are left. If science isn't scanning anything, it scans that system too | Saboteur | Telemetry Round |
| **Scrambling** | The system hit has its deck shuffled | enemies | Scrambler |
| **Corrupting** | The next 2 cards the system hit would draw become unstable, so they shuffle back into its deck once played | none | Nothing, since Nanite Torpedo became Disrupting |
| **Glitching** | A Glitch card goes in the crew system hit's hand, which damages it when played | Saboteur | Nanite Torpedo |
| **Blast** | Other ships within 4 take half the damage | none | Proximity Fuse |
| **Disrupting** | The system hit skips its next 2 card draws (Disrupted) | Saboteur, enemies | Nanite Torpedo, Disruptor Cannon |
| **Resonating** | The system hit takes 1 damage each time it draws, for 20s (Feedback) | enemies | Resonance Cannon |
| **Fracturing** | The system hit takes 25% more damage from everything, for 12s (Antiproton Residue) | enemies | Antiproton Beam |
| **Marking** | Shots aimed at the system hit are 20% more accurate, for 12s (Tetryon Saturation) | enemies | Tetryon Pulse |
| **Ensnaring** | The ship hit's maneuvers are 30% slower for 10s, wherever the hit lands (Graviton Drag) | enemies | Graviton Lance |

The deck otherwise comes round in order, so Scrambling and Corrupting are mostly for enemies to use on the crew: the engineer has to deal with a system whose cards no longer come in the order everyone knew. They were Dampening, Penetrating, Persistent, Disabling, Disrupting (a name the enemy weapons now use for something else) and Destabilizing (which made hand cards unstable), and Area, and Draining kept its name. Cumbersome and Corrupting share an initial, as do Draining and Disrupting.

The last five effects are only carried by enemy weapons, apart from the Nanite Torpedo's Disrupting, and each leaves an effect that already existed: a hit tops it up to that level, or starts its time over. Antiproton Residue, Tetryon Saturation and Graviton Drag are particle effects, so science's Catalyst cards work with them too.

### Basic

The starter weapons and stat modifiers belong to no style.

| Card | Cost | Effect |
|---|---|---|
| Laser Array | 2 | Short range, 270° arc (135° either side). 4 charge, 2 per shot: 2 shots of 12. Quick to ready, and only a target astern is out of its arc, but little damage for its charge. |
| Laser Cannon | 3 | Medium range, narrow arc (34° either side). 8 charge, 2 per shot: 4 shots of 15. More damage for its charge than the Array, if the helm keeps it pointed. |
| Fusion Torpedo | 3 | Long range. 4 charge, 3 per shot: 1 shot of 40, and a point to spare. |
| High Yield | 2 | Torpedoes only. 30% more damage: a Fusion Torpedo does 52. For its power it does about as much as firing another torpedo would, but in one harder hit. It used to take more charge as well, which made it a poor deal. |
| Precision Focus | 3 | 30% more accurate: enough to all but cancel a target's evasion. |
| Dynamic Lensing | 2 | Energy weapons only. A wider field of fire, by 40° either side: a Laser Cannon gets 74° either side, and a Laser Array reaches all but dead astern. |
| Extended Range | 2 | Reaches 10 units further, which its card gives as 6 cells: a Laser Cannon gets a Fusion Torpedo's range of 20, and a Laser Array 16. It was 5, which was rarely worth more than extra damage. |
| Proximity Fuse | 3 | Torpedoes only. Blast, and 15% more accurate. |

### Gun Line

| Card | Kind | Effect |
|---|---|---|
| Efficiency | Builder | Cost 2. Each shot uses half the charge, rounded up, but does 25% less damage. That's twice the shots for all three basic weapons (a Fusion Torpedo fires 2 of 30), so half as much damage again from the same charge, and a Quantum Torpedo or Siege Lance fires 2 as well. It's refused by a weapon that already uses 1 a shot. It took a point off instead, which gained the heavy weapons nothing. Without the drop in damage, it was the best choice for nearly any weapon. |
| Capacitor Bypass | Builder | Cost 1. Energy weapons only. Was Sub-Critical, which halved shots' charge and damage. The weapon gains 2 charge at once, enough for a Laser Array or Laser Cannon to fire a shot straight away, and a hair trigger: it can fire as soon as it has charge for a shot, and goes on charging, but each shot fired before it's full takes its charge off the weapon's total, shown hatched red on the meter. So a load gives no more shots than usual, only sooner, and unlike Recharge it adds nothing. Low Yield's counterpart. Without the charge, it cost a card for nothing but time. The AI only spends it as charge. |
| Low Yield | Builder | Cost 1. Torpedoes only. The torpedo needs 3 less charge to load, and gains 1 at once. It's 25% more accurate, but does 25% less damage. So any ordinary torpedo is ready to fire straight away, and against a target with 25% evasion it does as much on average as a full one: it's for nimble targets, where High Yield is for big, slow ones. It has no charge to spare, so it's lost if not fired within 30s. For when a shot is needed now, or there's nothing in hand to charge with: Power Cell gets more out of a torpedo, and High Yield is its opposite. A Quantum Torpedo still needs 2 more charge: it used to be readied outright too, and a Phasing shot of 38 for two cards beat everything else. Enemies use it a lot, and the AI holds it until its target is nearly in range. |
| Power Cell | Builder | Cost 1. The weapon gains 3 charge at once, and tactical draws a card. That leaves a Laser Array or Fusion Torpedo a point short of ready. (With 4, it readied either outright, for 1 power, and nothing else came close.) Without the draw, it did no more than spending any card that costs 3, so it was only for when power was low. Drawing two would leave more cards than it started with. The way to get more charge, where Capacitor Bypass is the way to fire sooner. On a meter it's only worth its cost, like any other card. |
| Autocharge | Builder | Cost 2. The weapon gains 1 charge every 4 seconds by itself, until it's fully charged (and again once recharged). More charge in all than Power Cell, but slow: 32s to fill a Laser Cannon on its own. Replaced Hot Swap, which moved charge from one weapon to the other, and was rarely worth it when players charge one weapon at a time. |
| Recharge | Builder | Cost 1. Makes a weapon Rechargeable: once it's used up, it can be charged one more time, instead of being discarded. It used to let the weapon be topped up at any time, which made any weapon last for good. |
| Sustained Fire | Payoff | Uncommon. Once the weapon fires, an effect on tactical (also Sustained Fire) makes every weapon 20% more accurate. Every shot from any weapon starts its time over. It carries on for weapons loaded later, until 30s pass without a shot, long enough to load another weapon, so it rewards keeping something firing. It used to build up a level with each shot, which took too much explaining for what it added. |
| Ionic Surge | Payoff | The weapon is Overloading, so its shots drain shields twice as much. At half as much again, it took as many cards to destroy a Heavy Cruiser as using no modifier. |
| Overcharge | Payoff | Uncommon, cost 4. For a weapon with several shots: all of them as one, twice as hard, so a Laser Cannon does 120. Firing it damages both the weapon's card and the Overcharge, so neither can be used again until it's repaired, which is the price of it. Torpedoes have High Yield instead, and a Siege Lance doing 180 Phasing would destroy a Flagship outright. A bridge to Alpha Strike. |
| Pulse Array | Payoff weapon | Uncommon. Medium range, wide arc, Jolting: 6 charge, 1 per shot: 6 shots of 7. Lots of light hits, so it makes the most of anything added to each shot, such as Exploit, but Efficiency can't go on it. |
| Photonic Cannon | Payoff weapon | Rare, cost 5. Long range and Rechargeable: 9 charge, 3 per shot: 3 shots of 25, then it can be charged once more for another 3. Counting what it costs to load, its first load does about as much damage for its power as a basic weapon's, and its second puts it a little ahead, as its card needn't be drawn again. It could once be topped up at any time, which let it be fed for good, for about twice a basic weapon's damage. Recharge is refused by it, as it would add nothing. |

### Alpha Strike

Heavy Cruisers and the Flagship can gain Lock on the crew's ship. Tactical is warned with an alarm as a ship locks on, then a higher pip for each level more, and that ship's target card says "Locked on you". While another target is on screen, a red tab at the side leads to it. A scan of a ship's tactical system says who it's aiming at.

Lock is held against one target ship. It's lost when another ship is locked, or the target is destroyed or lost from sensors, and each level fades 8s after Lock was last gained, though not while holding fire.

These cards are played on a ship: the first three on the one to lock, which is "your target" in their text, and Called Shot and Alpha Strike on the locked one, as no other lights up for them. Each can be spent on a weapon's charge instead. Until 2027, they weren't aimed, and acted on whichever ship was on tactical's screen, but that left nowhere to drop one to spend it without playing it. A card that can't be played just now, for want of a target, Lock or a charged shot, is outlined in red, and says what it needs in a red pop-out once zoomed in, as helm's and science's are.

| Card | Kind | Effect |
|---|---|---|
| Acquire Lock | Builder | +1 Lock on your target. Each level makes every shot at it 10% more accurate. It isn't a modifier, as it would take the place of the weapon's only one, and the Lock could fade before the weapon was charged. |
| Hold Fire | Builder | Cost 2. For 6s, weapons can't fire, and Lock doesn't fade. When it ends, +2 Lock on your target. It used to need Lock already, which often lost a level before it ended. |
| Paint Target | Builder | Cost 3. For 12s, +1 Lock on your target every 3s that it's in the arc and range of a weapon in a slot, charged or not. It used to need helm to be flying a Gun Platform maneuver, which its card couldn't explain. It cost 1 at first, the same as Acquire Lock, for up to four times the Lock, with a condition that is usually met anyway. |
| Focus Fire | Payoff | Uncommon. A modifier: the weapon's shots do 15% more damage per level of Lock on their target, so as much as High Yield with 2, and 75% more with all 5. It doesn't spend the Lock. It used to, on every shot, but Lock can't be built up again between shots, so only the first was worth much. |
| Called Shot | Payoff | Uncommon. Spend 1 Lock: for the next shot at the locked ship (within 10s), every one of its crew systems can be aimed at, even from the far side of the ship, which science's scans don't allow. Provides `sabotage` too, as it opens a ship's systems to Saboteur's aimed shots. |
| Alpha Strike | Payoff | Rare, cost 3. Fire every shot that weapons have charge for at the locked ship, including weapons that haven't been fully charged, and use them up. One without charge for a shot is left alone. Spend all Lock: for each level, every shot does 20% more damage, so twice as much with all 5, and shields absorb 15% less of it, so only a quarter of the usual with all 5. They get Lock's accuracy too. That's added to Focus Fire's bonus, for a weapon with both. Helm's Juke is the counter to it, dropping any Lock on its ship. A Siege Lance holds its aim before joining in, and still gets the bonus, but if its shot is called off, the Lock is gone. It cost 4 for a while, as the strongest thing tactical can fire, but decks with it then won less than the same deck with a Laser Cannon in its place: there was often no power to play it. Weapons also had to be fully charged, so a volley waited on Lock, two full weapons and this card all at once. Now they can be held short of full, where their charge doesn't drain, until it's drawn. More damage per Lock made no difference, as volleys mostly did more than the target had left. Getting past shields is for big ships, which are mostly shield: ordinary fire has to wear it down, so it's a payoff that firing each weapon as it's ready doesn't have. One with a Siege Lance can destroy an undamaged Flagship outright with 2 or 3 levels of Lock, where it needed 3 or 4 before. |
| Full Spread | Payoff | Uncommon, cost 4. One volley of three shots, each 25% less accurate, for the charge of two. Lock makes up for the accuracy. It was 10% weaker and 15% less accurate, for two and a half shots' charge, which took too much explaining. Took in Rapid Fire. Enemies use it. |
| Phase Shift | Payoff | The weapon is Phasing, but does 25% less damage. It used a point more charge per shot, which halved a Laser Cannon's shots, but cost a Fusion Torpedo nothing. Refused by weapons that are Phasing already. |
| Quantum Torpedo | Payoff weapon | Uncommon, cost 4. Long range, Phasing: 6 charge, 5 per shot: 1 shot of 50. A step up from the Fusion Torpedo, quick enough to use often. |
| Siege Lance | Payoff weapon | Rare, cost 5. Long range, narrow, Cumbersome and Phasing: 12 charge, 10 per shot: 1 shot of 90, and two points to spare. The heaviest hit there is, and the slowest to load. |

Helm's Lock On and Whip Round are what make the style work.

### Saboteur

| Card | Kind | Effect |
|---|---|---|
| Tractor Beam | Builder weapon | Uncommon. *Energised*: loads fully charged and can be topped up at any time. Once fired, it holds the target while its charge runs down (about 8s from full). The target is *Restrained*, a keyword explained beside the card: its maneuver is cut short and its maneuvers heavily slowed. Yours are slowed a little, and you gain a Lock on it. Everyone's viewscreen shows the beam for as long as it holds. Tactical can keep it up by dropping cards on its slot, which says how long it'll hold for, but can't fire it again meanwhile. The held ship breaks free if it starts a maneuver while its helm's power plus its Momentum is more than the holder's tactical power; Draining its helm keeps it held. Helm can't see whether it would break free, but science can. Wants `weaponCharge`. |
| Ion Wave | Builder weapon | Uncommon. Medium range, Draining: 6 charge, 3 per shot: 2 shots of 12. |
| Nanite Torpedo | Builder weapon | Uncommon. Long range torpedo, Disrupting and Glitching: 4 charge, 3 per shot: 1 shot of 20. It was Corrupting, which left nothing on the system for Exploit or Cripple to count. The Flagship carries it. |
| Plasma Warhead | Builder | Torpedoes only. The weapon is Irradiating, and does 25% less damage, so a Fusion Torpedo matches the enemies' Plasma Torpedo. |
| Telemetry Round | Builder | The weapon has Telemetry, so tactical can find systems to aim at without waiting for science. Each unaimed hit finds a new one, so a Laser Cannon can identify all four with one load. Its hits used to land anywhere, as other unaimed hits do, so many taught science nothing. |
| Disabling Shot | Builder | Uncommon. The weapon is Hacking, and its hits damage the system they land on, but not the hull. Only for a weapon that uses 2 or more charge a shot, as a Pulse Array's six shots could keep a system hacked for over 20s. |
| Exploit | Payoff | Uncommon. An aimed shot does 6 more damage for each negative effect on the system it hits. |
| Cripple | Payoff | Uncommon. An aimed shot hacks the system for 4s for each negative effect on it. Being hacked is one, so each shot after the first counts it too. Only for a weapon that uses 2 or more charge a shot, like Disabling Shot. |

### Enemy weapons

Marked `enemyOnly`, so shops never sell them and the crew is never given them: they're for enemy ship designs' decks. Each has a weapon effect built in, and all but the Scrambler, which leaves nothing on the system to exploit, provide `sabotage`. They're on the card range like any other card.

| Card | Cost | Effect |
|---|---|---|
| Scrambler | 3 | Medium range, Scrambling: 4 charge, 2 per shot: 2 shots of 10. Drones carry it. It was Saboteur's, but an AI ship plays as well from a shuffled deck. |
| Disruptor Cannon | 3 | Medium range, Disrupting: 8 charge, 2 per shot: 4 shots of 12. |
| Resonance Cannon | 3 | Medium range, Resonating: 6 charge, 3 per shot: 2 shots of 12. |
| Antiproton Beam | 3 | Long range, narrow arc, Fracturing: 6 charge, 2 per shot: 3 shots of 12. |
| Tetryon Pulse | 2 | Medium range, wide arc, Marking: 6 charge, 2 per shot: 3 shots of 8. |
| Graviton Lance | 3 | Long range, narrow arc, Ensnaring: 6 charge, 3 per shot: 2 shots of 14. |
| Plasma Torpedo | 3 | Long range torpedo, Irradiating: 4 charge, 3 per shot: 1 shot of 30. |
| Viral Torpedo | 3 | Long range torpedo, Hacking: 4 charge, 3 per shot: 1 shot of 20. |

The Fighter carries a Plasma Torpedo in place of its Fusion Torpedo, the Heavy Cruiser a Tetryon Pulse and a Viral Torpedo, the Flagship a Disruptor Cannon, an Antiproton Beam and a Nanite Torpedo (and both an Acquire Lock), Drones a Scrambler, and Quiet Running's pickets a Graviton Lance alongside their cannon. Nothing carries the Resonance Cannon yet.

### Cut and moved

High Intensity went into High Yield, Projectile Maneuverability into Precision Focus and Dynamic Lensing (which was Lensing Enhancement), Extended Use into Efficiency, and Rapid Fire into Full Spread. Tracer Round is now Telemetry Round. Flare is only dealt by Quiet Running, so shops no longer sell it (cards marked `encounterOnly`). Most modifiers no longer need a torpedo or an energy weapon (some got the restriction back, as a card that can't prime the loaded weapon still charges it), and `energyWeapon` and `torpedoWeapon` are only traits now (shields can be tuned against them), not synergy tags.

## Science

Science's job is knowing things first, and turning what it knows into an opening.

| Style | Feel | Resource | Synergy tag | Risk |
|---|---|---|---|---|
| **Analyst** (reliable) | Every scan teaches something that can be spent later | **Insight**, on science | `insight` | Low: Insight is kept between targets |
| **Catalyst** (risky) | Soak one system in particles, then set them off | particle effects on the target | `particles` | Particles decay, and the payoff uses them all up |
| **Ghost** (technical) | Be somewhere other than where they're looking | none: who the hostile ships are aiming at, which a scan of their tactical system shows | `ghost` | Firing gives a hidden ship away, so tactical has to choose when to stop waiting |

### Analyst (built)

Insight is gained whenever science scans a system (+1) or finds a vulnerability (+2), up to 5. A vulnerability that's been found can't be found again until its weak point has been hit (see "Vulnerabilities", below).

**Scan cards do what they do every time.** Playing one on a system starts a scan of it. Playing another on the system being scanned finds its vulnerability, if there's one left to find. Either way the card's own effect happens too, and once there's nothing left to find it can still be played for that alone, for no Insight. A scan shows what its system is doing now, with any harmful effects beside its name. An engineer scan shows every effect on all six systems. Nothing shows a hand: until 2027 a second scan card could read one, and was dropped as one thing too many on the screen.

| Card | Kind | Effect |
|---|---|---|
| Deep Scan | Builder | A scan card: +1 extra Insight for each harmful effect on the system. |
| Eureka | Payoff | Spend 3 Insight: start a weak point worth 50% on the system being scanned, with no projector. |
| Predictive Model | Payoff | Spend 2 Insight: the scanned ship's shots are 50% less accurate for 12s. |
| Cross-reference | Builder | A scan card: +2 extra Insight if the system had been identified already. |
| Firing Solution | Payoff | Spend 2 Insight: tactical gets an expendable card (Calculated Shot), a free modifier that makes a weapon's next shot 60% more accurate. Like any modifier it goes on a weapon before it's charged, so that's its first shot. On a meter it's worth 2 charge. |
| Plotted Course | Payoff | Spend 2 Insight, with a ship scanned: helm gets an expendable, fast, high-evasion maneuver. |

Existing cards that fit: Passive Scan, Coherent Beam Scan, Inverted Pulse Scan, Phased Burst Scan.

### Catalyst (built)

The particle effects are the ones that scan cards and the projector leave on a system: Antiproton Residue, Tetryon Saturation, Chroniton Saturation, Polaron Bombardment, Graviton Drag and Chroniton Echo.

| Card | Kind | Effect |
|---|---|---|
| Phased Chroniton Scan | Builder | A scan card: leaves a Chroniton Echo on the system, a particle effect that starts the time over on every particle effect there after 5s, unless it's cut short first. |
| Half-life | Builder | For 30s, particle effects on the system being scanned don't run down. |
| Saturate | Builder | Double the level of every particle effect on the system being scanned (Chroniton Saturation and Chroniton Echo have none). |
| Catalyse | Payoff | Remove every particle effect from the system being scanned. It takes 1 damage for each one removed, which Antiproton Residue adds to, so it's best saved until there are several. |
| Cross-reaction | Payoff | If the system being scanned has two different particle effects, it loses all power for 8s. |

Existing cards that fit: the four substance scans, Inverted Antiproton Scan, Coherent Tetryon Scan. Tetryon Scan also scrambles the ship's shields. That shows on its hull, and the 15% Tetryon Saturation on the scanned system, so that an engineer can see and purge each where it does its harm.

### Ghost (built)

| Card | Kind | Effect |
|---|---|---|
| Jam | Builder | In the starting deck. Hostile ships lose sight of this ship for 8s, or until it fires (weapons or projector). They drop it as a target, and can't scan it. |
| Sensor Ghost | Builder | Leave a decoy where the ship is for 15s, flying on the way the ship was going. Hostile ships, crewed or not, take it for the ship until they shoot or scan it, when it vanishes. AI ships prefer it to a real ship, unless it's much further away (`GHOST_BONUS`). |
| Ghost Fleet | Builder | Rare. Leave two ghosts, flying off to either side. |
| Passive Listen | Builder | A scan card: makes Jam last 4s longer. |
| Active Ping | Either | A scan card that identifies every system on the target. For 10s, every hostile ship in range knows where this ship is, even beyond its sensors. If it has any ghosts, they learn where those are instead, and a Jam goes on. |
| Ambush | Payoff | For 6s, this ship's shots do 50% more damage to ships that aren't aiming at it. |
| Backlash | Payoff | For 15s, any system that shoots or scans one of this ship's ghosts loses 2 power for 10s. That's Polaron Bombardment, a particle effect, so Catalyst can use it. |

Nothing here has a meter or a control of its own. While the ship is hidden, each of tactical's weapons that's ready to fire counts down how long it will stay that way, in science's blue, as firing ends it. What to ask for is who they're aiming at now, and whether tactical can hold fire. Numbers are first guesses. AI ships don't play any of these but the scans, and none carries one.

### The projector (built)

It was called the deflector, and still is in the code.

The projector is science's finisher in every style. Rather than eighty separate effects, each of its three parts has a meaning, and one resolver puts them together (the numbers are in `deflectorParts.shared.ts`):

- **Substance is what it does.** Antiproton: damage taken. Tetryon: shields and accuracy. Chroniton: card draws. Polaron: power. Graviton: movement.
- **Delivery is its shape.** Beam: one system, strongly. Pulse: every system of one ship, weakly. Burst: everything near this ship. Field: an oval zone left around the target, which keeps affecting ships inside it for a while.
- **Modifier is its twist.** Modulated: as it is. Phased: ignores shields (the others are weakened by up to half by the target's shields). Coherent: lasts longer. Inverted: the opposite effect, on friendly ships.

Once fired, it takes 10 seconds to cool down (`deflectorCooldownDuration`, a guess to be playtested) before it can be fired again, whoever's ship it is. A ring takes the place of its card on science's screen until then, but its slots can be loaded in the meantime.

### Vulnerabilities (built)

Finding a vulnerability tells science, and only science, a projector that the system is weak to: a modifier, a substance and a delivery, such as Phased Chroniton Burst. It belongs to the ship that has it (`Ship.getWeakness`), so everyone who looks finds the same one. It's picked at random from the 36 combinations with nothing an empty slot gives (Modulated, Graviton, Field), whatever is in anyone's deck, so lacking a part is a reason to buy a card with it. The starting deck can build 27 of them, and two parts of the other nine.

- **Opening it.** A projector that hits the ship while science is scanning that system starts a weak point forming there, on the system's side. It goes by the ship, not by which of its systems are hit, so a projector with a part missing still counts for the parts it has.
- **Inverted projectors count too.** They act on friendly ships, usually just the crew's own, so they open the ship they would have hit if they weren't Inverted: the crew get a boost and a weak point, but the enemy doesn't get the usual harmful effect.
- **Eureka needs no projector.** It starts one worth 50% straight away, whatever the system is weak to, for 3 Insight.
- **It gives warning, then has a time limit.** The weak point takes 5 seconds to form (`weakPointFormingDuration`), when it can be seen but not hit, then stays open for 20 (`weakPointOpenDuration`). Those times are guesses, to be playtested. If it closes without being hit, science can open it again with what it found. A better match raises the bonus of one that's forming or open, without changing how long it has left.
- **The payoff is tactical's.** The next shot to hit the weak point does 25%, 50% or 100% more damage, for one, two or three matching parts (`weakPointDamageBonuses`). A shot that misses, or is intercepted, doesn't use it up. A weak point can only be hit from off its own side, so it wants the helm's help too.
- **Hitting it uses the weakness up.** The system is then weak to something new, for everyone, and there's another vulnerability to find.
- **Both sides see it, by the same rules for every ship.** It's a negative effect on the target's own system (`weakPointForming`, then `weakPoint`). Every other ship's tactical can aim at it, whoever opened it, and it counts for Exploit and Cripple. The crew it's on only see it as an effect on the engineer's tile, whose description names the side. The viewscreen doesn't announce it: spotting it, and telling the others, is the engineer's job. They can Purge it, which takes a weak point before any other effect, or have helm turn that side away. It can't be moved to another system.
- **Exempt ships.** An encounter can set `hasVulnerabilities` to false on a ship, as Standing Orders does with its platform, where the projector already has another job.
- **Only the Flagship, and Fever Ship's *Ostler* with the update in her science, do it to the crew.** An AI ship's science deck decides whether it looks for weaknesses: it does if any card in it has a projector part (`ScienceState.hasDeflectorParts`), and leaves them alone if none does, as with a deck of Passive Scans. The more parts its deck has, the better it can match. One that looks goes for the weakness of a system whose side it's off, loads whatever matches, and fires once two parts do, or after 12 seconds with one (`HOLD_OUT_MS`). It only opens one weak point at a time, and only while it's off that side, so turning away puts it off. Its tactical then goes for the weak point. Any other AI ship, friend or foe, never aims at one, so it doesn't use up a weak point that someone else opened.
- **What a design needs for it:** besides the cards, enough science power, as a projector costs 2 to 5. So giving a ship a scan card for its mark alone also has it look for weaknesses. The Flagship's science has every part, and 4 power before any help from its engineer.

## Across stations

A few, not many: about a third of a deck should be better when someone else acts (see `encounter-design.md`), and most of that should come from styles meeting, not from cards that name another station. All are built.

| Card | Station | Style | Effect |
|---|---|---|---|
| Priority Feed | Engineer | any | The target system draws a card now. |
| Reroute, Split Feed | Engineer | Dispatch | The next 4 reactor cards make the target system draw, instead of or as well as their own. |
| Flood | Engineer | Dispatch | The target system draws until its hand is full. |
| Expedite | Engineer | Dispatch | Choose which card a system draws next. |
| Triage | Engineer | any | Choose which of a system's cards is the damaged one. |
| Fabricate | Engineer | Dispatch | Put an expendable copy of the top card of a system's deck into that station's hand. |
| Firing Solution | Science | Analyst | Tactical gets an expendable accuracy card (above). |
| Plotted Course | Science | Analyst | Helm gets an expendable, fast, high-evasion maneuver (aimed by helm, rather than flying automatically to the scanned ship's blind side). |
| Attack Run | Helm | Dogfighting | While this maneuver lasts, tactical has 1 more power. |
| Telemetry Round | Tactical | Saboteur | A weapon modifier: a hit identifies that system for science and tactical, with no scan card, and without taking science off what it's scanning. |
| Paint Target | Tactical | Alpha Strike | Lock builds while the target is in a weapon's arc and range, so helm keeping it there, as Gun Platform does best, feeds tactical's Lock. |

**Considered and dropped: All Hands,** a card in every station's deck, with something big happening if all four are played within 5s. It would sit around in everyone's deck, and there's no natural answer to what it does. An elite encounter could deal out something like it, as Quarantine Gate does its keys, since the situation then says what it's for.

### Where styles meet

| One station's style | Another's | Why |
|---|---|---|
| Helm: Gun Platform | Tactical: Alpha Strike | Lock On keeps the target in arc while Lock builds, and its accuracy makes the volley land. |
| Helm: Dogfighting | Tactical: Saboteur | Tactical picks the system and calls its side, and Work the Angle or Shadow gets the ship there. |
| Helm: Slipstream | Tactical: Gun Line | Wide arcs and cheap shots suit a ship that never stops. |
| Engineer: Reserve | Tactical: Alpha Strike | Discharge on tactical pays for the cards the volley needs. |
| Engineer: Dispatch | Tactical: Alpha Strike | Expedite finds the weapon the volley needs, and Reroute brings the cards to charge it. |
| Engineer: Redline | Helm: Slipstream | Both are living on borrowed time, and Hot Start keeps maneuvers coming. |
| Science: Catalyst | Tactical: Saboteur | Exploit counts the particles science has left behind, and Phased Chroniton Scan keeps them there for longer. |
| Science: Analyst | Helm: Gun Platform | Predictive Model covers the evasion that Lock On gives up. |
| Science: Ghost | Engineer: Reserve | Jam and Run Quiet are the same plan: go unseen, and build up for when that ends. |
| Science: Ghost | Tactical: Alpha Strike | Hold Fire keeps Jam from being given away while Lock builds, then Ambush makes the volley count for more. |
