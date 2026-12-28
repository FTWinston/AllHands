import type { CardType } from '../../cards/utils/cardDefinitions';

/** A hint for one crew member, shown on their own phone, about how to do something. */
export interface CoachingInfo {
    /** One short line. It says what to press or drag, and never anything that another crew member is there to tell them. */
    text: string;
    /** The kind of card in their hand that it's about, which stands out while the hint is shown. Null if it isn't about one. */
    cardType: CardType | null;
}
