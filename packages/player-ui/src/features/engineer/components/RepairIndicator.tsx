import { useDraggable } from '@dnd-kit/core';
import { classNames } from 'common-ui/utils/classNames';
import { ActiveCardInfo, useActiveCard, useIsHeld, useTapToPlay } from 'src/features/cardui/components/DragCardProvider';
import { usePaused } from 'src/hooks/usePaused';
import { default as RepairIcon } from '../assets/repair.svg?react';
import styles from './RepairIndicator.module.css';

type Props = {
    value: number;
    max: number;
};

/** Repair capacity is spent on a system like a card would be, though it isn't one. */
const repairInfo = { targetType: 'system', isAlternateDrag: true } as ActiveCardInfo;

export const RepairIndicator = (props: Props) => {
    const isPaused = usePaused();
    const disabled = props.value <= 0 || isPaused;
    const isActive = useActiveCard()?.isAlternateDrag === true;
    const isHeld = useIsHeld() && isActive;
    const { hold, release } = useTapToPlay();
    const press = () => {
        if (isHeld) {
            release();
        } else if (!disabled) {
            hold(repairInfo);
        }
    };

    // It's a button too, so isn't described as only being draggable.
    const { attributes: { 'aria-describedby': _instructions, 'aria-roledescription': _roleDescription, ...attributes }, listeners, setNodeRef, isDragging } = useDraggable({
        id: 'repair-energy',
        data: repairInfo,
        disabled,
    });

    const fillPercent = props.max > 0 ? Math.min(100, (props.value / props.max) * 100) : 0;

    return (
        // eslint-disable-next-line jsx-a11y/no-static-element-interactions -- dnd-kit's attributes make it a button that can be focused.
        <div
            ref={setNodeRef}
            className={classNames(
                styles.indicatorBar,
                isDragging || isHeld ? styles.dragging : null,
                props.value > 0 ? styles.hasValue : null
            )}
            {...listeners}
            {...attributes}
            onClick={press}
            onKeyDown={(event) => {
                if (event.key === 'Enter' || event.key === ' ') {
                    event.preventDefault();
                    press();
                }
            }}
        >
            <div className={styles.fill} style={{ height: `${fillPercent}%` }} />
            {/* The same icon as beside each system's damage that can be repaired, so it's clear they go together. */}
            <RepairIcon className={styles.icon} aria-hidden="true" />
            <span className={styles.label}>
                Repair capacity:
                {' '}
                {props.value}
                {' / '}
                {props.max}
            </span>
        </div>
    );
};
