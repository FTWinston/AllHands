import { RelationshipType } from 'common-data/features/space/types/RelationshipType';

/** What each relationship to the viewer is called. Something that's on nobody's side has nothing to call it. */
export const relationshipNames: Record<RelationshipType, string | null> = {
    [RelationshipType.None]: null,
    [RelationshipType.Hostile]: 'Hostile',
    [RelationshipType.Neutral]: 'Neutral',
    [RelationshipType.Friendly]: 'Friendly',
    [RelationshipType.Unknown]: 'Unknown',
    [RelationshipType.Self]: 'Own ship',
};
