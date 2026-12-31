import { SystemEffectDefinition } from 'common-data/features/ships/types/SystemEffectDefinition';
import { ComponentType, JSX } from 'react';

export interface SystemEffectDescription {
    name: string;
    description: JSX.Element;
    /** What it does, in a sentence or three, for the cards that name it in their text (see `Keyword`). It's read by someone who may have none of it, so it can't use its level. */
    keyword?: string;
    image: ComponentType<{ className?: string }>;
}

export type UISystemEffectDefinition = SystemEffectDefinition & SystemEffectDescription;
