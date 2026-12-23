import { countCrewCards, playerShips, playerShipTypes, type PlayerShipType } from 'common-data/features/ships/utils/playerShips';
import { Select } from 'common-ui/components/Select';
import { FC } from 'react';

type Props = {
    value: PlayerShipType;
    onChange: (value: PlayerShipType) => void;
};

const options = playerShipTypes.map((type) => {
    const { cards, maxCards } = countCrewCards(playerShips[type]);
    return { value: type, label: playerShips[type].label, detail: `${cards} cards, up to ${maxCards}` };
});

/** Chooses the ship that a crew starts with. */
export const ShipSelect: FC<Props> = ({ value, onChange }) => (
    <Select
        label="Ship"
        hint="This sets the cards you start with, and how many your decks can hold."
        options={options}
        value={value}
        onChange={onChange}
    />
);
