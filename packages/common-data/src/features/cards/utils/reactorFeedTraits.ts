import { ShipSystem, shipSystems } from '../../ships/types/ShipSystem';
import type { ReactorFeedTrait } from '../types/CardTrait';

/** Whether a reactor card makes a system draw instead of its own system, or as well as it. */
export type ReactorFeedKind = 'rerouted' | 'split';

export function getReactorFeedTrait(kind: ReactorFeedKind, system: ShipSystem): ReactorFeedTrait {
    return `${kind}${system[0].toUpperCase()}${system.substring(1)}` as ReactorFeedTrait;
}

const feeds: ReadonlyMap<string, { kind: ReactorFeedKind; system: ShipSystem }> = new Map(
    shipSystems.flatMap(system => (['rerouted', 'split'] as const).map(kind => [getReactorFeedTrait(kind, system), { kind, system }] as const))
);

export function isReactorFeedTrait(trait: string): trait is ReactorFeedTrait {
    return feeds.has(trait);
}

/** What a reactor feed trait does, and which system it's for. */
export function parseReactorFeedTrait(trait: ReactorFeedTrait) {
    return feeds.get(trait)!;
}
