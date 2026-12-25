import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { getPaintedLayer, watchPaintedLayers } from './light';

/** A canvas that only knows the names of the things painted on it. As with a real one, changing its size blanks it, and nothing can be painted on it while it's lost. */
class FakeCanvas extends EventTarget {
    content: string[] = [];
    private isLost = false;
    private size = { width: 300, height: 150 };

    get width() {
        return this.size.width;
    }

    set width(width: number) {
        this.size.width = width;
        this.content = [];
    }

    get height() {
        return this.size.height;
    }

    set height(height: number) {
        this.size.height = height;
        this.content = [];
    }

    getContext() {
        return this;
    }

    paint(...content: string[]) {
        if (!this.isLost) {
            this.content.push(...content);
        }
    }

    lose() {
        this.isLost = true;
        this.content = [];
    }

    restore() {
        this.isLost = false;
        this.dispatchEvent(new Event('contextrestored'));
    }
}

/** Get a layer that has the given things painted on it. */
function getFakeLayer(name: string, size: number, getContent: () => string[]) {
    return getPaintedLayer(name, size, size, ctx => (ctx as unknown as FakeCanvas).paint(...getContent())) as unknown as FakeCanvas;
}

describe('getPaintedLayer', () => {
    beforeEach(() => {
        vi.stubGlobal('document', { createElement: () => new FakeCanvas() });
    });

    afterEach(() => {
        vi.unstubAllGlobals();
    });

    it('is only painted once for each size', () => {
        const paint = vi.fn(() => ['paint']);

        getFakeLayer('sized', 100, paint);
        expect(getFakeLayer('sized', 100, paint).content).toEqual(['paint']);
        expect(paint).toHaveBeenCalledTimes(1);

        expect(getFakeLayer('sized', 200, paint).content).toEqual(['paint']);
        expect(paint).toHaveBeenCalledTimes(2);
    });

    it.each(['the one it is painted from', 'it'])('is painted again after the graphics card resets, with %s restored first', (first) => {
        const getSprite = () => getFakeLayer(`${first} sprite`, 10, () => ['glow']);
        const getNebula = () => getFakeLayer(`${first} nebula`, 100, () => ['black', ...getSprite().content]);

        const nebula = getNebula();
        const sprite = getSprite();
        expect(nebula.content).toEqual(['black', 'glow']);

        nebula.lose();
        sprite.lose();

        // A frame is drawn between each being restored.
        for (const canvas of first === 'it' ? [nebula, sprite] : [sprite, nebula]) {
            canvas.restore();
            getNebula();
        }

        expect(getNebula().content).toEqual(['black', 'glow']);
        expect(getSprite().content).toEqual(['glow']);
    });

    it.each(['the one it is painted from', 'it'])('is right after the last one is restored, for something only drawn from it as they are, with %s restored first', (first) => {
        const getSprite = () => getFakeLayer(`static ${first} sprite`, 10, () => ['glow']);
        const getNebula = () => getFakeLayer(`static ${first} nebula`, 100, () => ['black', ...getSprite().content]);

        const nebula = getNebula();
        const sprite = getSprite();
        nebula.lose();
        sprite.lose();

        let drawn: string[] = [];
        const stopWatching = watchPaintedLayers(() => {
            drawn = [...getNebula().content];
        });

        for (const canvas of first === 'it' ? [nebula, sprite] : [sprite, nebula]) {
            canvas.restore();
        }

        expect(drawn).toEqual(['black', 'glow']);

        stopWatching();
        drawn = [];
        sprite.restore();
        expect(drawn).toEqual([]);
    });

    it('is not painted twice over if only another one was lost', () => {
        const getVignette = () => getFakeLayer('vignette', 100, () => ['shade']);
        const other = getFakeLayer('other', 100, () => ['other']);

        getVignette();
        other.lose();
        other.restore();

        expect(getVignette().content).toEqual(['shade']);
    });
});
