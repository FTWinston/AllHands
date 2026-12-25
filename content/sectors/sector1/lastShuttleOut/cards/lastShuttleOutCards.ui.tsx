import { defineUiCards } from 'common-ui/content/UiContent';
import { Parameter } from 'common-ui/features/cards/components/Parameter';
import { Trait } from 'common-ui/features/cards/components/Trait';
import { default as ExampleIcon } from 'common-ui/icons/exampleIcon.svg?react';
import { cards as sharedCards } from './lastShuttleOutCards.shared';

export const cards = defineUiCards(sharedCards, {
    gridCannon: {
        name: 'Grid Cannon',
        description: <>
            An old defence grid's medium-range
            {' '}
            <Trait trait="energyWeapon" />
            .
            {' '}
            Shots use
            {' '}
            <Parameter name="chargePerShot" />
            {' '}
            of
            {' '}
            <Parameter name="totalCharge" />
            {' '}
            total charge, dealing
            {' '}
            <Parameter name="damage" />
            {' '}
            damage.
        </>,
        image: <ExampleIcon />,
    },
});
