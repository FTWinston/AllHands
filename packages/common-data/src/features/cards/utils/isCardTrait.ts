import { isReactorFeedTrait } from './reactorFeedTraits';
import type { CardTrait, ReactorFeedTrait } from '../types/CardTrait';

/** A record, so that leaving out a new trait is a type error. */
const otherTraits: Record<Exclude<CardTrait, ReactorFeedTrait>, true> = {
    energyWeapon: true,
    torpedoWeapon: true,
    blast: true,
    cumbersome: true,
    draining: true,
    overloading: true,
    irradiating: true,
    hacking: true,
    phasing: true,
    jolting: true,
    telemetry: true,
    scrambling: true,
    corrupting: true,
    glitching: true,
    disrupting: true,
    resonating: true,
    annihilating: true,
    marking: true,
    ensnaring: true,
    damaged: true,
    stabilised: true,
    critical: true,
    primary: true,
    expendable: true,
    unstable: true,
    rechargeable: true,
    reloading: true,
    autocharging: true,
    hairTrigger: true,
    energised: true,
    priority: true,
    unplayable: true,
    restrained: true,
};

export const isCardTrait = (trait: string): trait is CardTrait => Object.hasOwn(otherTraits, trait) || isReactorFeedTrait(trait);
