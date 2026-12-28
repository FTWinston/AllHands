import type { SectorInfo } from 'common-data/features/sectors/types/SectorInfo';

/** What a crew was about to do when their progress was noted: play the encounter at the node they're on, choose their next one on the map, or finish the sector. */
export const campaignSteps = ['encounter', 'map', 'outro'] as const;

export type CampaignStep = typeof campaignSteps[number];

/** Where a crew has got to in the campaign, between encounters, which is enough to carry on from (see `Campaign.continueFrom`). */
export interface CampaignProgress {
    sectorNumber: number;
    /** Its messages aren't here, as they come from the sector's theme. */
    sector: Pick<SectorInfo, 'id' | 'nodes' | 'startNodeId' | 'bossNodeId'>;
    /** In order, from the start node to the one they're at. */
    visitedNodeIds: string[];
    next: CampaignStep;
}
