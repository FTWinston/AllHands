import { playerShips, type PlayerShipType } from 'common-data/features/ships/utils/playerShips';
import { countCrewCards } from 'common-data/features/ships/utils/playerShipStats';
import { SelectButton } from 'common-ui/components/SelectButton';
import { FC, useState } from 'react';
import { ShipPanel } from './ShipPanel';

type Props = {
    value: PlayerShipType;
    onChange: (value: PlayerShipType) => void;
    /** Seconds until the game starts, or 0 when not counting down. */
    startCountdown: number;
};

/** Shows the ship that a crew starts with, and opens a panel to look at them all, and choose another. */
export const ShipSelect: FC<Props> = ({ value, onChange, startCountdown }) => {
    const [isOpen, setOpen] = useState(false);
    const { cards, maxCards } = countCrewCards(playerShips[value]);

    return (
        <>
            <SelectButton
                label="Ship"
                hint="This sets the cards you start with, and how many your decks can hold."
                chosen={playerShips[value].label}
                detail={`${cards} cards, up to ${maxCards}`}
                onClick={() => setOpen(true)}
            />
            <ShipPanel isOpen={isOpen} setOpen={setOpen} value={value} onChange={onChange} startCountdown={startCountdown} />
        </>
    );
};
