import { minHailDuration } from 'common-data/features/sectors/types/HailInfo';
import { distance } from 'common-data/features/space/utils/vectors';
import { MotionKeyframe } from 'src/state/MotionKeyframe';
import { listenToHails, seededRandom, startCampaign, type setupGameRoom } from 'src/testUtils';
import type { EncounterOutcome } from 'common-data/features/sectors/types/ObjectiveInfo';
import type { EncounterId } from 'common-data/features/sectors/types/SectorNodeInfo';
import type { Position } from 'common-data/features/space/types/Position';
import type { Vector2D } from 'common-data/features/space/types/Vector2D';
import type { IRandom } from 'common-data/types/IRandom';
import type { Campaign } from 'src/campaign/Campaign';
import type { Encounter } from 'src/encounters/Encounter';
import type { AiShip } from 'src/state/AiShip';
import type { GameObject } from 'src/state/GameObject';
import type { GameState } from 'src/state/GameState';
import type { MobileObject } from 'src/state/MobileObject';

/** How much time passes at once, in everything here that lets it pass. */
const stepMs = 100;

interface StartOptions {
    /** Whether to start its elite form. */
    elite?: boolean;
    seed?: number;
    /** What decides everything left to chance, in place of a seed. */
    random?: IRandom;
    shipCount?: number;
}

/** Starts a campaign, and goes straight to one encounter in it, as the dev tools do. A test's room can only run one campaign, so call this once in each test. */
export function startEncounter<T extends Encounter>(
    rooms: ReturnType<typeof setupGameRoom>,
    encounterId: EncounterId,
    { elite = false, seed = 3, random = seededRandom(seed), shipCount = 1 }: StartOptions = {}
) {
    const state = rooms.createState(random);
    const { campaign, ships } = startCampaign(state, shipCount);
    campaign.devLoadEncounter(encounterId, elite);

    return { state, campaign, encounter: campaign.activeEncounter as T, ships, ship: ships[0] };
}

/** Plays the game on, AI and all. With `untilDecided` it stops early, if the encounter is decided before then. */
export function play(state: GameState, durationMs: number, { untilDecided = false, eachTick }: { untilDecided?: boolean; eachTick?: () => void } = {}) {
    for (let elapsed = 0; elapsed < durationMs && !(untilDecided && state.encounter?.outcome !== null); elapsed += stepMs) {
        state.tick(stepMs);
        eachTick?.();
    }
}

/** Moves the campaign on, without moving anything in the game. */
export function wait({ state, campaign }: { state: GameState; campaign: Campaign }, durationMs: number) {
    for (let elapsed = 0; elapsed < durationMs; elapsed += stepMs) {
        state.currentTime += stepMs;
        campaign.tick(stepMs);
    }
}

const asHeard = ({ speaker, text }: { speaker: string; text: string }) => `${speaker}: ${text}`;

/** What's said over the next few seconds, as `Speaker: text`: by default, long enough for anything urgent to have been said, and what follows it. Nothing in the game moves. */
export function hear(state: GameState, durationMs = minHailDuration * 4): string[] {
    return listenToHails(state, durationMs).map(asHeard);
}

/** What's just been said, if it's still up, and what's said after it. `hear` alone misses a line that was already up when it started listening. */
export function hearFromNow(state: GameState, durationMs?: number): string[] {
    const current = state.hail ? [asHeard(state.hail)] : [];
    return [...current, ...hear(state, durationMs)];
}

/** Far longer than any opening goes on for, so that one which never ends fails its test, rather than hanging it. */
const maxOpeningMs = 120_000;

/** Lets the opening lines be read, however many there are, so whatever's said next is said straight away. */
export function hearOpening(state: GameState) {
    const startTime = state.currentTime;

    while (state.hail) {
        if (state.currentTime - startTime > maxOpeningMs) {
            throw new Error(`The opening lines are still going after ${maxOpeningMs / 1000} seconds`);
        }

        listenToHails(state, stepMs);
    }
}

/** Every ship whose name starts like this, in the order they were added. */
export function shipsNamed(state: GameState, prefix: string): AiShip[] {
    return [...state.objects.values()].filter(object => object.name.startsWith(prefix)) as AiShip[];
}

/** Where something is now. */
export function positionOf(state: GameState, object: GameObject): Position {
    return object.getPosition(state.currentTime);
}

/** How far apart two things are now. */
export function rangeBetween(state: GameState, a: GameObject, b: GameObject): number {
    return distance(positionOf(state, a), positionOf(state, b));
}

/** Puts something where it's wanted, holding still. */
export function place(state: GameState, object: MobileObject, { x, y }: Vector2D, angle = 0) {
    object.setMotion(new MotionKeyframe(state.currentTime, x, y, angle));
}

/**
 * Has a ship's commander notice what's changed. It skips some updates at low skill, so it's given plenty.
 * If it's to notice something that has only just spawned, play one tick first, as that's what updates what each ship knows of.
 */
export function letCommanderNotice(state: GameState, ship: AiShip) {
    for (let i = 0; i < 30; i++) {
        ship.ai.commander.update(ship.ai.blackboard, state.currentTime);
    }
}

/** Something a scripted crew does, given how long it's been playing. It's called before every tick of the game, which is every tenth of a second. */
export type Behaviour<Crew> = (crew: Crew, elapsedMs: number) => void;

/**
 * Plays an encounter out with a scripted crew, AI and all, until it's decided, the crew is destroyed, or time's up.
 * Behaviours can keep count of what they've done, so make them afresh for each run.
 * `afterTick` is for noting how it's going. It's given the same time as the behaviours were before that tick, and isn't called once the crew has been destroyed.
 */
export function runCrew<Crew extends { state: GameState }>(
    crew: Crew,
    maxMs: number,
    behaviours: readonly Behaviour<Crew>[] = [],
    afterTick?: (elapsedMs: number) => void
): { seconds: number; outcome: EncounterOutcome | null | 'crew destroyed' } {
    const { state } = crew;
    let elapsed = 0;

    for (; elapsed < maxMs && state.encounter?.outcome === null; elapsed += stepMs) {
        for (const behaviour of behaviours) {
            behaviour(crew, elapsed);
        }

        state.tick(stepMs);

        // The game ends, and the encounter with it, if the crew is destroyed.
        if (!state.encounter) {
            break;
        }

        afterTick?.(elapsed);
    }

    return { seconds: elapsed / 1000, outcome: state.encounter ? state.encounter.outcome : 'crew destroyed' };
}
