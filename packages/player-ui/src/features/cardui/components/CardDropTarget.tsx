import { useDroppable } from '@dnd-kit/core';
import { CardTargetType } from 'common-data/features/cards/types/CardTargetType';
import { classNames } from 'common-ui/utils/classNames';
import { ComponentPropsWithRef, ElementType, KeyboardEvent, MouseEvent, PropsWithChildren, RefObject, useCallback, useEffect, useLayoutEffect, useRef } from 'react';
import styles from './CardDropTarget.module.css';
import { ActiveCardInfo, canPlayOn, CardTarget, useActiveCard, useIsHeld, useOverTargetId, useTapToPlay } from './DragCardProvider';

type Props<C extends ElementType = 'div'> = PropsWithChildren<{
    id: string;
    /** Names this target, for screen readers, as it's a button while a card that it takes has been picked up by tapping. Only targets that a card isn't aimed at can do without. */
    label?: string;
    /** Leaves pressing this target to whatever it's in. */
    ignoreTaps?: boolean;
    className?: string;
    targetType: CardTargetType | 'any';
    canAcceptCard?: (card: ActiveCardInfo) => boolean;
    render?: C;
    disabled?: boolean;
    droppingClassName?: string;
    couldDropClassName?: string;
    /**
     * For something made up of a lot of smaller targets, such as the hexagons of a map, which would be slow to each have one of these.
     * Finds which of them is at a point in the window, or null if there isn't one there that takes the card, which is then played on that one's id instead of this one's.
     * They have to show for themselves which one a card is over (see `useOverTargetId`), and which could take it.
     */
    findTargetAt?: CardTarget['findTargetAt'];
    /** The element the drag arrow points at while a card is over this target, if not the target itself, e.g. the part of it that a dropped card goes into. */
    arrowTargetRef?: RefObject<Element | null>;
}> & ComponentPropsWithRef<C>;

export function CardDropTarget<C extends ElementType = 'div'>(props: Props<C>) {
    const activeCard = useActiveCard();

    const isHeld = useIsHeld();
    const chosenTargetId = useOverTargetId();
    const { playOn, registerTarget, recheckTarget } = useTapToPlay();

    const { id, label, ignoreTaps, className, targetType, canAcceptCard, render, disabled, children, couldDropClassName, droppingClassName, findTargetAt, arrowTargetRef, ref, ...otherProps } = props;

    const matchesActiveCard = disabled !== true && activeCard !== null && canPlayOn(activeCard, { targetType, canAcceptCard });

    useEffect(
        () => disabled || ignoreTaps ? undefined : registerTarget(id, { targetType, canAcceptCard }),
        [id, targetType, canAcceptCard, disabled, ignoreTaps, registerTarget]
    );

    const { setNodeRef, isOver: isDraggedOver } = useDroppable({
        id: disabled ? '' : id,
        disabled: !matchesActiveCard,
        data: {
            targetType,
            canAcceptCard,
            findTargetAt,
            arrowTargetRef,
        },
    });

    // Which of its smaller targets a card is over, if any, can change with the pointer staying still.
    useEffect(() => {
        if (findTargetAt && isDraggedOver) {
            recheckTarget();
        }
    });

    const nodeRef = useRef<Element | null>(null);
    const mergedRef = useCallback((node: Element | null) => {
        nodeRef.current = node;
        setNodeRef(node as HTMLElement | null);
        if (typeof ref === 'function') {
            ref(node as never);
        } else if (ref != null) {
            (ref as RefObject<Element | null>).current = node;
        }
    }, [setNodeRef, ref]);

    const isOver = isDraggedOver || (isHeld && chosenTargetId === id);
    const willDropHere = isOver && matchesActiveCard && !findTargetAt;
    const couldDropHere = !isOver && matchesActiveCard && !findTargetAt;

    const Component = render ?? 'div';

    const isButton = isHeld && matchesActiveCard && !ignoreTaps;

    // Anything within it that would usually be pressed has to wait, apart from any smaller targets, which are marked as buttons by the time this runs.
    useLayoutEffect(() => {
        if (!isButton || !nodeRef.current) {
            return;
        }

        const contents = [...nodeRef.current.children].filter((child): child is HTMLElement => child instanceof HTMLElement
            && !child.inert && !child.matches('[data-target-button]') && !child.querySelector('[data-target-button]'));

        contents.forEach(child => child.inert = true);
        return () => contents.forEach(child => child.inert = false);
    }, [isButton, children]);

    const press = (event: MouseEvent | KeyboardEvent) => {
        event.preventDefault();
        event.stopPropagation();
        playOn(activeCard!, id, { targetType, canAcceptCard }, event.currentTarget);
    };
    const buttonProps = isButton
        ? {
            'role': 'button',
            'data-target-button': '',
            'tabIndex': 0,
            'aria-label': label,
            'onClickCapture': press,
            // Nor should it take the focus.
            'onMouseDownCapture': (event: MouseEvent) => event.preventDefault(),
            'onKeyDown': (event: KeyboardEvent) => {
                if (event.target === event.currentTarget && (event.key === 'Enter' || event.key === ' ')) {
                    press(event);
                }
            },
        }
        : undefined;

    const componentClasses = classNames(
        styles.dropTarget,
        targetType === 'no-target' || targetType === 'choice' ? styles.noSpecificTarget : null,
        willDropHere ? styles.dropping : null,
        willDropHere ? droppingClassName : null,
        couldDropHere ? styles.couldDrop : null,
        couldDropHere ? couldDropClassName : null,
        isButton ? styles.button : null,
        className);

    return (
        <Component
            ref={disabled ? undefined : mergedRef}
            key={disabled ? 1 : 0}
            className={componentClasses}
            {...otherProps}
            {...buttonProps}
        >
            {children}
        </Component>
    );
};
