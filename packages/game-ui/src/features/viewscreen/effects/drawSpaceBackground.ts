import { Vector2D } from 'common-data/features/space/types/Vector2D';
import { getPaintedLayer, glow, seededRandom } from './light';

/** Stars are spread over a square tile of this many CSS pixels, repeated as needed. */
const starTileSize = 2048;

const nebulaParallax = 0.03;

/**
 * Stars are drawn as rectangles, as filling hundreds of circles every frame is slow, and so is drawing an image for each.
 * One with a radius of up to this many CSS pixels is a single square with the same area as its circle, which looks no different.
 */
const maxSquareStarSize = 1.1;

/** The rectangles that make up a star, and the alpha to draw each of them with, for it to look like a circle of the given radius and alpha. */
function getStarShape(size: number, alpha: number) {
    if (size <= maxSquareStarSize) {
        return { alpha, rectangles: [{ width: size * 1.77, height: size * 1.77 }] };
    }

    // The corners of a bigger square can be seen, so this is two rectangles that cross. Where they overlap, they add up to the given alpha.
    return {
        alpha: 1 - Math.sqrt(1 - alpha),
        rectangles: [
            { width: size * 2.1, height: size * 1.35 },
            { width: size * 1.35, height: size * 2.1 },
        ],
    };
}

const starLayers = [0.08, 0.2, 0.45].map((parallax, index) => {
    const random = seededRandom(index * 101 + 7);

    return {
        parallax,
        stars: Array.from({ length: 170 - index * 45 }, () => ({
            x: random() * starTileSize,
            y: random() * starTileSize,
            ...getStarShape((0.5 + random() * 0.7) * (0.8 + index * 0.45), 0.25 + random() * 0.6),
            twinkle: random() * 6,
            color: random() < 0.15 ? '#ffd9b0' : random() < 0.3 ? '#b8d4ff' : '#ffffff',
        })),
    };
});

/**
 * A square nebula tile that repeats seamlessly, so it can drift forever without ever jumping.
 * Each blob is also drawn a tile's width away in every direction, so whatever crosses one edge comes back in at the other.
 */
function getNebula(size: number) {
    return getPaintedLayer('nebula', size, size, (ctx) => {
        const random = seededRandom(4242);

        ctx.fillStyle = '#03050c';
        ctx.fillRect(0, 0, size, size);
        ctx.globalCompositeOperation = 'lighter';

        for (let i = 0; i < 26; i++) {
            const color = i % 3 === 0 ? '#2a1a55' : i % 3 === 1 ? '#0d3350' : '#3a1630';
            const x = random() * size;
            const y = random() * size;
            const radius = (0.18 + random() * 0.35) * size;

            for (const offsetX of [-size, 0, size]) {
                for (const offsetY of [-size, 0, size]) {
                    glow(ctx, x + offsetX, y + offsetY, radius, color, 0.13);
                }
            }
        }

        ctx.globalCompositeOperation = 'source-over';
        ctx.globalAlpha = 1;
    });
}

function wrap(value: number, size: number) {
    return ((value % size) + size) % size;
}

/** Draw the stars around the given place. The context should be in CSS pixels, each of which is `pixelRatio` of the canvas's own. This leaves its alpha and fill style changed. */
export function drawStars(ctx: CanvasRenderingContext2D, center: Vector2D, cellRadius: number, time: number, pixelRatio: number) {
    const width = ctx.canvas.width / pixelRatio;
    const height = ctx.canvas.height / pixelRatio;

    for (const layer of starLayers) {
        for (const star of layer.stars) {
            const left = wrap(star.x - center.x * cellRadius * layer.parallax, starTileSize);
            const top = wrap(star.y - center.y * cellRadius * layer.parallax, starTileSize);

            ctx.globalAlpha = star.alpha * (0.85 + 0.15 * Math.sin(time * 0.002 + star.twinkle));
            ctx.fillStyle = star.color;

            for (let x = left; x <= width; x += starTileSize) {
                for (let y = top; y <= height; y += starTileSize) {
                    for (const rectangle of star.rectangles) {
                        ctx.fillRect(x - rectangle.width / 2, y - rectangle.height / 2, rectangle.width, rectangle.height);
                    }
                }
            }
        }
    }
}

/**
 * Draw deep space over the whole canvas: a dim nebula and layers of stars, drifting at different speeds as the view moves.
 * `cellRadius` is in CSS pixels, each of which is `pixelRatio` of the canvas's own.
 */
export function drawSpaceBackground(ctx: CanvasRenderingContext2D, center: Vector2D, cellRadius: number, time: number, pixelRatio: number) {
    const { width, height } = ctx.canvas;

    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 1;

    // The tile is at least as big as the screen, so a 2x2 block of tiles always covers it. It's in the canvas's own pixels, so that drawing it doesn't scale it.
    const nebulaSize = Math.max(width, height, 1);
    const nebula = getNebula(nebulaSize);
    const nebulaX = wrap(center.x * cellRadius * pixelRatio * nebulaParallax, nebulaSize);
    const nebulaY = wrap(center.y * cellRadius * pixelRatio * nebulaParallax, nebulaSize);

    for (const tileX of [-nebulaX, nebulaSize - nebulaX]) {
        for (const tileY of [-nebulaY, nebulaSize - nebulaY]) {
            if (tileX < width && tileY < height) {
                ctx.drawImage(nebula, tileX, tileY);
            }
        }
    }

    ctx.scale(pixelRatio, pixelRatio);
    drawStars(ctx, center, cellRadius, time, pixelRatio);

    ctx.restore();
}
