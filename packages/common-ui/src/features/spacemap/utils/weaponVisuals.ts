import { CardDefinition } from 'common-data/features/cards/types/CardDefinition';
import { cardDefinitions } from 'common-data/features/cards/utils/cardDefinitions';
import { projectileFlightTime } from 'common-data/features/space/types/WeaponEffect';
import { boltBurstDuration } from './boltBursts';
import { ripplesDuration } from './ripples';

/** Bolts are a quick burst of them (see `boltBursts`), ripples are arcs that widen as they go (see `ripples`), and a projectile is a single slow one, like a torpedo. */
export type WeaponKind = 'beam' | 'bolts' | 'ripples' | 'projectile' | 'deflector';

/** How a weapon looks when it fires. */
export type WeaponVisual = {
    kind: WeaponKind;
    /** A six digit hex color. */
    color: string;
    /** Thickness in world units. */
    thickness: number;
    /** How much it glows, where 1 is normal. */
    brightness: number;
    /** How long it lasts, in game-time milliseconds. */
    duration: number;
    /** What to call it, where there's room for that. */
    label: string;
};

/** The colors of particles, for both the weapons and the deflector cards that fire them. */
const substanceColors = {
    Antiproton: '#ff5fd2',
    Tetryon: '#3ff0c8',
    Chroniton: '#ffc24a',
    Graviton: '#8fa6ff',
    Polaron: '#9dff4f',
};

const laserColor = '#ff5a1a';

function beam(label: string, color: string, shape?: Pick<WeaponVisual, 'thickness' | 'brightness' | 'duration'>): WeaponVisual {
    return { kind: 'beam', label, color, thickness: 0.1, brightness: 1.2, duration: 800, ...shape };
}

function bolts(label: string, color: string, shape?: Pick<WeaponVisual, 'thickness' | 'brightness'>): WeaponVisual {
    return { kind: 'bolts', label, color, thickness: 0.12, brightness: 1.5, ...shape, duration: boltBurstDuration };
}

function ripples(label: string, color: string): WeaponVisual {
    return { kind: 'ripples', label, color, thickness: 0.1, brightness: 1.3, duration: ripplesDuration };
}

function projectile(label: string, color: string): WeaponVisual {
    return { kind: 'projectile', label, color, thickness: 0.2, brightness: 2, duration: projectileFlightTime };
}

/** Cannons fire bolts, and weapons that cover an area more than they're aimed, such as pulses, send out ripples. Lasers are all one color, and every other weapon has its own, so that what's being fired can be told apart. */
const weaponVisuals: Record<string, WeaponVisual> = {
    laserCannon: bolts('Laser cannon', laserColor),
    laserArray: beam('Laser array', laserColor),
    photonicCannon: bolts('Photonic cannon', '#ffd21f', { thickness: 0.18, brightness: 2 }),
    pulseArray: beam('Pulse array', '#3d8bff'),
    siegeLance: beam('Siege lance', '#8a4dff', { thickness: 0.28, brightness: 2, duration: 1400 }),
    ionProjector: ripples('Ion projector', '#2fe4ff'),
    tractorBeam: beam('Tractor beam', '#62a5ff'),
    scrambler: ripples('Scrambler', '#c4ff2e'),
    disruptorCannon: bolts('Disruptor cannon', '#2fff5f'),
    resonanceCannon: bolts('Resonance cannon', '#d94dff'),
    gridCannon: bolts('Grid cannon', '#ff2146'),
    antiprotonBeam: beam('Antiproton beam', substanceColors.Antiproton),
    tetryonPulse: ripples('Tetryon pulse', substanceColors.Tetryon),
    gravitonLance: beam('Graviton lance', substanceColors.Graviton),
    fusionTorpedo: projectile('Fusion torpedo', '#ffd000'),
    quantumTorpedo: projectile('Quantum torpedo', '#89caff'),
    plasmaTorpedo: projectile('Plasma torpedo', '#ff7a1a'),
    viralTorpedo: projectile('Viral torpedo', '#6dff4a'),
    naniteTorpedo: projectile('Nanite torpedo', '#c060ff'),
};

/** What a deflector card's name says about how it looks. */
export type DeflectorParts = {
    modifier: string;
    substance: keyof typeof substanceColors;
    delivery: string;
};

const deflectorPattern = /^deflector(Phased|Coherent|Inverted|Modulated)(Antiproton|Tetryon|Chroniton|Graviton|Polaron)(Beam|Pulse|Burst|Field)$/;

/** Split up a deflector card's type, or get null if it's some other kind of card. */
export function getDeflectorParts(weapon: string): DeflectorParts | null {
    const match = deflectorPattern.exec(weapon);
    return match ? { modifier: match[1], substance: match[2] as DeflectorParts['substance'], delivery: match[3] } : null;
}

/** How the given card looks when it fires. A card with no look of its own is drawn as a plain torpedo if it's a torpedo, as its shots take time to land, or as a plain beam. */
export function getWeaponVisual(weapon: string): WeaponVisual {
    const parts = getDeflectorParts(weapon);

    if (parts) {
        return {
            kind: 'deflector',
            label: `${parts.modifier} ${parts.substance} ${parts.delivery}`,
            color: substanceColors[parts.substance],
            thickness: 0.12,
            brightness: 2,
            duration: 1500,
        };
    }

    const { traits } = (cardDefinitions as Partial<Record<string, CardDefinition>>)[weapon] ?? {};
    return weaponVisuals[weapon] ?? (traits?.includes('torpedoWeapon') ? weaponVisuals.fusionTorpedo : weaponVisuals.laserArray);
}
