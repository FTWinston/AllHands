import { RelationshipType } from 'common-data/features/space/types/RelationshipType';
import { RelationshipMarker } from 'common-ui/features/spacemap/components/RelationshipMarker';
import { getColors } from 'common-ui/features/spacemap/utils/relationshipColors';
import { relationshipNames } from 'common-ui/features/spacemap/utils/relationshipNames';
import { classNames } from 'common-ui/utils/classNames';
import styles from './RelationshipLabel.module.css';

type Props = {
    relationship: RelationshipType;
    className?: string;
};

/** Says whose side a target is on, with the marker that it has on the maps. Something that's on nobody's side is only called a target. */
export const RelationshipLabel = ({ relationship, className }: Props) => {
    const name = relationshipNames[relationship];

    return name
        ? (
            <span className={classNames(styles.root, className)} style={{ color: getColors(relationship)[1] }}>
                <RelationshipMarker relationship={relationship} className={styles.marker} />
                {name}
            </span>
        )
        : <span className={classNames(styles.root, className)}>Target</span>;
};
