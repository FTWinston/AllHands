import { createContext, useContext, useEffect, useRef } from 'react';

type CardRefusedListener = (cardId: number) => void;

/** Has a listener called with the id of each card that the server refuses to play, returning how to stop. Where there's no game, such as in the lobby, none ever are. */
export const CardRefusalContext = createContext<(listener: CardRefusedListener) => () => void>(() => () => {});

/** Calls the listener when the server refuses to play a card. That's after it was shown being played, as that doesn't wait for the server. */
export function useCardRefused(listener: CardRefusedListener) {
    const listen = useContext(CardRefusalContext);
    const listenerRef = useRef(listener);
    listenerRef.current = listener;

    useEffect(() => listen(cardId => listenerRef.current(cardId)), [listen]);
}
