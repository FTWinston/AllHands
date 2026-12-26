import { RelationshipType } from 'common-data/features/space/types/RelationshipType';
import { relationshipNames } from 'common-ui/features/spacemap/utils/relationshipNames';

/** A target's full name, for screen readers: what the crew calls it (if anything), its own name, and whose side it's on, such as "Alpha Raider, hostile". */
export function describeTarget(name: string, contactLabel: string | undefined, relationship: RelationshipType): string {
    const fullName = contactLabel ? `${contactLabel} ${name}` : name;
    const relationshipName = relationshipNames[relationship];

    return relationshipName ? `${fullName}, ${relationshipName.toLowerCase()}` : fullName;
}
