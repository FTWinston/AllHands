import { defineCards } from 'common-data/content/SharedContent';

export const cards = defineCards({
    // What a live fragment of the old defence grid fires: the Phaser Cannon as it was when this encounter was tuned, with its wider arc,
    // so that a fragment drifting at a shuttle crossing its bow gets a shot off. Its shuttles' shields (15) survive one hit and not a second.
    gridCannon: {
        targetType: 'weapon-slot',
        system: 'tactical',
        enemyOnly: true,
        encounterOnly: true,
        traits: ['energyWeapon'],
        parameters: { cost: 3, totalCharge: 8, chargePerShot: 2, maxRange: 10, firingArc: 1, damage: 20 },
    },
});
