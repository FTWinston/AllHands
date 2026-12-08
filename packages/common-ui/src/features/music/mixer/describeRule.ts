import type { VoiceType } from '../types/Score';
import type { ValidDamageRule } from '../types/ValidScore';

const intervalNames: Record<number, string> = {
    1: 'a semitone',
    2: 'a tone',
    3: 'a minor 3rd',
    4: 'a major 3rd',
    5: 'a 4th',
    6: 'a tritone',
    7: 'a 5th',
    11: 'a major 7th',
    12: 'an octave',
};

const chordToneNames: Record<number, string> = { 1: 'root', 2: '2nd', 3: 'third', 4: '4th', 5: 'fifth', 6: '6th', 7: 'seventh', 8: 'octave', 9: 'ninth' };

const interval = (semitones: number) => intervalNames[Math.abs(semitones)] ?? `${Math.abs(semitones)} semitones`;

/** A damage rule in words, e.g. "beat 1+: note up a semitone". */
export function describeRule(rule: ValidDamageRule, voice: VoiceType) {
    const drums = voice === 'drums';
    const prefix = `beat ${rule.beat}: `;

    switch (rule.change) {
        case 'shift': {
            const direction = rule.semitones > 0 ? 'up' : 'down';
            return prefix + (drums
                ? `hit retuned ${direction} ${interval(rule.semitones)}`
                : `${rule.only ? chordToneNames[rule.only] : 'note'} ${direction} ${interval(rule.semitones)}`);
        }
        case 'add':
            return `${prefix}adds a note ${interval(rule.semitones)} ${rule.semitones > 0 ? 'above' : 'below'} the root`;
        case 'drop':
            return prefix + (drums ? 'hit dropped' : 'note dropped');
        case 'stutter':
            return `${prefix}stutters`;
        case 'late':
            return prefix + (drums ? 'hit a 16th late' : 'note a 16th late');
        case 'cut':
            return `${prefix}cuts out`;
    }
}
