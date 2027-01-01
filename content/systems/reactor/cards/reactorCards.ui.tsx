import { damagePerSparePower, helmSpeedPerSparePower } from 'common-data/features/ships/utils/powerLevel';
import { defineUiCards } from 'common-ui/content/UiContent';
import { default as ExampleIcon } from 'common-ui/icons/exampleIcon.svg?react';
import { cards as sharedCards } from './reactorCards.shared';

export const cards = defineUiCards(sharedCards, {
    reactorPowerHull: {
        name: 'Hull Power',
        description: 'Provides power to the hull system, and has it draw a card when played.',
        image: <ExampleIcon />,
    },
    reactorPowerReactor: {
        name: 'Reactor Power',
        description: 'Provides power to the reactor system, and gives the engineer an Aux Power card when played.',
        image: <ExampleIcon />,
    },
    reactorPowerHelm: {
        name: 'Helm Power',
        description: `Provides power to the helm system, and has it draw a card when played. Each level above a maneuver's cost makes it ${helmSpeedPerSparePower}% faster.`,
        image: <ExampleIcon />,
    },
    reactorPowerScience: {
        name: 'Science Power',
        description: 'Provides power to the science system, and has it draw a card when played.',
        image: <ExampleIcon />,
    },
    reactorPowerTactical: {
        name: 'Tactical Power',
        description: `Provides power to tactical, and has it draw a card when played. Each level above a weapon's cost adds ${damagePerSparePower} damage a shot.`,
        image: <ExampleIcon />,
    },
    reactorPowerEngineer: {
        name: 'Engineer Power',
        description: 'Provides power to the engineer system, and has it draw a card when played.',
        image: <ExampleIcon />,
    },
});
