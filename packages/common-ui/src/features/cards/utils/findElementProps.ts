import { FC, isValidElement, ReactNode } from 'react';

/** The props of every use of the given component in something that's yet to be rendered, such as a card's description, in order. It doesn't look inside other components. */
export function findElementProps<TProps>(node: ReactNode, component: FC<TProps>): TProps[] {
    if (Array.isArray(node)) {
        return node.flatMap(child => findElementProps(child as ReactNode, component));
    }

    if (!isValidElement(node)) {
        return [];
    }

    const { children } = node.props as { children?: ReactNode };
    const found = findElementProps(children, component);
    return node.type === component ? [node.props as TProps, ...found] : found;
}
