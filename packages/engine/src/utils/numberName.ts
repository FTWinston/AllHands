const names = [
    'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen',
    'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen', 'Twenty', 'Twenty-One', 'Twenty-Two', 'Twenty-Three', 'Twenty-Four', 'Twenty-Five',
];

/** A number as a word, for naming ships that come in numbers, like Harrier Two. Past twenty-five, which nothing is expected to reach, it's in digits. */
export function numberName(number: number): string {
    return names[number - 1] ?? `${number}`;
}
