import { FC } from 'react';
import type { ShipSystem } from 'common-data/features/ships/types/ShipSystem';

type Props = {
    /** The systems with cards to try, in the order they're tried. */
    systems: readonly ShipSystem[];
    value: ShipSystem | null;
    onChange: (system: ShipSystem | null) => void;
    className?: string;
};

/** Dev tools: picks which system's cards the card range goes through, or all of them. */
export const CardRangeSystemPicker: FC<Props> = ({ systems, value, onChange, className }) => (
    <select
        className={className}
        value={value ?? ''}
        onChange={e => onChange((e.target.value || null) as ShipSystem | null)}
        aria-label="Which system's cards to try"
    >
        <option value="">All systems</option>
        {systems.map(system => (
            <option key={system} value={system}>{system[0].toUpperCase() + system.slice(1)}</option>
        ))}
    </select>
);
