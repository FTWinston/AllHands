import { MusicPlayer } from '../MusicPlayer';

/*
 * The mixer stories' player, kept outside React. Storybook remounts a story when a score it uses is hot reloaded,
 * so the player only stops a moment after its mixer unmounts, and keeps playing if a mixer mounts again in the meantime.
 */

let player: MusicPlayer | null = null;
let pendingStop: ReturnType<typeof setTimeout> | null = null;

/** The shared player, created the first time it's needed (which should be in response to a click, so the browser lets audio start). */
export function getMixerPlayer() {
    player ??= MusicPlayer.create();
    return player;
}

/** Whether there's a player yet, without making one. */
export function peekMixerPlayer() {
    return player;
}

/** A mixer has mounted: keep playing. */
export function holdMixerPlayer() {
    if (pendingStop !== null) {
        clearTimeout(pendingStop);
        pendingStop = null;
    }
}

/** A mixer has unmounted: stop, unless another mounts straight away. */
export function releaseMixerPlayer() {
    holdMixerPlayer();
    pendingStop = setTimeout(() => {
        pendingStop = null;
        player?.stop();
    }, 500);
}
