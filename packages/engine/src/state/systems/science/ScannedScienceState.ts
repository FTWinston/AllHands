import { type } from '@colyseus/schema';
import { ShipSystem } from 'common-data/features/ships/types/ShipSystem';
import { ScannedScienceInfo } from 'common-data/features/space/types/GameObjectInfo';
import { CardState } from 'src/state/CardState';
import { ScannedSystemState } from './ScannedSystemState';
import type { ScienceState } from './ScienceState';

export class ScannedScienceState extends ScannedSystemState<ScienceState> implements ScannedScienceInfo {
    @type(CardState) deflectorCard: CardState | null = null;
    /** Which of the scanning ship's own systems the scanned ship is scanning in turn. Null if it's scanning nothing, or some other ship, which it's not for this ship's crew to know. */
    @type('string') scanSystem: ShipSystem | null = null;

    protected override copySystemData(source: ScienceState) {
        this.deflectorCard = source.deflectorCard.cloneCard() ?? null;

        const scanned = source.getScannedSystemTarget();
        this.scanSystem = scanned?.ship.id === this.scanningShipId ? scanned.system : null;
    }
}
