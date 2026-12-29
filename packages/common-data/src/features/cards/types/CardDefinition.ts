import { ShipSystem } from 'src/features/ships/types/ShipSystem';
import { CardType } from '../utils/cardDefinitions';
import { CardParameters } from './CardParameters';
import { CardRarity } from './CardRarity';
import { CardTargetType } from './CardTargetType';
import { CardTrait } from './CardTrait';

interface CommonCardDefinition {
    targetType: CardTargetType;
    system: ShipSystem;
    parameters: CardParameters;
    traits?: CardTrait[];
    /** How seldom shops offer this card, and how much it costs there. Common when not given. */
    rarity?: CardRarity;
    /** Whether only an encounter ever deals this card (see `Encounter.keepInHand`), as it's only any use there, so shops never offer it. */
    encounterOnly?: boolean;
    /** Whether only enemy ships ever carry this card (in their ship designs' decks), so the crew is never given it, and shops never offer it. */
    enemyOnly?: boolean;
}

export type NoTargetCardDefinition = CommonCardDefinition & {
    targetType: 'no-target';
};

export type ChoiceCardDefinition<TCardKey extends string = CardType> = CommonCardDefinition & {
    targetType: 'choice';
    cards: [TCardKey, TCardKey] | [TCardKey, TCardKey, TCardKey];
};

export type WeaponSlotTargetCardDefinition = CommonCardDefinition & {
    targetType: 'weapon-slot';
    parameters: CardParameters & {
        /** How much charge it takes to load it. */
        totalCharge: number;
        /** How much of its charge each shot uses: a full load gives it as many shots as that fits into its total charge, and any left over is spare (see `getShotsLeft`). */
        chargePerShot: number;
        maxRange: number;
        firingArc: number;
        damage: number;
    };
};

export type WeaponTargetCardDefinition = CommonCardDefinition & {
    targetType: 'weapon';
    // Which weapons it can be played on, as their modifier: any, if none of these are given (see `weaponTakesModifier`).
    // The card's text has to make each of these plain, as one that's refused is spent as charge instead.
    /** Only goes on a weapon with this trait. */
    requiredWeaponTrait?: CardTrait;
    /** Doesn't go on a weapon with this trait. */
    refusedWeaponTrait?: CardTrait;
    /** Only goes on a weapon whose shots each use at least this much charge. */
    minChargePerShot?: number;
    /** Only goes on a weapon that a full load gives at least this many shots. */
    minShotsPerLoad?: number;
};

export type EnemyTargetCardDefinition = CommonCardDefinition & {
    targetType: 'enemy';
};

export type DeflectorEffectModifier = 'Phased' | 'Coherent' | 'Inverted' | 'Modulated';
export type DefaultDeflectorEffectModifier = 'Modulated';
export type AssignableDeflectorEffectModifier = Exclude<DeflectorEffectModifier, DefaultDeflectorEffectModifier>;

export type DeflectorEffectSubstance = 'Antiproton' | 'Tetryon' | 'Chroniton' | 'Graviton' | 'Polaron';
export type DefaultDeflectorEffectSubstance = 'Graviton';
export type AssignableDeflectorEffectSubstance = Exclude<DeflectorEffectSubstance, DefaultDeflectorEffectSubstance>;

export type DeflectorEffectDelivery = 'Beam' | 'Pulse' | 'Burst' | 'Field';
export type DefaultDeflectorEffectDelivery = 'Field';
export type AssignableDeflectorEffectDelivery = Exclude<DeflectorEffectDelivery, DefaultDeflectorEffectDelivery>;

export type ScanTargetCardDefinition = CommonCardDefinition & {
    targetType: 'scan';
    deflectorModifier?: AssignableDeflectorEffectModifier;
    deflectorSubstance?: AssignableDeflectorEffectSubstance;
    deflectorDelivery?: AssignableDeflectorEffectDelivery;
};

/** Which of a system's cards can be chosen: `next` is any working card in its deck that isn't already next to be drawn, and `damaged` is any damaged card in its hand or deck. */
export type SystemCardChoice = 'next' | 'damaged';

export type SystemTargetCardDefinition = CommonCardDefinition & {
    targetType: 'system';
    /** When given, the engineer goes on to choose one of the system's cards. It's then played with a target id of `system:cardId`. */
    choosesCard?: SystemCardChoice;
};

/** Which other ships a ship-targeted card can be played on, by how the playing ship's faction regards theirs. */
export type ShipTargetRelationship = 'hostile' | 'friendly' | 'any';

export type ShipTargetCardDefinition = CommonCardDefinition & {
    targetType: 'ship';
    /** Which other ships this card can be played on. Any other ship when not given. */
    targetRelationship?: ShipTargetRelationship;
};

export enum CardMotionSegmentFacing {
    /** Keep the current angle, don't change facing */
    Current,
    /** Face towards the next location in the sequence */
    NextVector,
    /** Face towards the previous location (or starting position) */
    PreviousVector,
    /** Face towards the final destination */
    FinalVector,
}

/** Which way a ship turns: left is anticlockwise (an increasing angle), right is clockwise. */
export type TurnDirection = 'left' | 'right';

/**
 * The route a location card flies, when it isn't a straight line. All distances are in world units.
 * See `calculateMotionPath` for how each is flown.
 */
export type CardMotionPath
    = | {
        shape: 'zigZag';
        /** The distance along the line to the target covered by each leg, so longer moves get more legs, not wider ones. */
        legLength: number;
        /** How far the ship swings out to each side of the line. */
        width: number;
    }
    | {
        shape: 'sweep';
        /** Left curves anticlockwise (the path bulges out to the right of the line to the target), right clockwise. */
        turn: TurnDirection;
        /** How far to the bulging side of the line to the target the ship is facing when it sets off, in radians. */
        startOffset: number;
        /** How far the ship turns during the sweep, in radians. */
        turnAngle: number;
        /** What fraction of the route the turn takes: the rest is a straight final leg. */
        turnFraction: number;
        /** If given, the fraction of the route at the end over which the ship swings round, without changing the route, to finish facing the closest hostile ship (as it is when the maneuver starts), if there is one. */
        faceHostileFraction?: number;
    }
    | {
        /** Flies straight on the way the ship is facing, without turning first, then turns hard onto the target and flies straight to it. */
        shape: 'sharpTurn';
        /** How far the ship flies straight on before it turns. */
        lead: number;
        /** How tight the turn is: the radius of the curve it flies. */
        radius: number;
    }
    | {
        /** Flies at the closest hostile ship, swings round its far side, and flies out to the target. */
        shape: 'slingshot';
        /** How close to the hostile ship it swings round. */
        radius: number;
    }
    | {
        /** Moves straight, turning side-on towards the closest hostile ship half way along, then straightening up to face the way it's going. */
        shape: 'broadside';
    }
    | {
        /**
         * Gets under way the way the ship is facing, without turning on the spot first: slowly at first, coming round onto the target as it goes,
         * speeding up as it does, then flying straight to it. Turns at the card's rotation speed, and gets up to the card's speed once it's on course.
         */
        shape: 'getUnderway';
        /** How fast it sets off (and comes round, when the target is well off to the side or behind), as a fraction of the card's speed. */
        startSpeed: number;
        /** How long it takes to speed up from that to the card's full speed, in seconds. */
        accelerationTime: number;
    };

export type LocationTargetCardDefinition = CommonCardDefinition & {
    targetType: 'location';
    /**
     * The direction to face at the start of the movement.
     * If specified (and different from current), the ship rotates to this angle BEFORE moving.
     * If not specified, the ship keeps its current angle at the start and any rotation happens during movement.
     */
    startFacing?: CardMotionSegmentFacing;
    /** Offset (in radians) to add to the calculated startFacing angle. */
    startFacingOffset?: number;
    /**
     * The direction to face at the end of the movement.
     * The ship will rotate towards this angle during movement (interpolated across intermediate steps).
     * Defaults to Current if not specified.
     */
    endFacing?: CardMotionSegmentFacing;
    /** Offset (in radians) to add to the calculated endFacing angle. */
    endFacingOffset?: number;
    /** Movement speed. If 0, the ship only rotates without moving. */
    baseSpeed: number;
    baseRotationSpeed: number;
    /**
     * Which way to turn, both when rotating to startFacing before moving and for any turning during the movement.
     * The shortest way round if not given, which is ambiguous for a turn of about 180 degrees: give it where that matters.
     */
    turnDirection?: TurnDirection;
    /** The route to fly, if it isn't a straight line to the target. Shapes that set the ship's facing themselves ignore startFacing and endFacing. */
    path?: CardMotionPath;
    /**
     * How much of the turn the ship makes before it moves (towards startFacing, or the way a path sets off) it can leave to do while moving, in radians.
     * The rest it turns on the spot first. If not given, it does all of that turn on the spot.
     */
    turnWhileMoving?: number;
    /** How far to either side of the way the ship is facing the target can be, in radians. Anywhere, if not given. */
    maxBearing?: number;
    minDistance?: number;
    maxDistance?: number;

    parameters: CardParameters & {
        evasion: number;
    };
};

// The TCardKey generic allows choice cards to reference other cards without creating a circular reference.
export type CardDefinition<TCardKey extends string = CardType> = NoTargetCardDefinition
    | ChoiceCardDefinition<TCardKey>
    | WeaponSlotTargetCardDefinition
    | WeaponTargetCardDefinition
    | EnemyTargetCardDefinition
    | ScanTargetCardDefinition
    | SystemTargetCardDefinition
    | LocationTargetCardDefinition
    | ShipTargetCardDefinition;
