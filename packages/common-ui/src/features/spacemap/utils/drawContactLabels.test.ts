import { type GameObjectInfo } from 'common-data/features/space/types/GameObjectInfo';
import { RelationshipType } from 'common-data/features/space/types/RelationshipType';
import { getDisplayRelationship } from 'common-data/features/space/utils/getDisplayRelationship';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { drawContactLabels } from './drawContactLabels';

vi.mock('common-data/features/space/utils/getDisplayRelationship');

const contact = { id: 'a', motion: [{ time: 0, x: 0, y: 0, angle: 0 }] } as unknown as GameObjectInfo;

/** Draws a contact's label with a context that only notes down the calls made on it. */
function getCalls(relationship: RelationshipType) {
    vi.mocked(getDisplayRelationship).mockReturnValue(relationship);

    const calls: { name: string; args: unknown[] }[] = [];
    const note = (name: string) => (...args: unknown[]) => {
        calls.push({ name, args });
    };
    const ctx = Object.fromEntries(
        ['save', 'restore', 'beginPath', 'closePath', 'moveTo', 'lineTo', 'arc', 'rect', 'fill', 'fillRect', 'fillText'].map(name => [name, note(name)])
    );

    drawContactLabels(
        { ...ctx, measureText: () => ({ width: 40 }) } as unknown as CanvasRenderingContext2D,
        [contact], { a: 'Alpha' }, {} as Parameters<typeof drawContactLabels>[3], 0, 1
    );

    return calls;
}

describe('drawContactLabels', () => {
    beforeEach(() => vi.resetAllMocks());

    it('marks each relationship with a different shape, not just a different colour', () => {
        const shapes = [RelationshipType.Hostile, RelationshipType.Friendly, RelationshipType.Neutral, RelationshipType.Unknown]
            .map(relationship => JSON.stringify(getCalls(relationship).filter(call => ['moveTo', 'lineTo', 'arc', 'rect'].includes(call.name))));

        expect(new Set(shapes).size).toBe(4);
        expect(shapes).not.toContain('[]');
    });

    it('has room on the plate for the marker as well as the label', () => {
        const calls = getCalls(RelationshipType.Hostile);
        const [plateX, , plateWidth] = calls.find(call => call.name === 'fillRect')!.args as number[];
        const textX = calls.find(call => call.name === 'fillText')!.args[1] as number;

        expect(plateX + plateWidth).toBeGreaterThanOrEqual(textX + 40);
    });
});
