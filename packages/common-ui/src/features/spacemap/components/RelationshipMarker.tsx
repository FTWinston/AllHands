import { RelationshipType } from 'common-data/features/space/types/RelationshipType';
import { FC, ReactNode } from 'react';
import { getColors } from '../utils/relationshipColors';

type Props = {
    relationship: RelationshipType;
    className?: string;
    /** Says what it means, for anyone who can't see it. Leave this out if there's text beside it that does. */
    ariaLabel?: string;
};

function getShape(relationship: RelationshipType): ReactNode {
    switch (relationship) {
        case RelationshipType.Hostile:
            return <path d="M0-1L1 0L0 1L-1 0Z" />;
        case RelationshipType.Friendly:
        case RelationshipType.Self:
            return <circle r="0.9" />;
        case RelationshipType.Neutral:
            return <rect x="-0.8" y="-0.8" width="1.6" height="1.6" />;
        default:
            return <path d="M0-1L1 0.8L-1 0.8Z" />;
    }
}

/** A marker whose shape and colour say whose side something is on. They're the same as the maps have beside each contact's label (see `drawContactLabels`). */
export const RelationshipMarker: FC<Props> = ({ relationship, className, ariaLabel }) => (
    <svg
        className={className}
        viewBox="-1 -1 2 2"
        fill={getColors(relationship)[1]}
        role={ariaLabel ? 'img' : undefined}
        aria-label={ariaLabel}
        aria-hidden={ariaLabel ? undefined : true}
    >
        {getShape(relationship)}
    </svg>
);
