import styles from './CardHand.module.css';

/** Takes up as much of the bottom of a screen as the hand covers, so that the rest of the screen's contents fit above it. Goes last in a column of them. */
export const HandSpace = () => <div className={styles.space} />;
