import { ShipSystem } from 'common-data/features/ships/types/ShipSystem';
import { SystemIcon } from '../icons/systems';
import { SubTargetDescription } from '../types/SubTargetDescription';

const subTargetDescriptions: Record<ShipSystem, SubTargetDescription> = {
    hull: {
        name: 'Target hull',
        description: <>Focus damage on the target's hull.</>,
        image: <SystemIcon system="hull" />,
    },
    reactor: {
        name: 'Target reactor',
        description: <>Disrupt the target's reactor.</>,
        image: <SystemIcon system="reactor" />,
    },
    helm: {
        name: 'Target helm',
        description: <>Disable the target's helm and reduce their maneuverability.</>,
        image: <SystemIcon system="helm" />,
    },
    science: {
        name: 'Target science',
        description: <>Disrupt the target's science systems.</>,
        image: <SystemIcon system="science" />,
    },
    tactical: {
        name: 'Target tactical',
        description: <>Disable the target's tactical systems and reduce their firepower.</>,
        image: <SystemIcon system="tactical" />,
    },
    engineer: {
        name: 'Target engineer',
        description: <>Damage the target's engineering systems.</>,
        image: <SystemIcon system="engineer" />,
    },
};

export function getSubTargetDescription(subTarget: ShipSystem): SubTargetDescription {
    const description: SubTargetDescription = subTargetDescriptions[subTarget];

    if (!description) {
        throw new Error(`Sub-target description not found: ${subTarget}`);
    }

    return description;
};
