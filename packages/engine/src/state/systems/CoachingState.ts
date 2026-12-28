import { Schema, type } from '@colyseus/schema';
import type { CardType } from 'common-data/features/cards/utils/cardDefinitions';
import type { CoachingInfo } from 'common-data/features/space/types/CoachingInfo';

export class CoachingState extends Schema implements CoachingInfo {
    constructor(text: string, cardType: CardType | null) {
        super();
        this.text = text;
        this.cardType = cardType;
    }

    @type('string') readonly text: string;
    @type('string') readonly cardType: CardType | null;
}
