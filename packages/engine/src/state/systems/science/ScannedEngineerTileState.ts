import { ArraySchema, Schema, type } from '@colyseus/schema';
import { ShipSystem } from 'common-data/features/ships/types/ShipSystem';
import { SystemSide } from 'common-data/features/ships/types/SystemSide';
import { ScannedEngineerTileInfo } from 'common-data/features/space/types/GameObjectInfo';
import { SystemEffect } from '../engineer/SystemEffect';

export class ScannedEngineerTileState extends Schema implements ScannedEngineerTileInfo {
    constructor(system: ShipSystem) {
        super();
        this.system = system;
    }

    @type('string') system: ShipSystem;
    @type('number') power: number = 0;
    @type('number') health: number = 0;
    @type('string') side: SystemSide | null = null;
    @type([SystemEffect]) readonly effects = new ArraySchema<SystemEffect>();
}
