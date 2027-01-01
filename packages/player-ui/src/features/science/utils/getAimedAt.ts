/**
 * What a scanned ship's weapons are aimed at: our own ship, another contact, or something that isn't on our sensors as a ship
 * (it's out of range, or it's a sensor ghost that we know to be one). Null if they're not aimed at anything.
 */
export type AimedAt = 'ownShip' | 'unseen' | { name: string; contactLabel?: string } | null;

export function getAimedAt(
    aimedAtId: string,
    ownShipId: string | null,
    targets: readonly { id: string; name: string }[],
    contactLabels: Partial<Record<string, string>> = {}
): AimedAt {
    if (!aimedAtId) {
        return null;
    }

    if (aimedAtId === ownShipId) {
        return 'ownShip';
    }

    const target = targets.find(({ id }) => id === aimedAtId);
    return target ? { name: target.name, contactLabel: contactLabels[aimedAtId] } : 'unseen';
}
