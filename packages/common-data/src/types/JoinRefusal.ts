/** Why the server might turn a crew member away, as the error code it refuses their connection with. */
export const joinRefusalCodes = {
    crewFull: 4801,
    noSuchCrew: 4802,
} as const;

export type JoinRefusal = keyof typeof joinRefusalCodes;

/** The reason for a failure to join, if it was the server refusing, rather than not being reached. */
export function getJoinRefusal(error: unknown): JoinRefusal | null {
    const code = (error as { code?: unknown } | null | undefined)?.code;
    return (Object.keys(joinRefusalCodes) as JoinRefusal[]).find(refusal => joinRefusalCodes[refusal] === code) ?? null;
}
