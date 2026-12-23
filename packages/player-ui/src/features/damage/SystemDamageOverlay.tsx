import { FC, useEffect, useRef } from 'react';
import { useDamageInterference } from './damageInterferenceSetting';
import styles from './SystemDamageOverlay.module.css';

type Props = {
    /** 0 when undamaged, 1 when every card is damaged. */
    damage: number;
    /** How many cards are damaged, which it flashes for a rise in. Defaults to `damage`, but that also rises when an undamaged card is lost, such as by selling it. */
    damagedCards?: number;
};

/** From this fraction of cards damaged, the header turns red. */
const badDamage = 2 / 3;

/** Bright at once, then gone. This is safe however often the system is hit, but measure it again before making it any brighter or bigger. */
const flashAnimation = {
    keyframes: [{ opacity: 0.6 }, { opacity: 0 }],
    timing: { duration: 500, easing: 'ease-out' },
};

/** A slow, dim swell instead, while interference is turned off. */
const calmFlashAnimation = {
    keyframes: [{ opacity: 0 }, { opacity: 0.35, offset: 0.25 }, { opacity: 0 }],
    timing: { duration: 1200, easing: 'ease-in-out' },
};

/**
 * Shows how damaged this station's system is: the screen flickers with interference, and the header turns red once it's bad.
 * Also flashes red whenever the system takes more damage. Doesn't block any interaction.
 * The crew menu can turn the interference off, which also calms the flash.
 */
export const SystemDamageOverlay: FC<Props> = ({ damage, damagedCards = damage }) => {
    const flash = useRef<HTMLDivElement>(null);
    const hasInterference = useDamageInterference();

    // CrewHeader turns red once the system is badly damaged, brighter the worse it gets.
    useEffect(() => {
        if (damage < badDamage) {
            return;
        }

        document.body.dataset.systemDamaged = '';
        document.body.style.setProperty('--system-damage', String((damage - badDamage) / (1 - badDamage)));
        return () => {
            delete document.body.dataset.systemDamaged;
            document.body.style.removeProperty('--system-damage');
        };
    }, [damage]);

    const previousDamagedCards = useRef(damagedCards);
    useEffect(() => {
        if (damagedCards > previousDamagedCards.current) {
            const { keyframes, timing } = hasInterference ? flashAnimation : calmFlashAnimation;
            flash.current?.animate(keyframes, timing);
        }
        previousDamagedCards.current = damagedCards;
    }, [damagedCards, hasInterference]);

    return (
        <>
            {hasInterference && damage > 0 && (
                <div
                    className={styles.interference}
                    style={{ opacity: damage * 0.5 }}
                />
            )}
            <div ref={flash} className={styles.flash} />
        </>
    );
};
