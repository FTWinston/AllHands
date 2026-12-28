import { Schema, type } from '@colyseus/schema';
import type { ObjectiveInfo, ObjectiveType } from 'common-data/features/sectors/types/ObjectiveInfo';

/**
 * Flat schema form of `ObjectiveInfo`; `durationMs` is 0 unless the objective is `survive`, `subject` is empty unless the objective has one,
 * and `index` and `count` are 0 and `text` is empty unless it's a `trial`.
 */
export class ObjectiveState extends Schema {
    constructor(info: ObjectiveInfo) {
        super();
        this.type = info.type;
        this.durationMs = info.type === 'survive' ? info.durationMs : 0;
        this.subject = 'subject' in info ? info.subject : '';
        this.index = info.type === 'trial' ? info.index : 0;
        this.count = info.type === 'trial' ? info.count : 0;
        this.text = info.type === 'trial' ? info.text : '';
    }

    @type('string') readonly type: ObjectiveType;
    @type('number') readonly durationMs: number;
    @type('string') readonly subject: string;
    @type('number') readonly index: number;
    @type('number') readonly count: number;
    @type('string') readonly text: string;
}
