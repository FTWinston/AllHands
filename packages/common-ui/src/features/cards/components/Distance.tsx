import { toCells } from 'common-data/features/space/utils/cells';
import { FC } from 'react';
import { useParameter } from './Parameter';

type Props = {
    name: string;
};

/** A parameter that's a distance, shown in cells of the map's grid rather than units, e.g. "3 cells". */
export const Distance: FC<Props> = ({ name }) => {
    const { value, className } = useParameter(name);
    const cells = toCells(Number(value));

    return (
        <>
            <span className={className}>{cells}</span>
            {cells === 1 ? ' cell' : ' cells'}
        </>
    );
};
