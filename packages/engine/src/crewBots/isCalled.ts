/** The words that tell one thing from another: "the keepers' boat" is about a keeper and a boat. */
const getWords = (text: string) => text.toLowerCase()
    .replace(/['’]/g, '')
    .split(/[^a-z0-9]+/)
    .filter(word => word && word !== 'the' && word !== 'a')
    .map(word => (word.length > 3 ? word.replace(/s$/, '') : word));

/**
 * Whether someone told about a ship by this description would take it to be the one with this name.
 * Objectives are written for people, so they say "Marrow" or "the shuttles", where the viewscreen has "Clinic Ship Marrow" and "Shuttle One".
 */
export function isCalled(name: string, description: string): boolean {
    const nameWords = getWords(name);
    const words = getWords(description);
    return words.length > 0 && words.every(word => nameWords.includes(word));
}
