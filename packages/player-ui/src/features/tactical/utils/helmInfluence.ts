import { SystemSide } from 'common-data/features/ships/types/SystemSide';

/** What the helm is doing to the ship's weapons and power just now, as tactical's client is told (see `TacticalSystemInfo`). */
export type HelmInfluenceState = {
    /** Percentage points the helm adds to the chance of weapons hitting: positive if it's holding steady, negative if it's flying an evasive pattern. */
    accuracy?: number;
    /** The id of the ship whose evasion the weapons ignore, as the helm is shadowing it from within its rear arc. */
    evasionIgnoredId?: string;
    /** The power an Attack Run is adding to tactical. */
    attackRunPower?: number;
    /** The id of the ship whose side the helm is working, while the ship is off that side, which side, and how much more accurate shots at systems on that side are. */
    workedSideTargetId?: string;
    workedSide?: SystemSide | '';
    workedSideAccuracy?: number;
};

export type HelmInfluence = {
    id: string;
    /** Whether this helps tactical or hinders it. */
    effect: 'good' | 'bad';
    text: string;
    /** Just what it does, for where there's no room to say how. */
    shortText: string;
};

/**
 * What the helm is doing that tactical should know about, for the target currently shown: each helps or hinders, and says what by.
 * The shadowing and worked side bonuses apply to one ship only, so they're listed only while that's the target shown.
 */
export function getHelmInfluences(state: HelmInfluenceState, currentTargetId: string | null): HelmInfluence[] {
    const influences: HelmInfluence[] = [];
    const accuracy = state.accuracy ?? 0;

    if (accuracy > 0) {
        influences.push({ id: 'steady', effect: 'good', text: `Helm: holding steady +${accuracy}% accuracy`, shortText: `+${accuracy}% accuracy` });
    } else if (accuracy < 0) {
        influences.push({ id: 'evasive', effect: 'bad', text: `Helm: evasive pattern −${-accuracy}% accuracy`, shortText: `−${-accuracy}% accuracy` });
    }

    if (state.evasionIgnoredId && state.evasionIgnoredId === currentTargetId) {
        influences.push({ id: 'shadowing', effect: 'good', text: 'Helm: in its rear arc, its evasion is ignored', shortText: 'Evasion ignored' });
    }

    if (state.workedSide && state.workedSideTargetId === currentTargetId) {
        const bonus = `+${state.workedSideAccuracy ?? 0}%`;
        influences.push({ id: 'workedSide', effect: 'good', text: `Helm: ${bonus} accuracy at ${state.workedSide} systems`, shortText: `${bonus} at ${state.workedSide}` });
    }

    if ((state.attackRunPower ?? 0) > 0) {
        influences.push({ id: 'attackRun', effect: 'good', text: `Helm: Attack Run +${state.attackRunPower} power`, shortText: `+${state.attackRunPower} power` });
    }

    return influences;
}
