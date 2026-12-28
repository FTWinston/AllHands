import { ShipSystem } from 'common-data/features/ships/types/ShipSystem';
import { MAX_POWER_LEVEL } from 'common-data/features/ships/utils/powerLevel';
import { SystemSetupInfo } from 'common-data/features/space/types/GameObjectInfo';
import { clearReactorFeeds, getSystemsDueToDraw } from 'src/cards/reactorFeed';
import { CooldownState } from '../CooldownState';
import { SystemState } from './SystemState';
import type { Ship } from '../Ship';
import type { World } from '../World';

/**
 * Maps the reactor's power level to how long it takes to draw a card (ms).
 */
export const generationDurationByReactorPower = [8_000, 4_000, 2_000, 1_000, 500, 250];

export class ReactorState extends SystemState {
    constructor(setup: SystemSetupInfo, world: World, ship: Ship, initialPowerLevel: number, getCardId: () => number) {
        super(setup, 'reactor', world, ship, initialPowerLevel, getCardId);

        this.cardAddedToHand.addListener('reactor', (card) => {
            // Immediately after drawing a card, try to play it, and discard it if that fails for any reason, such as it being damaged.
            if (!this.playCard(card.id, card.type, 'no-target', '')) {
                // It has been drawn, so any reroute on it is used up, though playing it would have been what removed it.
                clearReactorFeeds(card);
                this.discard();
            }
        });

        this.drawProgress = new CooldownState(world.currentTime, world.currentTime + this.getDrawDuration());
    }

    override performScheduledDraw() {
        // When "triggered" to draw a card, instead check if the engineer has an 'auxPower' card, and add one if not. (Or an 'expedite' card, while the Manual Override card is in effect.)
        // (Actual reactor card drawn is handled by checking drawProgress in update.)
        const engineerState = this.getShip().engineerState;
        const cardType = this.hasEffect('manualOverride') ? 'expedite' : 'auxPower';

        if (engineerState.hand.some(card => card.type === cardType)) {
            return true;
        }

        engineerState.addCard(cardType);
    }

    override cleanupAfterEncounter() {
        super.cleanupAfterEncounter();

        // Cards keep their extra traits between encounters, but a reroute is only for the next few draws.
        for (const card of this.deck) {
            clearReactorFeeds(card);
        }
    }

    /** Cooldown tracking progress of drawing reactor cards. */
    private drawProgress: CooldownState;

    /** Restart the card draw timer from the current game time, e.g. at the start of an encounter. */
    resetCardGeneration() {
        const currentTime = this.getWorld().currentTime;
        this.drawProgress = new CooldownState(currentTime, currentTime + this.getDrawDuration());
    }

    update(currentTime: number) {
        // Regularly draw cards. This system is the only one that does this on its own.
        if (this.drawProgress.endTime <= currentTime && !this.getShip().isHoldingCards) {
            this.drawFromTop();
            this.drawProgress.repeat();

            // Only now are drawProgress and the deck order final, so crew cooldowns can be computed correctly.
            this.getShip().updateCardGeneration();
        }
    }

    private getDrawDuration(): number {
        return generationDurationByReactorPower[this.powerLevel];
    }

    /** When the given system will next draw a card, or null if none of the reactor's working cards feed it. */
    getDrawTimeForSystemCard(system: ShipSystem): number | null {
        const firstDrawStartTime = this.drawProgress.startTime;
        const drawDuration = this.getDrawDuration();

        const firstCardIndexForSystem = this.deck.findIndex(card => getSystemsDueToDraw(card).includes(system));

        if (firstCardIndexForSystem === -1) {
            return null;
        }

        return firstDrawStartTime + (drawDuration * (firstCardIndexForSystem + 1));
    }

    override readonly maxHandSize = 1;

    override adjustHealth(value: number): void {
        super.adjustHealth(value);

        if (this.health <= 0 && !this.hasEffect('reactorBreach')) {
            this.addEffect('reactorBreach');

            for (const system of this.getShip().engineerState.systems) {
                system.adjustEffectLevel('reducedPower', MAX_POWER_LEVEL);
            }
        }
    }

    protected override healthChanged() {
        // Damaged cards don't make anything draw, so damaging or repairing one changes when systems next will.
        // Not while a draw is due, though, as that's under way or about to be: update does this once it's finished.
        if (this.drawProgress.endTime > this.getWorld().currentTime) {
            this.getShip().updateCardGeneration();
        }
    }

    override adjustPowerLevel(value: number): void {
        const oldPower = this.powerLevel;

        super.adjustPowerLevel(value);

        const newPower = this.powerLevel;

        if (oldPower !== newPower) {
            // Recalculate drawProgress based on the new power level, keeping percentage duration the same.
            this.drawProgress.rescaleToDuration(this.getWorld().currentTime, this.getDrawDuration());

            this.getShip().updateCardGeneration();
        }
    }
}
