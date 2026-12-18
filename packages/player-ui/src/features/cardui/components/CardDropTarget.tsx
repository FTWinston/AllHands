import { useDroppable } from '@dnd-kit/core';
import { CardTargetType } from 'common-data/features/cards/types/CardTargetType';
import { classNames } from 'common-ui/utils/classNames';
import { ComponentPropsWithRef, ElementType, PropsWithChildren, RefObject, useCallback } from 'react';
import styles from './CardDropTarget.module.css';
import { ActiveCardInfo, useActiveCard } from './DragCardProvider';

type Props<C extends ElementType = 'div'> = PropsWithChildren<{
    id: string;
    className?: string;
    targetType: CardTargetType | 'any';
    canAcceptCard?: (card: ActiveCardInfo) => boolean;
    render?: C;
    disabled?: boolean;
    droppingClassName?: string;
    couldDropClassName?: string;
    /** The element the drag arrow points at while a card is over this target, if not the target itself, e.g. the part of it that a dropped card goes into. */
    arrowTargetRef?: RefObject<Element | null>;
}> & ComponentPropsWithRef<C>;

export function CardDropTarget<C extends ElementType = 'div'>(props: Props<C>) {
    const activeCard = useActiveCard();

    const { id, className, targetType, canAcceptCard, render, disabled, children, couldDropClassName, droppingClassName, arrowTargetRef, ref, ...otherProps } = props;

    // Priority cards can't be discarded ('any'), only played.
    const matchesActiveCard = disabled !== true && activeCard
        && (activeCard.isDamaged ? targetType === 'any' : (targetType === activeCard.targetType || (targetType === 'any' && !activeCard.isPriority)))
        && (canAcceptCard === undefined || canAcceptCard(activeCard));

    const { setNodeRef, isOver } = useDroppable({
        id: disabled ? '' : id,
        disabled: !matchesActiveCard,
        data: {
            targetType,
            canAcceptCard,
            arrowTargetRef,
        },
    });

    const mergedRef = useCallback((node: Element | null) => {
        setNodeRef(node as HTMLElement | null);
        if (typeof ref === 'function') {
            ref(node as never);
        } else if (ref != null) {
            (ref as RefObject<Element | null>).current = node;
        }
    }, [setNodeRef, ref]);

    const willDropHere = isOver && matchesActiveCard;
    const couldDropHere = !isOver && matchesActiveCard;

    const Component = render ?? 'div';

    const componentClasses = classNames(
        styles.dropTarget,
        targetType === 'no-target' || targetType === 'choice' ? styles.noSpecificTarget : null,
        willDropHere ? styles.dropping : null,
        willDropHere ? droppingClassName : null,
        couldDropHere ? styles.couldDrop : null,
        couldDropHere ? couldDropClassName : null,
        className);

    return (
        <Component
            ref={disabled ? undefined : mergedRef}
            key={disabled ? 1 : 0}
            className={componentClasses}
            {...otherProps}
        >
            {children}
        </Component>
    );
};
