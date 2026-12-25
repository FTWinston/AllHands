/** Every kind of thing that a card can be played on. */
export const cardTargetTypes = ['no-target', 'weapon-slot', 'weapon', 'system', 'enemy', 'location', 'choice', 'scan', 'ship'] as const;

export type CardTargetType = typeof cardTargetTypes[number];
