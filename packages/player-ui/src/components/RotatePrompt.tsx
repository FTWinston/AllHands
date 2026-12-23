import { createPortal } from 'react-dom';
import { alwaysUsable } from 'src/hooks/useInertBehind';
import styles from './RotatePrompt.module.css';

/**
 * Covers everything while a phone is on its side, asking for it to be turned upright. The CSS decides when that is, so the game carries on underneath,
 * just as it was, for when it's turned back. It's in the body so that it covers dialogs too, and must stop presses reaching them.
 */
export const RotatePrompt = () => createPortal(
    <div className={styles.rotatePrompt} role="alert" {...alwaysUsable}>
        <svg className={styles.phone} viewBox="0 0 24 24" aria-hidden="true">
            <rect x="6.5" y="2" width="11" height="20" rx="2" />
            <path d="M10.5 19h3" />
        </svg>
        <p>Turn your phone upright</p>
    </div>,
    document.body
);
