import { ArraySchema, Schema, type } from '@colyseus/schema';
import { SystemSide } from 'common-data/features/ships/types/SystemSide';
import { ScannedBaseInfo } from 'common-data/features/space/types/GameObjectInfo';
import { ListenableEvent } from 'src/classes/ListenableEvent';
import { CardState } from 'src/state/CardState';
import { mirrorCards } from '../engineer/mirrorCards';
import { mirrorEffects } from '../engineer/mirrorEffects';
import { SystemEffect } from '../engineer/SystemEffect';
import type { CrewSystemState } from '../CrewSystemState';

/**
 * What science sees of one crew system on the ship it's scanning: its power and status effects, and its hand once that's read.
 * Each crew system's scan adds what's particular to that system. A scan keeps itself up to date with its system while it's listening.
 */
export abstract class ScannedSystemState<TSource extends CrewSystemState = CrewSystemState> extends Schema implements ScannedBaseInfo {
    /** `scanningShipId` also identifies the scanning ship's listeners on the scanned system, so they can be removed again. */
    constructor(protected readonly source: TSource, protected readonly scanningShipId: string) {
        super();
        this.targetId = source.getShip().id;
        this.side = source.side;
    }

    @type('string') targetId: string = '';
    @type('uint8') power: number = 0;
    @type('string') readonly side: SystemSide | null;
    /** Copies of the effects on the system. */
    @type([SystemEffect]) readonly effects = new ArraySchema<SystemEffect>();
    /** Copies of the cards in the system's hand, once science has read it. Null until then. */
    @type([CardState]) hand: ArraySchema<CardState> | null = null;

    /** Where the scanned system sits on a scan display of its ship. */
    get scannedSystemIndex() {
        return this.source.scannedSystemIndex;
    }

    /** The engineer's tile for the scanned system, which is where its effects are. */
    private get tile() {
        return this.source.getShip().engineerState.getTile(this.source.system);
    }

    /** The events on which a change that this scan shows is announced: by its system, or for its effects, by the system's tile. */
    protected get changeEvents(): ListenableEvent[] {
        return [this.source.scienceScanDataChanged, this.tile.scienceScanDataChanged];
    }

    /** Copy everything shown from the scanned system, and go on doing so whenever it changes, until `stopListening`. */
    startListening() {
        this.update();

        for (const event of this.changeEvents) {
            event.addListener(this.scanningShipId, () => this.update());
        }
    }

    stopListening() {
        for (const event of this.changeEvents) {
            event.removeListener(this.scanningShipId);
        }
    }

    /** Start showing the system's hand. Returns false if it's already shown. */
    readHand(): boolean {
        if (this.hand) {
            return false;
        }

        this.hand = new ArraySchema<CardState>();
        this.update();
        return true;
    }

    private update() {
        this.power = this.source.powerLevel;
        mirrorEffects(this.tile.effects, this.effects);

        // Once science has read the hand, it sees each card as it's drawn or played.
        if (this.hand) {
            mirrorCards(this.source.hand, this.hand);
        }

        this.copySystemData(this.source);
    }

    /** Copy what's particular to this kind of system. */
    protected abstract copySystemData(source: TSource): void;
}
