import { Schema, type } from '@colyseus/schema';
import { ShipSystem } from 'common-data/features/ships/types/ShipSystem';
import { SubTargetInfo } from 'common-data/features/space/types/GameObjectInfo';
import { subTargetFacingArc } from 'common-data/features/space/utils/isFacingSubTarget';
import { WeakPointState } from '../WeakPointState';

export class SubTargetState extends Schema implements SubTargetInfo {
    constructor(id: string, system: ShipSystem, aspect?: number | null, arc = subTargetFacingArc) {
        super();
        this.id = id;
        this.system = system;
        this.aspect = aspect ?? null;
        this.arc = arc;
    }

    @type('string') id: string;
    @type('string') system: ShipSystem;
    @type('number') aspect: number | null = null;
    @type('number') arc: number = subTargetFacingArc;
    @type(WeakPointState) weakPoint: WeakPointState | null = null;
}
