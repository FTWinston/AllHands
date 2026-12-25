import 'react';

/** Lets an element's style set custom properties for its stylesheet to use, which React's types leave out. */
declare module 'react' {
    interface CSSProperties {
        [property: `--${string}`]: string | number | undefined;
    }
}
