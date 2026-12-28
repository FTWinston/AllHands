import { cardDefinitions } from 'common-data/features/cards/utils/cardDefinitions';
import { cardTypes } from 'common-data/features/cards/utils/cardTypes';
import { isCardTrait } from 'common-data/features/cards/utils/isCardTrait';
import { stationKinds } from 'common-data/features/sectors/utils/isStationKind';
import { crewRoleNames } from 'common-data/features/ships/types/CrewRole';
import { shipSystems } from 'common-data/features/ships/types/ShipSystem';
import { playerShipTypes } from 'common-data/features/ships/utils/playerShips';
import { gameDifficulties } from 'common-data/types/GameDifficulty';
import { campaignSteps } from '../campaign/CampaignProgress';
import { salvageKinds } from '../campaign/Economy';
import { sectorThemes } from '../campaign/sectorThemes';
import { shape } from '../commands/messageShape';
import { getEncounterDefinition, hasEncounter } from '../encounters/EncounterRegistry';
import { savedRunVersion, type SavedRun } from './SavedRun';
import type { SectorNodeInfo } from 'common-data/features/sectors/types/SectorNodeInfo';
import type { SavedRunProblem } from 'common-data/types/SavedRunInfo';

/** A saved run that can't be used, and why. */
export class SavedRunError extends Error {
    constructor(readonly problem: SavedRunProblem, message: string) {
        super(message);
    }
}

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);

/** Whether every value in a list, or every one of an object's, is what it should be. */
const everyValue = (value: unknown, isValid: (item: unknown) => boolean) => typeof value === 'object' && value !== null && Object.values(value).every(isValid);
const isList = (value: unknown, isValid: (item: unknown) => boolean) => Array.isArray(value) && value.every(isValid);

const isString = (value: unknown) => typeof value === 'string';
const isCount = (value: unknown) => Number.isInteger(value) && (value as number) >= 0;

const hasRunFields = shape({ version: 'integer', runId: 'string', randomState: 'integer', difficulty: gameDifficulties, runDifficulty: gameDifficulties });
const hasProgressFields = shape({ sectorNumber: 'integer', next: campaignSteps });
const hasSectorFields = shape({ id: 'string', startNodeId: 'string', bossNodeId: 'string' });
const hasNodeFields = shape({ id: 'string', kind: ['combat', 'boss', ...stationKinds], encounterId: 'string', name: 'string', gridReference: 'string', x: 'number', y: 'number' });
const hasCardFields = shape({ type: 'string' });

/** Every card that's damaged is stabilised between encounters. */
const isCard = (card: unknown) => hasCardFields(card) && (!('traits' in card) || (
    isRecord(card.traits)
    && everyValue(card.traits, isCount)
    && !Object.hasOwn(card.traits, 'damaged')
    && !Object.hasOwn(card.traits, 'critical')
));

function isProgress(progress: unknown): boolean {
    if (!hasProgressFields(progress)) {
        return false;
    }

    const { sector, visitedNodeIds } = progress as Record<string, unknown>;
    if (!hasSectorFields(sector) || !isList((sector as Record<string, unknown>).nodes, node => hasNodeFields(node) && isList((node as Record<string, unknown>).next, isString))) {
        return false;
    }

    const nodes = new Map((sector as unknown as { nodes: SectorNodeInfo[] }).nodes.map(node => [node.id, node]));
    const isNodeId = (id: unknown) => isString(id) && nodes.has(id as string);
    if (!isNodeId(sector.startNodeId) || !isNodeId(sector.bossNodeId) || ![...nodes.values()].every(node => [...node.next].every(isNodeId)) || !isList(visitedNodeIds, isNodeId)) {
        return false;
    }

    const visited = visitedNodeIds as string[];
    const followsRoute = visited[0] === sector.startNodeId && visited.slice(1).every((id, index) => [...nodes.get(visited[index])!.next].includes(id));
    if (!followsRoute) {
        return false;
    }

    // The map is for choosing where to go next, and after the boss there's nowhere.
    const isAtBoss = visited.at(-1) === sector.bossNodeId;
    return progress.next === 'encounter' || isAtBoss === (progress.next === 'outro');
}

function isShip(ship: unknown): boolean {
    if (!isRecord(ship)) {
        return false;
    }

    const { type, antimatter, ordersPlaced, lastSalvageRecipient, repairCapacity, salvageDue, decks, pendingOrders } = ship;
    return isString(type)
        && isCount(antimatter)
        && isCount(ordersPlaced)
        && isCount(repairCapacity)
        && (lastSalvageRecipient === null || (crewRoleNames as readonly unknown[]).includes(lastSalvageRecipient))
        && (salvageDue === null || (salvageKinds as readonly unknown[]).includes(salvageDue))
        && isRecord(decks)
        && shipSystems.every(system => isList(decks[system], isCard))
        // A ship can't do without either of these.
        && (decks.hull as unknown[]).length > 0
        && (decks.reactor as unknown[]).length > 0
        && isRecord(pendingOrders)
        && everyValue(pendingOrders, isString);
}

const isSavedRun = (run: unknown): run is SavedRun => hasRunFields(run) && isProgress((run as Record<string, unknown>).progress) && isShip((run as Record<string, unknown>).ship);

/** Says what a saved run needs that this version of the game doesn't have, or null if it has it all. */
function findMissing({ progress, ship }: SavedRun): string | null {
    const { sectorNumber, sector } = progress;
    if (sectorThemes[sectorNumber - 1]?.id !== sector.id) {
        return `sector ${sectorNumber} isn't ${sector.id}`;
    }

    if (!playerShipTypes.includes(ship.type)) {
        return `there's no ${ship.type} ship`;
    }

    const usedCardTypes = [...Object.values(ship.decks).flat().map(card => card.type), ...Object.values(ship.pendingOrders)];
    const missingCard = usedCardTypes.find(type => !cardTypes.includes(type));
    if (missingCard !== undefined) {
        return `there's no ${missingCard} card`;
    }

    for (const system of shipSystems) {
        const misplaced = ship.decks[system].find(({ type }) => cardDefinitions[type].system !== system);
        if (misplaced) {
            return `${misplaced.type} is no longer one of ${system}'s cards`;
        }
    }

    const missingTrait = Object.values(ship.decks).flat().flatMap(card => Object.keys(card.traits ?? {})).find(trait => !isCardTrait(trait));
    if (missingTrait !== undefined) {
        return `there's no ${missingTrait} trait`;
    }

    // One that now asks something else of the crew would be described as it used to be.
    const changed = sector.nodes.find(({ kind, encounterId, objective }) =>
        !hasEncounter(encounterId) || getEncounterDefinition(encounterId).kind !== kind || getEncounterDefinition(encounterId).objective?.type !== objective?.type
    );
    return changed ? `the ${changed.encounterId} encounter has gone, or changed` : null;
}

/** Reads the text of a saved run, throwing a `SavedRunError` if it can't be continued. It comes from a file, so could hold anything. */
export function parseSavedRun(text: string): SavedRun {
    let run: unknown;
    try {
        run = JSON.parse(text);
    } catch {
        throw new SavedRunError('damaged', "it isn't JSON");
    }

    if (isRecord(run) && Number.isInteger(run.version) && run.version !== savedRunVersion) {
        throw new SavedRunError('otherVersion', `it's version ${run.version as number}, and this only reads version ${savedRunVersion}`);
    }

    if (!isSavedRun(run)) {
        throw new SavedRunError('damaged', "it doesn't hold what a saved run does");
    }

    const missing = findMissing(run);
    if (missing !== null) {
        throw new SavedRunError('otherVersion', missing);
    }

    return run;
}
