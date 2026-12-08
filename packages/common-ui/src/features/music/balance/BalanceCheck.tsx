import { FC, useState, useSyncExternalStore } from 'react';
import { Button } from '../../../components/Button';
import { RadioGroup } from '../../../components/RadioGroup';
import { classNames } from '../../../utils/classNames';
import { getBand, getBands, getMusicVersion, getSong, getSongs, subscribeToMusic } from '../musicRegistry';
import { validateScore } from '../utils/validateScore';
import styles from './BalanceCheck.module.css';
import { backgroundRange, balanceLevels, balanceProblems, crewTolerance, measureBalance, type BalanceReport } from './measureBalance';

const lineColors: Record<string, string> = {
    reactor: 'oklch(0.72 0.17 35)',
    helm: 'oklch(0.65 0.25 155)',
    tactical: 'oklch(0.75 0.14 90)',
    science: 'oklch(0.75 0.2 260)',
    engineer: 'oklch(0.75 0.2 292)',
    hull: 'oklch(0.8 0.035 230)',
    melody: 'oklch(0.85 0 0)',
};

/**
 * Plays every layer through intensities 1 to 7 (rendered offline, so it's silent), measures each one's loudness (as BS.1770 does, with its reverb and echo),
 * and shows it against the target curve, with the `trim` that would put each crew layer on it. `npm run test:music-balance` checks the same.
 */
export const BalanceCheck: FC = () => {
    useSyncExternalStore(subscribeToMusic, getMusicVersion);
    const [bandId, setBandId] = useState(() => getBands()[0]?.[0] ?? '');
    const [songId, setSongId] = useState('shakedown');
    const [report, setReport] = useState<BalanceReport | null>(null);
    const [measuring, setMeasuring] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const measure = async () => {
        const band = getBand(bandId);
        const song = getSong(songId);
        const validation = band && song ? validateScore(band, song) : null;
        if (!validation?.score) {
            setError(validation?.errors.join('; ') ?? 'Pick a band and song');
            return;
        }
        setError(null);
        setMeasuring(true);
        try {
            setReport(await measureBalance(validation.score));
        } catch (failure) {
            setError(`Couldn't measure it: ${String(failure)}`);
        } finally {
            setMeasuring(false);
        }
    };

    const problems = report ? balanceProblems(report) : [];

    return (
        <div className={styles.balance}>
            <h1>Balance check</h1>
            <p>
                {`Each crew layer should be within ${crewTolerance} dB of the target curve at every intensity, and the reactor and hull ${backgroundRange.min} to ${backgroundRange.max} dB under it. `}
                Each layer plays on its own at each intensity, with the build-up off, and is measured with its reverb and echo, in LUFS, as broadcast loudness is (ITU-R BS.1770).
                The target rises by the band's dynamics from intensity 1 to 7. The reactor and hull only go up to 5, so at 6 and 7 they're measured against 5's target.
                It renders offline, so you won't hear it.
            </p>

            <div className={styles.controls}>
                <span>Band</span>
                <RadioGroup value={bandId} setValue={setBandId} options={getBands().map(([id, band]) => ({ id, label: band.name }))} />
                <span>Song</span>
                <RadioGroup value={songId} setValue={setSongId} options={getSongs().map(([id, song]) => ({ id, label: song.name }))} />
                <Button palette="energy" onClick={() => void measure()} disabled={measuring}>{measuring ? 'Measuring…' : 'Measure'}</Button>
            </div>

            {error && <p className={styles.bad} role="alert">{error}</p>}

            {report && (
                <>
                    <p className={classNames(styles.summary, problems.length ? styles.bad : styles.good)} role="status">
                        {problems.length ? `${problems.length} out of balance: ${problems.join('; ')}.` : `${report.bandName} is in balance, with ${report.songName}.`}
                    </p>
                    <BalanceChart report={report} />
                    <table className={styles.table}>
                        <thead>
                            <tr>
                                <th scope="col">dB</th>
                                {balanceLevels.map(level => <th scope="col" key={level}>{`Level ${level}`}</th>)}
                                <th scope="col">Suggested trim</th>
                            </tr>
                        </thead>
                        <tbody>
                            <tr>
                                <th scope="row">Target</th>
                                {report.target.map((target, index) => <td key={index}>{target.toFixed(1)}</td>)}
                                <td />
                            </tr>
                            {report.layers.map(layer => (
                                <tr key={layer.id}>
                                    <th scope="row">{layer.id}</th>
                                    {layer.loudness.map((loudness, index) => (
                                        <td key={index} className={layer.ok[index] ? undefined : styles.bad} title={`${layer.offTarget[index] > 0 ? '+' : ''}${layer.offTarget[index]} dB from the target`}>
                                            {loudness.toFixed(1)}
                                        </td>
                                    ))}
                                    <td><code>{layer.suggestedTrim ? `[${layer.suggestedTrim.join(', ')}]` : ''}</code></td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </>
            )}
        </div>
    );
};

const chart = { width: 640, height: 280, left: 44, right: 90, top: 12, bottom: 32, min: -44, max: -18 };

const BalanceChart: FC<{ report: BalanceReport }> = ({ report }) => {
    const x = (level: number) => chart.left + (level - 1) / 6 * (chart.width - chart.left - chart.right);
    const y = (db: number) => chart.top + (chart.max - Math.max(chart.min, Math.min(chart.max, db))) / (chart.max - chart.min) * (chart.height - chart.top - chart.bottom);
    const path = (values: readonly number[]) => values.map((value, index) => `${index ? 'L' : 'M'}${x(balanceLevels[index])},${y(value)}`).join(' ');
    const target = report.target;
    const band = [...balanceLevels.map((level, index) => [x(level), y(target[index] + crewTolerance)]), ...[...balanceLevels].reverse().map((level, index) => [x(level), y(target[target.length - 1 - index] - crewTolerance)])];

    return (
        <svg className={styles.chart} viewBox={`0 0 ${chart.width} ${chart.height}`} role="img" aria-label="Loudness of each layer at each intensity, against the target curve">
            {[-40, -35, -30, -25, -20].map(db => (
                <g key={db}>
                    <line x1={chart.left} x2={chart.width - chart.right} y1={y(db)} y2={y(db)} className={styles.gridLine} />
                    <text x={chart.left - 6} y={y(db) + 4} textAnchor="end" className={styles.axis}>{db}</text>
                </g>
            ))}
            {balanceLevels.map(level => (
                <text key={level} x={x(level)} y={chart.height - 10} textAnchor="middle" className={styles.axis}>{level}</text>
            ))}
            <polygon points={band.map(point => point.join(',')).join(' ')} className={styles.targetBand} />
            <path d={path(target)} className={styles.targetLine} />
            {report.layers.map(layer => (
                <g key={layer.id}>
                    <path d={path(layer.loudness)} fill="none" stroke={lineColors[layer.id]} strokeWidth={2} strokeDasharray={layer.id === 'melody' ? '4 4' : undefined} />
                    <text x={chart.width - chart.right + 6} y={y(layer.loudness[6]) + 4} fill={lineColors[layer.id]} className={styles.axis}>{layer.id}</text>
                </g>
            ))}
        </svg>
    );
};
