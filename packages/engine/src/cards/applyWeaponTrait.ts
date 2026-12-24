import { CardTrait, WeaponTrait } from 'common-data/features/cards/types/CardTrait';
import { ExtraTraitType } from 'common-data/features/cards/types/ExtraTraitType';
import { CardType } from 'common-data/features/cards/utils/cardDefinitions';
import {
    annihilatingDamageIncrease, blastDamagePercent, blastRadius, corruptingCardCount, disruptingDrawsSkipped, drainingPowerLoss, ensnaringSlowdown, irradiationDamagePerTick, markingAccuracyIncrease, resonatingFeedbackDamage,
} from 'common-data/features/cards/utils/weaponTraitStats';
import { CrewRoleName, isCrewRoleName } from 'common-data/features/ships/types/CrewRole';
import { ShipSystem } from 'common-data/features/ships/types/ShipSystem';
import { weaponTraitTunings } from 'common-data/features/ships/utils/shieldStats';
import { LeveledSystemEffectType } from 'common-data/features/ships/utils/systemEffectDefinitions';
import { Damage } from 'common-data/features/space/types/Damage';
import { getSystemEffectDefinition } from 'src/effects/getEngineSystemEffectDefinition';
import { CrewSystemState } from 'src/state/systems/CrewSystemState';
import { SystemState } from 'src/state/systems/SystemState';
import type { Ship } from 'src/state/Ship';

/** The card a hit from a glitching weapon puts in the hand of each crew system. */
const glitchCardTypes: Record<CrewRoleName, CardType> = {
    helm: 'glitchHelm',
    science: 'glitchScience',
    tactical: 'glitchTactical',
    engineer: 'glitchEngineer',
};

/** Put an effect on the system at the given level, or start its time over if it's already there, at the level it has. */
function addOrRenewEffect(targetSystem: SystemState, effect: LeveledSystemEffectType, level: number) {
    const tile = targetSystem.getShip().engineerState.systems.find(candidate => candidate.system === targetSystem.system);
    tile?.addEffect(effect, level);
}

/** Put an effect on the system, or start its time over if it's already there, raising its level to the given one if it's below that. */
function addOrTopUpEffect(targetSystem: SystemState, effect: LeveledSystemEffectType, level: number) {
    const tile = getTile(targetSystem.getShip(), targetSystem.system);
    if (!tile?.addEffect(effect, level)) {
        return;
    }

    const shortfall = level - tile.getEffectLevel(effect);
    if (shortfall > 0) {
        tile.adjustEffectLevel(effect, shortfall);
    }
}

/**
 * What each weapon trait does once a shot with it has hit a ship, and the hit has been applied: given the system it landed on, and the damage it did.
 * Effects that a trait leaves on that system are defined in content/general/weaponTraits.
 */
const traitBehaviors: Record<WeaponTrait, (targetSystem: SystemState, damage: Damage) => void> = {
    // These do nothing themselves, but shields can be tuned against them (see HullState).
    energyWeapon: () => { },
    torpedoWeapon: () => { },
    // These change how the shields take the hit, so they're worked out there (see resolveShieldHit).
    phasing: () => { },
    overloading: () => { },
    blast: (targetSystem, damage) => {
        // Every other ship close to the one hit takes a share of the damage, landing on a random system, apart from the ship that fired.
        // That's plain damage, though shields tuned against the weapon still reduce it.
        const amount = Math.round(damage.amount * blastDamagePercent / 100);
        if (amount <= 0) {
            return;
        }

        const world = targetSystem.getWorld();
        const traits = damage.traits.filter(trait => weaponTraitTunings[trait] !== undefined);

        for (const other of targetSystem.getShip().shipsWithin(blastRadius)) {
            if (other.id === damage.sourceId) {
                continue;
            }

            const passedThrough = other.damage({ amount, traits, sourceId: damage.sourceId });

            if (damage.sourceId) {
                world.broadcastWeaponEffect({
                    type: 'impact',
                    sourceId: damage.sourceId,
                    targetId: other.id,
                    damage: passedThrough,
                    startTime: world.currentTime,
                });
            }
        }
    },
    // This changes when the weapon can fire, not what a hit does: it's checked as the weapon is fired (see `TacticalState.getAimedFor`).
    cumbersome: () => { },
    draining: (targetSystem) => {
        addOrRenewEffect(targetSystem, 'drained', drainingPowerLoss);
    },
    irradiating: (targetSystem) => {
        addOrRenewEffect(targetSystem, 'irradiated', irradiationDamagePerTick);
    },
    hacking: (targetSystem, damage) => {
        const tile = getTile(targetSystem.getShip(), targetSystem.system);
        if (!tile) {
            return;
        }

        // Some hits hack for longer than others, and one never cuts short a longer hack that's already there.
        const hackedUntil = tile.effects.find(effect => effect.type === 'hacked')?.progress?.endTime ?? 0;
        const duration = Math.max(
            getSystemEffectDefinition('hacked').duration ?? 0,
            damage.hackDuration ?? 0,
            hackedUntil - targetSystem.getWorld().currentTime
        );
        // Only crew systems can be hacked: the effect refuses any other.
        tile.addEffect('hacked', 1, duration);
    },
    jolting: (targetSystem) => {
        // Wherever the hit landed, it's the ship's weapons that are put off their aim.
        getTile(targetSystem.getShip(), 'tactical')?.addEffect('jolted');
    },
    telemetry: (targetSystem, damage) => {
        // The firing ship's science sees the system hit, as scanning it would. Only systems with a crew can be scanned.
        // If it's scanning something already, a hit shouldn't take its scan away from it, so it only learns which system it is, which lets tactical aim at it.
        const shooter = damage.sourceId ? targetSystem.getWorld().objects.get(damage.sourceId) : undefined;
        if (!shooter || !('scienceState' in shooter) || !isCrewRoleName(targetSystem.system)) {
            return;
        }

        const science = (shooter as Ship).scienceState;
        if (!science.getScannedSystemTarget()) {
            science.subscribeToSystem(targetSystem.getShip(), targetSystem.system);
        } else {
            science.identifySystem(targetSystem.getShip(), targetSystem.system);
        }
    },
    scrambling: (targetSystem) => {
        // The deck no longer comes round in the order the crew knew it.
        targetSystem.getWorld().random.shuffle(targetSystem.deck);

        // If it's the reactor's, that also changes when each system next draws.
        targetSystem.getShip().updateCardGeneration();
    },
    corrupting: (targetSystem) => {
        // The next cards it would draw shuffle back into the deck once played, rather than going on the end of it.
        let corrupted = 0;
        for (const card of targetSystem.deck) {
            if (corrupted >= corruptingCardCount) {
                break;
            }

            if (!card.hasTrait('unstable')) {
                card.addTrait('unstable', ExtraTraitType.RemoveOnPlay);
            }
            corrupted++;
        }
    },
    glitching: (targetSystem) => {
        if (!(targetSystem instanceof CrewSystemState)) {
            return; // Only crew system states have hands to put a Glitch card in.
        }

        // Room is made for it in a full hand, by discarding another card.
        targetSystem.addCard(glitchCardTypes[targetSystem.system as CrewRoleName], true);
    },
    // The rest leave an effect that's defined elsewhere, and are only carried by enemy weapons.
    disrupting: (targetSystem) => {
        addOrTopUpEffect(targetSystem, 'disruptGeneration', disruptingDrawsSkipped);
    },
    resonating: (targetSystem) => {
        addOrTopUpEffect(targetSystem, 'feedback', resonatingFeedbackDamage);
    },
    annihilating: (targetSystem) => {
        addOrTopUpEffect(targetSystem, 'antiprotonResidue', annihilatingDamageIncrease);
    },
    marking: (targetSystem) => {
        addOrTopUpEffect(targetSystem, 'tetryonSaturation', markingAccuracyIncrease);
    },
    ensnaring: (targetSystem) => {
        // Wherever the hit landed, it's the ship's maneuvers that are dragged on.
        addOrTopUpEffect(targetSystem.getShip().helmState, 'gravitonDrag', ensnaringSlowdown);
    },
};

/** The engineer's tile for the given system of a ship, which is where effects on that system go. */
function getTile(ship: Ship, system: ShipSystem) {
    return ship.engineerState.systems.find(candidate => candidate.system === system);
}

export function isWeaponTrait(trait: CardTrait): trait is WeaponTrait {
    return trait in traitBehaviors;
}

/** Do what a weapon trait does to a ship that a shot with it has hit, given the system the shot landed on and the damage it did. */
export function applyWeaponTrait(trait: WeaponTrait, targetSystem: SystemState, damage: Damage) {
    traitBehaviors[trait](targetSystem, damage);
}
