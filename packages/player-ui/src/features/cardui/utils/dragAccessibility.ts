/** Whatever can be done by dragging can also be done with buttons, which say what they do, so dragging has nothing to add for a screen reader. */
export const dragAccessibility = {
    announcements: {
        onDragStart: () => undefined,
        onDragOver: () => undefined,
        onDragEnd: () => undefined,
        onDragCancel: () => undefined,
    },
    screenReaderInstructions: { draggable: '' },
};
