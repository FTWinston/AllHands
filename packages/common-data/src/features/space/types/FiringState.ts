/** Can a weapon slot fire at a specific target? This is the result of assessing that. */
export const enum FiringState {
    NoWeapon,
    NotCharged,
    NoTarget,
    CanFire,
    RangeTooFar,
    RangeTooClose,
    RelativeBearingTooWide,
    TargetAspectObscured,
    /** Aimed at a weak point that's still forming. */
    WeakPointForming,
    /** A cumbersome weapon that's in position, but hasn't held its aim for long enough yet. */
    Aiming,
}
