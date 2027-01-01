import { Snapshot } from '@colyseus/react';
import { ScannedEngineerInfo, ScannedEngineerTileInfo } from 'common-data/features/space/types/GameObjectInfo';
import { EffectLevelContext } from 'common-ui/components/EffectLevelContext';
import { InfoPopup } from 'common-ui/components/InfoPopup';
import { default as HealthIcon } from 'common-ui/icons/health.svg?react';
import { SystemIcon } from 'common-ui/icons/systems';
import { getSystemEffectDefinition } from 'common-ui/utils/getUiSystemEffectDefinition.js';
import { EffectIcon } from 'src/features/engineer/components/EffectIcon';
import { default as PowerIcon } from 'src/features/header/assets/power.svg?react';
import { ScanBase, ScanTargetProps } from './ScanBase';
import styles from './ScanEngineerSystem.module.css';

type Props = Snapshot<ScannedEngineerInfo> & ScanTargetProps;

type TileProps = Snapshot<ScannedEngineerTileInfo>;
type EffectProps = { effect: TileProps['effects'][number]; side: TileProps['side'] };

/** An effect's name, and its level if it has one. */
function getEffectTitle({ type, level }: TileProps['effects'][number]) {
    const { name, usesLevels } = getSystemEffectDefinition(type);
    return usesLevels ? `${name} (${level})` : name;
}

/** What one of a system's effects is and does. */
const EffectInfo = ({ effect, side }: EffectProps) => {
    const { category, description } = getSystemEffectDefinition(effect.type);

    return (
        <EffectLevelContext.Provider value={{ level: effect.level ?? 1, category, side, isOtherShip: true }}>
            <div className={styles.effectInfo}>
                <EffectIcon effect={effect} />
                <p>
                    <strong className={styles.effectName}>{getEffectTitle(effect)}</strong>
                    {description}
                </p>
            </div>
        </EffectLevelContext.Provider>
    );
};

const SystemInfo = (props: TileProps) => {
    const name = `${props.system[0].toUpperCase()}${props.system.slice(1)}`;
    const effectNames = props.effects.map(getEffectTitle).join(', ');

    return (
        <InfoPopup
            className={styles.system}
            name={`${name} status`}
            ariaLabel={`${name}, power ${props.power}, health ${props.health}${effectNames && `, effects: ${effectNames}`}`}
            description={(
                <>
                    <p>
                        Power:
                        {' '}
                        {props.power}
                    </p>
                    <p>
                        Health:
                        {' '}
                        {props.health}
                    </p>
                    {props.effects.map(effect => <EffectInfo key={effect.type} effect={effect} side={props.side} />)}
                </>
            )}
        >
            <span className={styles.systemName}>{name}</span>
            <SystemIcon className={styles.systemIcon} system={props.system} />
            <span className={styles.readings}>
                <span className={styles.reading}>
                    <PowerIcon className={styles.powerIcon} aria-hidden={true} />
                    {props.power}
                </span>
                <span className={styles.reading}>
                    <HealthIcon className={styles.healthIcon} aria-hidden={true} />
                    {props.health}
                </span>
                {props.effects.map(effect => (
                    <span key={effect.type} className={styles.effect}>
                        <EffectIcon effect={effect} hideLevel />
                    </span>
                ))}
            </span>
        </InfoPopup>
    );
};

export const ScanEngineerSystem = (props: Props) => {
    return (
        <ScanBase
            contentClassName={styles.root}
            system="engineer"
            power={props.power}
            systemIndex={props.systemIndex}
            canFindVulnerability={props.canFindVulnerability}
            name={props.name}
            relationship={props.relationship}
            contactLabel={props.contactLabel}
            targetId={props.targetId}
            onClose={props.onClose}
        >
            {/* These have the engineer's own effects on them, so they aren't shown in the header too. */}
            {props.engineerTiles.map(tile => (
                <SystemInfo key={tile.system} {...tile} />
            ))}
        </ScanBase>
    );
};
