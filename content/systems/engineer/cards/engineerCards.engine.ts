import { SystemEffectCategory } from 'common-data/features/ships/types/SystemEffectDefinition';
import { LeveledSystemEffectType, SystemEffectType } from 'common-data/features/ships/utils/systemEffectDefinitions';
import { distributePowerEvaluator, powerBoostEvaluator } from 'engine/ai/evaluators/engineer';
import { feedNextReactorCards } from 'engine/cards/reactorFeed';
import { defineEngineCards } from 'engine/content/EngineContent';
import { getSystemEffectDefinition } from 'engine/effects/getEngineSystemEffectDefinition';
import { CooldownState } from 'engine/state/CooldownState';
import { CrewSystemState } from 'engine/state/systems/CrewSystemState';
import { EngineerSystemTile } from 'engine/state/systems/engineer/EngineerSystemTile';
import { autoDestructConfirmationsNeeded, chargeMaxLevel, transferPowerRange, cards as sharedCards } from './engineerCards.shared';

type SavedEffect = { type: SystemEffectType; level: number; progress: CooldownState | null; lastTickTime: number };

/**
 * The effects that no card can move or copy to another system, as well as any that can't be removed: banking power, emergency power and burning out do something when they're removed,
 * Ground Out would do away with an auto-destruct request or countdown, as the hull can't have one, a cannibalised system is where its parts came from, and a weak point is in the system whose weakness opened it.
 */
const untransferable: ReadonlySet<SystemEffectType> = new Set([
    'resetting', 'relocating', 'bankingPower', 'burningOut', 'autoDestructRequested', 'autoDestructing', 'cannibalised', 'emergencyPower', 'weakPointForming', 'weakPoint',
]);

/** The effects that are one end of a power transfer between systems, which only make sense paired with the other end, so they aren't moved or copied either. */
const powerLinked: ReadonlySet<SystemEffectType> = new Set([
    'distributePowerLoss', 'distributePowerGain', 'drawPowerGain', 'drawPowerLoss', 'divertAllPowerGain', 'divertAllPowerLoss',
    'divertHelmGain', 'divertHelmLoss', 'divertScienceGain', 'divertScienceLoss', 'divertTacticalGain', 'divertTacticalLoss',
]);

/** Whether the Shunt, Daisy Chain and Ground Out cards can move or copy an effect to another system, if that system can have it. */
function isTransferable(type: SystemEffectType): boolean {
    return !untransferable.has(type) && !powerLinked.has(type) && !getSystemEffectDefinition(type).unremovable;
}

/** Note the type, level, cooldown and last tick of each of a system's effects that the filter accepts. */
function saveEffects(system: EngineerSystemTile, filter: (effect: EngineerSystemTile['effects'][number]) => boolean): SavedEffect[] {
    return system.effects
        .filter(filter)
        .map(e => ({ type: e.type, level: e.level, progress: e.progress, lastTickTime: e.lastTickTime }));
}

/**
 * Apply a set of saved effects onto a system, consolidating leveled effects where they already exist.
 * Used by the cards that transfer effects between systems while preserving cooldowns.
 */
function applySwappedEffects(system: EngineerSystemTile, effects: SavedEffect[]) {
    for (const saved of effects) {
        if (system.hasEffect(saved.type)) {
            // Consolidate: increase level of existing effect.
            const def = getSystemEffectDefinition(saved.type);
            if (def.usesLevels) {
                system.adjustEffectLevel(saved.type as LeveledSystemEffectType, saved.level);
            }
            // Keep the longer-lasting cooldown.
            const existing = system.effects.find(e => e.type === saved.type);
            if (existing && saved.progress) {
                if (!existing.progress || saved.progress.endTime > existing.progress.endTime) {
                    existing.progress = saved.progress;
                }
            }
        } else {
            system.addEffect(saved.type, saved.level);
            // Override cooldown with preserved one, and keep to when it was due to tick.
            const added = system.effects.find(e => e.type === saved.type);
            if (added) {
                added.lastTickTime = saved.lastTickTime;
                if (saved.progress) {
                    added.progress = saved.progress;
                }
            }
        }
    }
}

/** Take all the Charge from a system, and return how much there was. */
function spendAllCharge(system: EngineerSystemTile): number {
    const level = system.getEffectLevel('charge');
    system.removeEffect('charge', 'expired');
    return level;
}

/** Take all the Flux from a system, and return how much there was. */
function spendAllFlux(system: EngineerSystemTile): number {
    const level = system.getEffectLevel('flux');
    system.removeEffect('flux', 'expired');
    return level;
}

/** Have a system draw that many cards from its deck, as it does when the reactor powers it. */
function drawCards(system: EngineerSystemTile, count: number) {
    for (let i = 0; i < count; i++) {
        system.systemState.scheduledDraw.invoke();
    }
}

/** Give the engineer Feedback, the price of making other systems draw more. Adds to any that's already there, and starts its time over. */
function gainFeedback(engineer: EngineerSystemTile, level: number) {
    engineer.adjustEffectLevel('feedback', level);
    engineer.addEffect('feedback');
}

export const cards = defineEngineCards(sharedCards, {
    auxPower: {
        aiEvaluator: powerBoostEvaluator('auxPower', 30, 'auxPower'),
        play: (_world, _ship, system) => {
            return system.addEffect('auxPower');
        },
    },
    swapSystems: {
        synergy: { provides: ['layout'] },
    },
    swapHorizontal: {
        play: (_world, ship, system) => {
            const systemIndex = ship.engineerState.systems.indexOf(system);
            const otherSystemIndex = systemIndex % 2 == 0 ? systemIndex + 1 : systemIndex - 1;
            const otherSystem = ship.engineerState.systems[otherSystemIndex];
            ship.engineerState.systems[systemIndex] = otherSystem;
            ship.engineerState.systems[otherSystemIndex] = system;
            return true;
        },
    },
    swapUp: {
        play: (_world, ship, system) => {
            const systemIndex = ship.engineerState.systems.indexOf(system);
            if (systemIndex < 2) {
                return false;
            }

            const otherSystemIndex = systemIndex - 2;
            const otherSystem = ship.engineerState.systems[otherSystemIndex];
            ship.engineerState.systems[systemIndex] = otherSystem;
            ship.engineerState.systems[otherSystemIndex] = system;
            return true;
        },
    },
    swapDown: {
        play: (_world, ship, system) => {
            const systemIndex = ship.engineerState.systems.indexOf(system);
            if (systemIndex >= 4) {
                return false;
            }

            const otherSystemIndex = systemIndex + 2;
            const otherSystem = ship.engineerState.systems[otherSystemIndex];
            ship.engineerState.systems[systemIndex] = otherSystem;
            ship.engineerState.systems[otherSystemIndex] = system;
            return true;
        },
    },
    purge: {
        synergy: { wants: ['flux'] },
        play: (_world, _ship, system) => {
            const removable = system.effects.filter((e) => {
                const { category, unremovable } = getSystemEffectDefinition(e.type);
                return category === SystemEffectCategory.Negative && !unremovable;
            });

            // A weak point goes first, as closing it in time is worth more than whatever has been there longest.
            const negativeEffect = removable.find(({ type }) => type === 'weakPoint' || type === 'weakPointForming') ?? removable[0];

            if (!negativeEffect) {
                return false;
            }

            system.removeEffect(negativeEffect.type, 'early');
            return true;
        },
    },
    reset: {
        synergy: { wants: ['flux'] },
        play: (_world, _ship, system) => {
            system.addEffect('resetting');
            return true;
        },
    },
    extendShields: {
        play: (_world, ship) => {
            // Playing it again while it's running starts its time over, as adding an effect that's already there does.
            ship.engineerState.getTile('hull').addEffect('shieldsExtended');
            return true;
        },
    },
    transferPower: {
        play: (_world, ship) => {
            const receiver = ship.nearestFriendlyShip(transferPowerRange);
            if (!receiver) {
                return false;
            }

            // Playing it again while it's running starts its time over, as adding an effect that's already there does.
            receiver.engineerState.getTile('hull').addEffect('powerReceived');
            return true;
        },
    },
    runQuiet: {
        synergy: { provides: ['charge'] },
        play: (_world, _ship, system) => {
            // The same card brings it back.
            return system.hasEffect('runningQuiet')
                ? system.removeEffect('runningQuiet', 'early')
                : system.addEffect('runningQuiet');
        },
    },
    focusShields: {
        play: (_world, ship, system) => {
            if (system.system === 'hull') {
                return false;
            }

            system.addEffect('shieldFocus');

            for (const otherSystem of ship.engineerState.systems) {
                if (otherSystem !== system && otherSystem.system !== 'hull') {
                    otherSystem.addEffect('shieldReduced');
                }
            }
            return true;
        },
    },
    relocateSystem: {
        synergy: { provides: ['layout'] },
        play: (_world, ship, system) => {
            const alreadyRelocating = ship.engineerState.systems.some(s => s.effects.some(e => e.type === 'relocating'));
            if (alreadyRelocating) {
                return false;
            }

            system.addEffect('relocating');
            ship.engineerState.addFollowUpCard('relocateHere');
            return true;
        },
    },
    relocateHere: {
        play: (_world, ship, system) => {
            if (system.effects.some(e => e.type === 'relocating')) {
                return false;
            }

            const relocatingSystem = ship.engineerState.systems.find(s => s.effects.some(e => e.type === 'relocating'));
            if (!relocatingSystem) {
                return false;
            }

            const systemIndex = ship.engineerState.systems.indexOf(system);
            const relocatingIndex = ship.engineerState.systems.indexOf(relocatingSystem);
            ship.engineerState.systems[systemIndex] = relocatingSystem;
            ship.engineerState.systems[relocatingIndex] = system;
            relocatingSystem.removeEffect('relocating', 'early');
            return true;
        },
    },
    sustain: {
        play: (world, _ship, system) => {
            const currentTime = world.currentTime;
            let restarted = false;
            for (const effect of system.effects) {
                const def = getSystemEffectDefinition(effect.type);
                if (effect.progress && !def.unremovable) {
                    const duration = def.duration ?? (effect.progress.endTime - effect.progress.startTime);
                    effect.progress = new CooldownState(currentTime, currentTime + duration);
                    if (def.tickInterval) {
                        effect.lastTickTime = currentTime;
                    }
                    restarted = true;
                }
            }

            // Others may be showing how long an effect has left, such as a weak point.
            system.scienceScanDataChanged.invoke();
            return restarted;
        },
    },
    distributePower: {
        aiEvaluator: distributePowerEvaluator('distributePower'),
        play: (_world, ship, system, parameters) => {
            const systemIndex = ship.engineerState.systems.indexOf(system);
            const adjacent = ship.engineerState.getAdjacentSystems(systemIndex);
            const powerChange = parameters.powerChange;
            system.addEffect('distributePowerLoss', powerChange * adjacent.length);

            // Increase each adjacent system's power by powerChange.
            for (const adj of adjacent) {
                adj.addEffect('distributePowerGain', powerChange);
            }
            return true;
        },
    },
    drawPower: {
        aiEvaluator: powerBoostEvaluator('drawPower', 25),
        play: (_world, ship, system, parameters) => {
            const systemIndex = ship.engineerState.systems.indexOf(system);
            const adjacent = ship.engineerState.getAdjacentSystems(systemIndex);
            const powerChange = parameters.powerChange;
            system.addEffect('drawPowerGain', powerChange * adjacent.length);

            // Decrease each adjacent system's power by powerChange.
            for (const adj of adjacent) {
                adj.addEffect('drawPowerLoss', powerChange);
            }
            return true;
        },
    },
    divertAllPower: {
        play: (_world, ship, system, parameters) => {
            const lossPerSystem = parameters.lossPerSystem;
            const targetGain = parameters.targetGain;

            // All other systems lose power.
            for (const otherSystem of ship.engineerState.systems) {
                if (otherSystem !== system) {
                    otherSystem.addEffect('divertAllPowerLoss', lossPerSystem);
                }
            }

            // Target system gains power.
            system.addEffect('divertAllPowerGain', targetGain);
            return true;
        },
    },
    divertHelm: {
        play: (_world, ship, system, parameters) => {
            if (system.system === 'helm') {
                return false;
            }
            const helmTile = ship.engineerState.getTile('helm');
            const maxAmount = parameters.maxAmount;
            const amount = Math.min(maxAmount, helmTile.power);
            if (amount <= 0) {
                return false;
            }
            helmTile.addEffect('divertHelmLoss', amount);
            system.addEffect('divertHelmGain', amount);
            return true;
        },
    },
    divertScience: {
        play: (_world, ship, system, parameters) => {
            if (system.system === 'science') {
                return false;
            }
            const scienceTile = ship.engineerState.getTile('science');
            const maxAmount = parameters.maxAmount;
            const amount = Math.min(maxAmount, scienceTile.power);
            if (amount <= 0) {
                return false;
            }
            scienceTile.addEffect('divertScienceLoss', amount);
            system.addEffect('divertScienceGain', amount);
            return true;
        },
    },
    divertTactical: {
        play: (_world, ship, system, parameters) => {
            if (system.system === 'tactical') {
                return false;
            }
            const tacticalTile = ship.engineerState.getTile('tactical');
            const maxAmount = parameters.maxAmount;
            const amount = Math.min(maxAmount, tacticalTile.power);
            if (amount <= 0) {
                return false;
            }
            tacticalTile.addEffect('divertTacticalLoss', amount);
            system.addEffect('divertTacticalGain', amount);
            return true;
        },
    },
    shunt: {
        play: (_world, ship, system) => {
            const systemIndex = ship.engineerState.systems.indexOf(system);
            const neighborIndex = systemIndex ^ 1;
            const neighbor = ship.engineerState.systems[neighborIndex];

            // Save transferable effects from both systems. Any that the other one can't have stay where they are.
            const canMove = (type: SystemEffectType) => isTransferable(type) && system.canHaveEffect(type) && neighbor.canHaveEffect(type);
            const systemEffects = saveEffects(system, e => canMove(e.type));
            const neighborEffects = saveEffects(neighbor, e => canMove(e.type));

            // Remove transferable effects from both systems. This undoes power adjustments etc., but they haven't ended, so nothing else they'd do then happens.
            for (const e of systemEffects) {
                system.removeEffect(e.type, 'cleared');
            }
            for (const e of neighborEffects) {
                neighbor.removeEffect(e.type, 'cleared');
            }

            // Add neighbor's old effects to system (and vice versa), consolidating leveled effects.
            applySwappedEffects(system, neighborEffects);
            applySwappedEffects(neighbor, systemEffects);

            return true;
        },
    },
    reroute: {
        synergy: { provides: ['feed'] },
        play: (_world, ship, system, parameters) => {
            return feedNextReactorCards(ship, 'rerouted', system.system, parameters.cards);
        },
    },
    splitFeed: {
        synergy: { provides: ['feed'] },
        play: (_world, ship, system, parameters) => {
            if (!feedNextReactorCards(ship, 'split', system.system, parameters.cards)) {
                return false;
            }

            // The engineer pays for it, whichever system it was for.
            gainFeedback(ship.engineerState.getTile('engineer'), parameters.feedback);
            return true;
        },
    },
    flood: {
        synergy: { provides: ['feed'] },
        play: (_world, ship, system, parameters) => {
            const crew = system.systemState;
            // Hull and reactor cards are played as they're drawn, so their hands never fill.
            if (!(crew instanceof CrewSystemState)) {
                return false;
            }

            const handSize = crew.hand.length;
            // An effect can stop a system from drawing, so it only gets as many tries as it has room for.
            drawCards(system, crew.maxHandSize - handSize);
            if (crew.hand.length <= handSize) {
                return false;
            }

            // Only once it has drawn, so that flooding the engineer itself isn't also what sets it off.
            gainFeedback(ship.engineerState.getTile('engineer'), parameters.feedback);
            return true;
        },
    },
    manualOverride: {
        synergy: { wants: ['feed'] },
        play: (_world, ship) => {
            const reactor = ship.engineerState.getTile('reactor');

            // The same card goes back to Aux Power.
            return reactor.hasEffect('manualOverride')
                ? reactor.removeEffect('manualOverride', 'early')
                : reactor.addEffect('manualOverride');
        },
    },
    expedite: {
        play: (_world, ship, system, _parameters, chosenCard) => {
            // Putting a damaged card next would only waste the draw.
            if (!chosenCard || chosenCard.isDamaged || !system.systemState.moveToTopOfDeck(chosenCard.id)) {
                return false;
            }

            // A reactor card that's drawn sooner changes when its system next draws.
            ship.updateCardGeneration();
            return true;
        },
    },
    trickleCharge: {
        synergy: { provides: ['charge'] },
        play: (_world, _ship, system, parameters) => {
            // A system that's already full has no room for more.
            if (system.getEffectLevel('charge') >= chargeMaxLevel) {
                return false;
            }

            system.adjustEffectLevel('charge', parameters.charge);
            return true;
        },
    },
    bankPower: {
        synergy: { provides: ['charge'] },
        play: (_world, _ship, system) => {
            // Playing it again while it's running would only start its time over.
            if (system.hasEffect('bankingPower')) {
                return false;
            }

            return system.addEffect('bankingPower');
        },
    },
    discharge: {
        synergy: { wants: ['charge'] },
        play: (_world, _ship, system) => {
            const level = spendAllCharge(system);
            if (level <= 0) {
                return false;
            }

            // Adds to a discharge that's already running, and starts its time over.
            system.adjustEffectLevel('discharging', level);
            system.addEffect('discharging');
            return true;
        },
    },
    surgeDraw: {
        synergy: { wants: ['charge'] },
        play: (_world, _ship, system, parameters) => {
            const level = spendAllCharge(system);
            if (level <= 0) {
                return false;
            }

            drawCards(system, level * parameters.cardsPerLevel);
            return true;
        },
    },
    redline: {
        synergy: { provides: ['flux'] },
        play: (_world, _ship, system) => {
            // The same card stops it.
            return system.hasEffect('redlining')
                ? system.removeEffect('redlining', 'early')
                : system.addEffect('redlining');
        },
    },
    vent: {
        synergy: { wants: ['flux'] },
        play: (_world, ship) => {
            const fluxedSystems = ship.engineerState.systems.filter(tile => tile.hasEffect('flux'));

            // With no Flux anywhere, there's nothing to vent.
            if (fluxedSystems.length === 0) {
                return false;
            }

            for (const system of fluxedSystems) {
                system.removeEffect('flux', 'early');
            }

            ship.engineerState.getTile('hull').addEffect('shieldsVented');
            return true;
        },
    },
    braceForImpact: {
        play: (_world, ship) => {
            const hull = ship.engineerState.getTile('hull');

            // Bracing again starts the time over.
            hull.removeEffect('braced', 'expired');
            hull.addEffect('braced');
            return true;
        },
    },
    railFeed: {
        synergy: { wants: ['layout'] },
        play: (_world, ship, system) => {
            // The grid is 2 wide and 3 tall, numbered along each row in turn, so a column is every system whose index has the same parity as this one's.
            const column = ship.engineerState.systems.indexOf(system) % 2;

            ship.engineerState.systems
                .filter((_tile, index) => index % 2 === column)
                .forEach(tile => tile.addEffect('railFeed'));
            return true;
        },
    },
    coolantFlush: {
        synergy: { wants: ['flux'] },
        play: (_world, ship, system) => {
            const hull = ship.engineerState.getTile('hull');
            const level = system.getEffectLevel('flux');

            // The hull is a system like any other, so Flux on it overloads it at the same limit, damaging one of its cards.
            if (system === hull || level <= 0) {
                return false;
            }

            system.removeEffect('flux', 'expired');
            hull.adjustEffectLevel('flux', level);
            return true;
        },
    },
    burnout: {
        synergy: { wants: ['flux'] },
        play: (_world, _ship, system) => {
            const level = spendAllFlux(system);
            if (level <= 0) {
                return false;
            }

            // Adds to a burnout that's already running, and starts its time over.
            system.adjustEffectLevel('burningOut', level);
            system.addEffect('burningOut');
            return true;
        },
    },
    busLink: {
        synergy: { wants: ['layout'] },
        play: (_world, ship, system) => {
            const neighbor = ship.engineerState.systems[ship.engineerState.systems.indexOf(system) ^ 1];
            const difference = Math.abs(system.power - neighbor.power);
            if (difference === 0) {
                return false;
            }

            // The power the lower one is given is fixed when this is played, and doesn't follow later changes to either's power.
            const lower = system.power < neighbor.power ? system : neighbor;
            lower.adjustEffectLevel('busLinked', difference);
            lower.addEffect('busLinked');
            return true;
        },
    },
    daisyChain: {
        synergy: { wants: ['layout'] },
        play: (world, ship, system) => {
            const systemIndex = ship.engineerState.systems.indexOf(system);
            if (systemIndex >= 4) {
                return false;
            }

            const below = ship.engineerState.systems[systemIndex + 2];

            // Charge would be made from nothing, and Aux Power moves from system to system rather than adding up.
            const copied = saveEffects(system, e => getSystemEffectDefinition(e.type).category === SystemEffectCategory.Positive
                && isTransferable(e.type) && below.canHaveEffect(e.type) && e.type !== 'charge' && e.type !== 'auxPower');
            if (copied.length === 0) {
                return false;
            }

            // The copies run out when the originals do, but any that tick start doing so now.
            applySwappedEffects(
                below,
                copied.map(e => ({ ...e, progress: e.progress && new CooldownState(e.progress.startTime, e.progress.endTime), lastTickTime: world.currentTime }))
            );
            return true;
        },
    },
    groundOut: {
        play: (_world, ship, system) => {
            const hull = ship.engineerState.getTile('hull');
            if (system === hull) {
                return false;
            }

            const moved = saveEffects(system, e => getSystemEffectDefinition(e.type).category === SystemEffectCategory.Negative
                && isTransferable(e.type));
            if (moved.length === 0) {
                return false;
            }

            // Any that the hull can't have are grounded out of existence. None of them has run out, so they don't do what they would then.
            for (const e of moved) {
                system.removeEffect(e.type, 'cleared');
            }
            applySwappedEffects(hull, moved);
            return true;
        },
    },
    juryRig: {
        play: (_world, _ship, system, parameters) => {
            const health = system.systemState.health;
            system.adjustSystemHealth(parameters.cards);

            // Stabilises a damaged card, if there is one: critically damaged cards can't be.
            return system.systemState.health > health;
        },
    },
    triage: {
        play: (_world, _ship, system, _parameters, chosenCard) => {
            return chosenCard !== undefined && system.systemState.moveDamage(chosenCard.id);
        },
    },
    fabricate: {
        synergy: { wants: ['feed'] },
        play: (_world, ship, system) => {
            const crew = system.systemState;
            const topCard = crew instanceof CrewSystemState ? crew.deck[0] : undefined;
            if (!(crew instanceof CrewSystemState) || !topCard || crew.hand.length >= crew.maxHandSize) {
                return false;
            }

            // The copy is made new, whatever has happened to the card it's copied from.
            const copy = topCard.createExpendableCopy(ship.getCardId());
            for (const trait of ['damaged', 'stabilised', 'critical'] as const) {
                copy.removeTrait(trait);
            }
            crew.addCardToHand(copy);
            return true;
        },
    },
    priorityFeed: {
        synergy: { provides: ['feed'] },
        play: (_world, _ship, system, parameters) => {
            drawCards(system, parameters.cards);
            return true;
        },
    },
    buffer: {
        synergy: { wants: ['charge'] },
        play: (_world, _ship, system) => {
            if (system.hasEffect('buffered')) {
                return false;
            }

            return system.addEffect('buffered');
        },
    },
    hotStart: {
        synergy: { provides: ['flux'] },
        play: (_world, _ship, system, parameters) => {
            drawCards(system, parameters.cards);
            system.adjustEffectLevel('flux', parameters.flux);
            return true;
        },
    },
    extremeMeasures: {
        synergy: { provides: ['flux'] },
    },
    autoDestruct: {
        play: (_world, ship) => {
            const engineer = ship.engineerState.getTile('engineer');
            // Only one request or countdown at a time.
            if (engineer.hasEffect('autoDestructRequested') || engineer.hasEffect('autoDestructing')) {
                return false;
            }

            engineer.addEffect('autoDestructRequested', autoDestructConfirmationsNeeded);

            // Each of the other crew members is given a card to confirm it with, making room for it in a full hand.
            for (const crewState of [ship.helmState, ship.scienceState, ship.tacticalState]) {
                crewState.addCard('confirmAutoDestruct', true);
            }
            return true;
        },
    },
    confirmAutoDestruct: {
        play: (_world, ship) => {
            const engineer = ship.engineerState.getTile('engineer');
            const needed = engineer.getEffectLevel('autoDestructRequested');
            if (needed <= 0) {
                return false;
            }

            if (needed > 1) {
                engineer.adjustEffectLevel('autoDestructRequested', -1);
                return true;
            }

            // The last confirmation needed starts the countdown. Ending the request takes the other Confirm cards away.
            engineer.removeEffect('autoDestructRequested', 'expired');
            engineer.addEffect('autoDestructing');

            // Room is made for it, so the countdown can always be stopped.
            ship.engineerState.addCard('abortAutoDestruct', true);
            return true;
        },
    },
    abortAutoDestruct: {
        play: (_world, ship) => {
            return ship.engineerState.getTile('engineer').removeEffect('autoDestructing', 'early');
        },
    },
    cannibalise: {
        play: (_world, ship, system) => {
            // The hull can't be stripped: with every card of it damaged, the ship is destroyed.
            const alreadyCannibalised = ship.engineerState.systems.some(tile => tile.hasEffect('cannibalised'));
            const damaged = system.systemState.health;
            // Nor can a ship that has warped away, as its cards can't be damaged, so the parts would come from nothing.
            if (system.system === 'hull' || alreadyCannibalised || damaged <= 0 || ship.isBeyondReach) {
                return false;
            }

            system.adjustSystemHealth(-damaged);
            system.adjustEffectLevel('cannibalised', damaged);
            ship.engineerState.addFollowUpCard('graft');
            return true;
        },
    },
    graft: {
        play: (_world, ship, system) => {
            if (system.hasEffect('cannibalised')) {
                return false;
            }

            const cannibalisedSystem = ship.engineerState.systems.find(tile => tile.hasEffect('cannibalised'));
            if (!cannibalisedSystem || system.systemState.health >= system.systemState.maxHealth) {
                return false;
            }

            system.systemState.fullyRepairCards(cannibalisedSystem.getEffectLevel('cannibalised'));
            cannibalisedSystem.removeEffect('cannibalised', 'early');
            return true;
        },
    },
    emergencyPower: {
        play: (_world, ship) => {
            for (const tile of ship.engineerState.systems) {
                tile.addEffect('emergencyPower');
            }
            return true;
        },
    },
});
