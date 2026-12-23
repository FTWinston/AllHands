import { createPortal } from 'react-dom';
import { alwaysUsable } from 'src/hooks/useInertBehind';
import styles from './RotatePrompt.module.css';

/**
 * Covers everything while a phone is on its side, asking for it to be turned upright. The CSS decides when that is, so the game carries on underneath,
 * just as it was, for when it's turned back. It's in the body so that it covers dialogs too, and must stop presses reaching them.
 *
 * This knowingly falls short of WCAG 2.2's criterion 1.3.4 (Orientation), which matters most to anyone who can't turn their phone, e.g. as it's mounted on a wheelchair.
 * Every station is laid out as a column, with what it's working on above its hand of cards, and a phone on its side is too short for both.
 * That isn't "essential" in the criterion's sense, as each station could have a second layout, with them side by side. We've just chosen not to make and maintain four more layouts.
 * Tablets have room for the column whichever way up they are, so aren't affected.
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
