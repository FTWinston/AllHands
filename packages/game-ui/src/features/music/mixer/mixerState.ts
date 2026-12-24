import { layerIds, type LayerId } from '../types/Score';
import type { EncounterOutcome } from '../Conductor';

/** What the mixer's sliders stand in for: what the game would give the music. */
export interface LayerControls {
    /** 0 to 5 is power; 6 and 7 hold a card boost on. */
    readonly power: number;
    /** Percent. */
    readonly damage: number;
    readonly muted: boolean;
    readonly solo: boolean;
}

export interface MixerControls {
    readonly stage: number;
    readonly paused: boolean;
    readonly layers: { readonly [K in LayerId]: LayerControls };
    /** The melody's channel, which can be muted and soloed like a layer's. */
    readonly melody: Pick<LayerControls, 'muted' | 'solo'>;
}

export const initialControls: MixerControls = {
    stage: 2,
    paused: false,
    layers: Object.fromEntries(layerIds.map(id => [id, { power: 3, damage: 0, muted: false, solo: false }])) as MixerControls['layers'],
    melody: { muted: false, solo: false },
};

export interface Preset {
    readonly name: string;
    readonly stage: number;
    /** Power and damage percent, for each layer. */
    readonly layers: { readonly [K in LayerId]: readonly [number, number] };
}

export const presets: readonly Preset[] = [
    { name: 'Cruise', stage: 1, layers: { reactor: [2, 0], helm: [1, 0], tactical: [1, 0], science: [2, 0], engineer: [2, 0], hull: [1, 0] } },
    { name: 'Battle', stage: 2, layers: { reactor: [4, 10], helm: [4, 0], tactical: [4, 15], science: [3, 0], engineer: [3, 10], hull: [4, 10] } },
    { name: 'Crippled', stage: 3, layers: { reactor: [2, 70], helm: [3, 45], tactical: [3, 60], science: [1, 30], engineer: [2, 60], hull: [4, 85] } },
    { name: 'Last stand', stage: 4, layers: { reactor: [5, 40], helm: [4, 60], tactical: [5, 30], science: [4, 50], engineer: [5, 70], hull: [6, 40] } },
];

export function applyPreset(controls: MixerControls, preset: Preset): MixerControls {
    return {
        ...controls,
        stage: preset.stage,
        layers: Object.fromEntries(layerIds.map(id => [id, { ...controls.layers[id], power: preset.layers[id][0], damage: preset.layers[id][1] }])) as MixerControls['layers'],
    };
}

/**
 * Something that happens in a scripted encounter (see the Live encounter story), some seconds after it starts.
 * Power and damage change the sliders; the rest are what the game's events would do.
 */
export interface TimelineEvent {
    readonly at: number;
    /** What's happening, in words. */
    readonly says: string;
    readonly power?: { readonly [K in LayerId]?: number };
    readonly damage?: { readonly [K in LayerId]?: number };
    readonly stage?: number;
    readonly cards?: readonly LayerId[];
    readonly hits?: readonly LayerId[];
    readonly shots?: boolean;
    readonly paused?: boolean;
    readonly end?: EncounterOutcome;
}

export function applyEvent(controls: MixerControls, event: TimelineEvent): MixerControls {
    return {
        ...controls,
        stage: event.stage ?? controls.stage,
        paused: event.paused ?? controls.paused,
        layers: Object.fromEntries(layerIds.map(id => [id, {
            ...controls.layers[id],
            power: event.power?.[id] ?? controls.layers[id].power,
            damage: event.damage?.[id] ?? controls.layers[id].damage,
        }])) as MixerControls['layers'],
    };
}
