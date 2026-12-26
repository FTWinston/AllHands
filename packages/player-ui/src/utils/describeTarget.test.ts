import { RelationshipType } from 'common-data/features/space/types/RelationshipType';
import { describe, expect, it } from 'vitest';
import { describeTarget } from './describeTarget';

describe('describeTarget', () => {
    it('says whose side the target is on', () => {
        expect(describeTarget('Raider', 'Alpha', RelationshipType.Hostile)).toBe('Alpha Raider, hostile');
        expect(describeTarget('Marrow', 'Bravo', RelationshipType.Friendly)).toBe('Bravo Marrow, friendly');
        expect(describeTarget('Picket', 'Charlie', RelationshipType.Neutral)).toBe('Charlie Picket, neutral');
    });

    it('only names something that has no label, or is on nobody\'s side', () => {
        expect(describeTarget('Raider', undefined, RelationshipType.Hostile)).toBe('Raider, hostile');
        expect(describeTarget('Asteroid', 'Delta', RelationshipType.None)).toBe('Delta Asteroid');
    });
});
