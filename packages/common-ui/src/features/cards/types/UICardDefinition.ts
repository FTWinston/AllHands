import { Snapshot } from '@colyseus/react';
import { CardDefinition } from 'common-data/features/cards/types/CardDefinition';
import { ReactNode } from 'react';

export interface CardDescription {
    name: string;
    description: ReactNode;
    image: ReactNode;
}

export type UICardDefinition = Snapshot<CardDefinition> & CardDescription & {
    /** What a screen reader says for its cost, when that isn't an amount of power. */
    costLabel?: string;
};

export type UICardInstance = UICardDefinition & {
    id: number;
};
