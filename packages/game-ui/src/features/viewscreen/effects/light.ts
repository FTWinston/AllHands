/** A small seeded random number generator, so that an effect looks the same on every frame it's drawn. */
export function seededRandom(seed: number) {
    let state = seed >>> 0;

    return () => {
        state = (state + 0x6D2B79F5) >>> 0;
        let value = state;
        value = Math.imul(value ^ (value >>> 15), value | 1);
        value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
        return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
    };
}

const layers = new Map<string, HTMLCanvasElement>();

/** Get an offscreen canvas of the given size. It keeps its content, unless its size changes. */
export function getLayer(name: string, width: number, height: number) {
    let layer = layers.get(name);

    if (!layer) {
        layer = document.createElement('canvas');
        layers.set(name, layer);
    }

    if (layer.width !== width || layer.height !== height) {
        layer.width = width;
        layer.height = height;
    }

    return layer;
}

/**
 * How many times any of the canvases below has been given back, after being blanked. That happens to all of them if the graphics card resets.
 * They're given back one at a time, and some are painted from others, so each time could mean that any of them was painted from one that was still blank.
 */
let restoreCount = 0;

const restoreListeners = new Set<() => void>();

/**
 * Call a function each time any of the canvases below is given back, after being blanked. This is for whatever's drawn from them without being drawn again every frame.
 * Returns a function that stops this.
 */
export function watchPaintedLayers(onRestored: () => void) {
    restoreListeners.add(onRestored);
    return () => restoreListeners.delete(onRestored);
}

function handleRestored() {
    restoreCount++;

    for (const onRestored of restoreListeners) {
        onRestored();
    }
}

const paintedLayers = new Map<string, { canvas: HTMLCanvasElement; paintedAtRestoreCount: number }>();

/** Get an offscreen canvas that's painted once and then kept, rather than being painted every frame. It's only painted again if its size changes, or it might have been blanked. */
export function getPaintedLayer(name: string, width: number, height: number, paint: (ctx: CanvasRenderingContext2D) => void) {
    let layer = paintedLayers.get(name);

    if (!layer) {
        const canvas = document.createElement('canvas');
        canvas.addEventListener('contextrestored', handleRestored);
        layer = { canvas, paintedAtRestoreCount: -1 };
        paintedLayers.set(name, layer);
    }

    const { canvas } = layer;

    if (layer.paintedAtRestoreCount !== restoreCount || canvas.width !== width || canvas.height !== height) {
        layer.paintedAtRestoreCount = restoreCount;
        // Setting its size clears it, even if that's not changing, so that something see-through isn't painted twice over.
        canvas.width = width;
        canvas.height = height;
        paint(canvas.getContext('2d')!);
    }

    return canvas;
}

const glowSize = 96;

function getGlowSprite(color: string) {
    return getPaintedLayer(`glow ${color}`, glowSize, glowSize, (ctx) => {
        const center = glowSize / 2;
        const gradient = ctx.createRadialGradient(center, center, 0, center, center, center);
        gradient.addColorStop(0, color);
        gradient.addColorStop(0.25, color + 'aa');
        gradient.addColorStop(0.55, color + '33');
        gradient.addColorStop(1, color + '00');
        ctx.fillStyle = gradient;
        ctx.fillRect(0, 0, glowSize, glowSize);
    });
}

/** Draw a soft blob of light. The color must be a six digit hex color. This leaves the context's alpha changed. */
export function glow(ctx: CanvasRenderingContext2D, x: number, y: number, radius: number, color: string, alpha: number) {
    if (alpha <= 0 || radius <= 0) {
        return;
    }

    ctx.globalAlpha = Math.min(1, alpha);
    ctx.drawImage(getGlowSprite(color), x - radius, y - radius, radius * 2, radius * 2);
}

/** Draw a straight line. This leaves the context's alpha, stroke style and line width changed. */
export function line(ctx: CanvasRenderingContext2D, x1: number, y1: number, x2: number, y2: number, width: number, color: string, alpha: number) {
    if (alpha <= 0 || width <= 0) {
        return;
    }

    ctx.globalAlpha = Math.min(1, alpha);
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();
}
