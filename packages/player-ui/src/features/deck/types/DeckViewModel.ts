import type { Snapshot } from '@colyseus/react';
import type { CardInstance } from 'common-data/features/cards/types/CardInstance';

/** Everything needed to show a crew member's "my deck" view, outside of an encounter (see `useDeckView`). */
export type DeckViewModel = {
    /** The crew member's deck, in draw order. */
    cards: Snapshot<CardInstance[]>;
    isOpen: boolean;
    setOpen: (open: boolean) => void;
    /** At a station, cards can be re-ordered, and the view opens automatically on arrival at one without a choice of cards to make first. */
    atStation: boolean;
    /** Cards can be sold here: at a station, except the first sector's outfitting station (see `canSellAtStation`). */
    canSell: boolean;
    moveCard: (cardId: number, toIndex: number) => void;
    sellCard: (cardId: number) => void;
};
