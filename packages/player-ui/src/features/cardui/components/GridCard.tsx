import { Snapshot } from '@colyseus/react';
import { CardInstance } from 'common-data/features/cards/types/CardInstance';
import { Card } from 'common-ui/features/cards/components/Card';
import { getCardKeywords } from 'common-ui/features/cards/utils/getCardKeywords';
import { getCardDefinition } from 'common-ui/features/cards/utils/getUiCardDefinition';
import { classNames } from 'common-ui/utils/classNames';
import { FC, HTMLAttributes, ReactNode, Ref, SyntheticEvent, useEffect, useRef, useState } from 'react';
import cardGridStyles from './CardGrid.module.css';

type Props = Omit<HTMLAttributes<HTMLDivElement>, 'onFocus' | 'onBlur'> & {
    card: Snapshot<CardInstance>;
    /** Shown beneath the card only while it's focused, and so zoomed in, e.g. a button to choose it. */
    action?: ReactNode;
    /** Greyed out, e.g. as it can't be chosen. It can still be focused, to zoom in and read it. */
    disabled?: boolean;
    /** Hide its trait descriptions even while it's focused, e.g. while it's being dragged. */
    hideTraitDescriptions?: boolean;
    ref?: Ref<HTMLDivElement>;
};

/** Pressing its action shouldn't also start dragging the card. */
const stopPropagation = (e: SyntheticEvent) => e.stopPropagation();

/** How far a card's trait descriptions reach beyond it, and its power cost, which is always on its left, in ems (see CardDisplay's CSS). */
const traitsReach = 10.5;
const costReach = 0.7;

/** How long a card takes to zoom in, in ms (see CardGrid's CSS). */
const zoomDuration = 200;

/** Moves a card over as it zooms in, by no more than it takes to keep it on the screen, along with its trait descriptions if they're showing. */
function setZoomShift(element: HTMLElement, showsTraits: boolean) {
    const style = getComputedStyle(element);
    const zoom = parseFloat(style.getPropertyValue('--card-zoom'));
    const fullSize = zoom / parseFloat(style.getPropertyValue('--card-scale'));
    const em = parseFloat(style.fontSize) * fullSize;
    const halfWidth = element.offsetWidth / 2 * fullSize;

    // Where it is without being zoomed or moved, as it may already be part of the way there. The body is what screens are confined to (see frame.css).
    const middle = element.offsetParent!.getBoundingClientRect().left + element.offsetLeft + element.offsetWidth / 2;
    const screen = document.body.getBoundingClientRect();
    const margin = 4;

    // They're on the side with more room.
    const traitsOnRight = middle <= screen.left + screen.width / 2 + 1;
    const leftmost = screen.left + margin + halfWidth + (showsTraits && !traitsOnRight ? traitsReach : costReach) * em;
    const rightmost = screen.right - margin - halfWidth - (showsTraits && traitsOnRight ? traitsReach * em : 0);
    const shift = Math.max(leftmost, Math.min(rightmost, middle)) - middle;

    element.style.setProperty('--zoom-shift', `${shift}px`);
}

/** A card in a card grid (e.g. for sale, delivered by a work order, or in a deck), which zooms in when hovered or focused. */
export const GridCard: FC<Props> = ({ card, action, disabled, hideTraitDescriptions, className, ...props }) => {
    const [isFocused, setIsFocused] = useState(false);
    const { traits, description } = getCardDefinition(card.type);
    const hasTraits = !!traits?.length || Object.keys(card.extraTraits ?? {}).length > 0 || getCardKeywords(description).length > 0;

    // On a short screen, some of it can be out of sight once it has zoomed in: the action beneath it, or its foot if it has none.
    const focusedCard = useRef<HTMLDivElement>(null);
    const actionRef = useRef<HTMLDivElement>(null);
    useEffect(() => {
        if (!isFocused) {
            return;
        }

        const timeout = setTimeout(() => (actionRef.current ?? focusedCard.current)?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }), zoomDuration);
        return () => clearTimeout(timeout);
    }, [isFocused]);

    return (
        <div
            // eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- Focusing a card zooms in and shows its trait descriptions, as tapping one in a hand does.
            tabIndex={0}
            role="group"
            aria-label={getCardDefinition(card.type).name}
            {...props}
            className={classNames(cardGridStyles.card, className)}
            onPointerEnter={e => setZoomShift(e.currentTarget, isFocused && hasTraits)}
            onFocus={(e) => {
                setIsFocused(true);
                focusedCard.current = e.currentTarget;
                setZoomShift(e.currentTarget, hasTraits);
            }}
            // Focus moving to its action doesn't count as leaving it.
            onBlur={(e) => {
                const isStillFocused = e.currentTarget.contains(e.relatedTarget);
                setIsFocused(isStillFocused);
                setZoomShift(e.currentTarget, isStillFocused && hasTraits);
            }}
        >
            <Card
                type={card.type}
                modifiers={card.modifiers}
                extraTraits={card.extraTraits}
                showTraitDescriptions={isFocused && !hideTraitDescriptions}
                disabled={disabled}
            />

            {action && (
                // eslint-disable-next-line jsx-a11y/no-static-element-interactions -- Only stops presses on its action from reaching the card.
                <div ref={actionRef} className={cardGridStyles.action} onMouseDown={stopPropagation} onTouchStart={stopPropagation}>
                    {action}
                </div>
            )}
        </div>
    );
};
