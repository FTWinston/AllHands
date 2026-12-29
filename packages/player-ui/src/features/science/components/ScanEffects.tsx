import { Snapshot } from '@colyseus/react';
import { ScannedBaseInfo } from 'common-data/features/space/types/GameObjectInfo';
import { EffectList } from 'src/features/engineer/components/EffectList';
import styles from './ScanEffects.module.css';
import { ScanSection } from './ScanSection';

type Props = Snapshot<Pick<ScannedBaseInfo, 'effects' | 'side'>>;

/** The scan readout row with the status effects on the scanned system, each of which can be tapped to say what it does. */
export const ScanEffects = ({ effects, side }: Props) => (
    <ScanSection label="Effects">
        {effects.length > 0
            ? <EffectList className={styles.effects} effects={effects} side={side} isOtherShip />
            : <span className={styles.none}>None</span>}
    </ScanSection>
);
