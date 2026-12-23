import { useEffect } from 'react';
import { focusHand } from 'src/features/cardui/utils/focusHand';

/** Moves focus to a prompt when it appears, which has a screen reader read it out, and then on to the hand once it's gone. */
export function usePromptFocus(prompt: HTMLElement | null) {
    useEffect(() => {
        prompt?.focus({ preventScroll: true });
        return prompt ? () => {
            focusHand();
        } : undefined;
    }, [prompt]);
}
