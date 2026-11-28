import type { CardRangeEnemyMove, CardRangeStatus } from 'common-data/features/cards/types/CardRangeInfo';

export const cardRangeEnemyMoveLabels: Record<CardRangeEnemyMove, string> = {
    still: 'Sit still',
    attackYou: 'Attack you',
    flee: 'Flee',
    attackAlly: 'Attack ally',
};

export const cardRangeStatusLabels: Record<CardRangeStatus, string> = {
    pass: 'Pass',
    fail: 'Fail',
    skip: 'Skip',
};
