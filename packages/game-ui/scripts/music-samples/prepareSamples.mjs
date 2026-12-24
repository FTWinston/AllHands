/*
 * Turns a sample library's recordings of single notes into the music's recordings (see the README in
 * `packages/game-ui/src/features/music/scores/instruments`): each mixed to mono, resampled to 24 kHz, trimmed to start at its note,
 * cut down, looped (for sustained instruments), evened out to the same loudness, and compressed to Opus in an Ogg file.
 * The encoding is done by Chromium's WebCodecs AudioEncoder, in Playwright's headless Chromium, and the Ogg pages are written here.
 *
 * Usage, from the repository root:
 *   node packages/game-ui/scripts/music-samples/prepareSamples.mjs <source folder of WAVs> <output folder> [options]
 *
 * Options:
 *   --loop                 Sustained notes: a second of the note, then a loop of whole cycles of it (about a second) to the end,
 *                          crossfaded over its last 0.3 s into what comes before the loop, so it loops seamlessly. Play them with `loopFrom: 1`.
 *   --length <seconds>     For notes that ring out: how long each is, faded out over its last 0.2 s. Defaults to 2.
 *   --reference <file>     An existing recording (.ogg) to match the loudness of: its body for looped notes, or its loudest 200 ms.
 *                          Without one, each note is evened out to -20 dBFS RMS.
 *   --tune                 Retune each note to equal temperament, at A4 = 440 Hz. Its pitch is always measured, and the result reported.
 *   --names <list>         Name the notes, rather than by their measured pitch: `a.wav=C4,b.wav=Fs4`.
 *   --numbered <offset>    Name each note by the number at the end of its file name, plus this, as a MIDI note number:
 *                          e.g. VSCO's organ, `Rode_Man3Open_10.wav` with `--numbered 23`, is A1. Better than measuring, which can slip an octave.
 *   --bitrate <bits/s>     Defaults to 64000.
 *
 * Output files are named for their notes, with `s` for sharp (`Fs4.ogg`), as `samplesFromFiles` expects.
 */
import { readdirSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { createServer } from 'node:http';
import { basename, join } from 'node:path';
import { chromium } from 'playwright';
import { opusHead, preSkipOf, writeOggOpus } from './ogg.mjs';

const outputRate = 24000;
const loopFrom = 1;
const crossfadeSeconds = 0.3;
const noteNames = ['C', 'Cs', 'D', 'Ds', 'E', 'F', 'Fs', 'G', 'Gs', 'A', 'As', 'B'];

function parseArgs(argv) {
    const [from, to, ...rest] = argv;
    if (!from || !to) {
        console.error('Usage: prepareSamples.mjs <source folder> <output folder> [--loop] [--length s] [--reference file.ogg] [--tune] [--names a.wav=C4,...] [--bitrate n]');
        process.exit(1);
    }
    const options = { from, to, loop: false, length: 2, reference: null, tune: false, names: {}, numbered: null, bitrate: 64000 };
    for (let i = 0; i < rest.length; i++) {
        switch (rest[i]) {
            case '--loop': options.loop = true; break;
            case '--tune': options.tune = true; break;
            case '--length': options.length = Number(rest[++i]); break;
            case '--reference': options.reference = rest[++i]; break;
            case '--bitrate': options.bitrate = Number(rest[++i]); break;
            case '--numbered': options.numbered = Number(rest[++i]); break;
            case '--names':
                for (const pair of rest[++i].split(',')) {
                    const [file, note] = pair.split('=');
                    options.names[file] = note;
                }
                break;
            default:
                throw new Error(`Unknown option ${rest[i]}`);
        }
    }
    return options;
}

/** A PCM WAV's samples, mixed to mono, from -1 to 1. */
function readWav(bytes) {
    if (bytes.toString('ascii', 0, 4) !== 'RIFF' || bytes.toString('ascii', 8, 12) !== 'WAVE') {
        throw new Error('Not a WAV file');
    }
    let format = null;
    let offset = 12;
    while (offset + 8 <= bytes.length) {
        const id = bytes.toString('ascii', offset, offset + 4);
        const size = bytes.readUInt32LE(offset + 4);
        const body = offset + 8;
        if (id === 'fmt ') {
            format = { type: bytes.readUInt16LE(body), channels: bytes.readUInt16LE(body + 2), rate: bytes.readUInt32LE(body + 4), bits: bytes.readUInt16LE(body + 14) };
        } else if (id === 'data') {
            if (!format) {
                throw new Error('No format before the data');
            }
            const { channels, bits, type } = format;
            const width = bits / 8;
            const frames = Math.floor(Math.min(size, bytes.length - body) / (width * channels));
            const samples = new Float32Array(frames);
            for (let frame = 0; frame < frames; frame++) {
                let sum = 0;
                for (let channel = 0; channel < channels; channel++) {
                    const at = body + (frame * channels + channel) * width;
                    sum += type === 3 && bits === 32 ? bytes.readFloatLE(at)
                        : bits === 16 ? bytes.readInt16LE(at) / 32768
                            : bits === 24 ? bytes.readIntLE(at, 3) / 8388608
                                : bits === 32 ? bytes.readInt32LE(at) / 2147483648
                                    : (bytes[at] - 128) / 128;
                }
                samples[frame] = sum / channels;
            }
            return { rate: format.rate, samples };
        }
        offset = body + size + (size % 2);
    }
    throw new Error('No data in the WAV file');
}

/** The fundamental frequency over a steady stretch of a note, by YIN. */
function measurePitch(samples, rate, from) {
    const window = Math.round(rate * 0.1);
    const maxLag = Math.round(rate / 40);
    const start = Math.min(from, samples.length - window - maxLag - 1);
    const difference = new Float64Array(maxLag + 1);
    for (let lag = 1; lag <= maxLag; lag++) {
        let sum = 0;
        for (let i = start; i < start + window; i++) {
            const d = samples[i] - samples[i + lag];
            sum += d * d;
        }
        difference[lag] = sum;
    }
    // The cumulative mean normalised difference, whose first dip under the threshold is the period.
    let running = 0;
    const normalised = new Float64Array(maxLag + 1).fill(1);
    for (let lag = 1; lag <= maxLag; lag++) {
        running += difference[lag];
        normalised[lag] = difference[lag] * lag / running;
    }
    const minLag = Math.round(rate / 2000);
    let lag = -1;
    for (let candidate = minLag; candidate < maxLag; candidate++) {
        if (normalised[candidate] < 0.1) {
            while (candidate + 1 < maxLag && normalised[candidate + 1] < normalised[candidate]) {
                candidate++;
            }
            lag = candidate;
            break;
        }
    }
    if (lag < 0) {
        lag = minLag;
        for (let candidate = minLag; candidate < maxLag; candidate++) {
            if (normalised[candidate] < normalised[lag]) {
                lag = candidate;
            }
        }
    }
    const [a, b, c] = [normalised[lag - 1], normalised[lag], normalised[lag + 1]];
    const shift = (a - c) / (2 * (a - 2 * b + c)) || 0;
    return rate / (lag + shift);
}

const midiOf = frequency => 69 + 12 * Math.log2(frequency / 440);
const nameOf = midi => `${noteNames[((midi % 12) + 12) % 12]}${Math.floor(midi / 12) - 1}`;
const frequencyOf = midi => 440 * 2 ** ((midi - 69) / 12);
const midiOfName = (name) => {
    const match = /^([A-G])(s?)(-?\d)$/.exec(name);
    if (!match) {
        throw new Error(`Can't read the note name ${name}`);
    }
    return noteNames.indexOf(match[1] + match[2]) + 12 * (Number(match[3]) + 1);
};

/** A measured frequency moved by whole octaves to be nearest a note's, in case the measurement slipped an octave. */
function nearestOctave(measured, midi) {
    const octaves = Math.round((midiOf(measured) - midi) / 12);
    return measured / 2 ** octaves;
}

/** Where the note starts: the first sample within 40 dB of its peak, less 5 ms. */
function findOnset(samples, rate) {
    let peak = 0;
    for (const sample of samples) {
        peak = Math.max(peak, Math.abs(sample));
    }
    const threshold = peak * 0.01;
    const first = samples.findIndex(sample => Math.abs(sample) > threshold);
    return Math.max(0, first - Math.round(rate * 0.005));
}

/** Resample with a windowed sinc, reading the source `step` samples on for each output sample, from `from`. */
function resample(samples, from, step, count) {
    const cutoff = 0.5 / Math.max(1, step) * 0.95;
    const halfWidth = Math.ceil(16 / (2 * cutoff));
    const output = new Float32Array(count);
    for (let n = 0; n < count; n++) {
        const position = from + n * step;
        const centre = Math.floor(position);
        let sum = 0;
        for (let i = centre - halfWidth + 1; i <= centre + halfWidth; i++) {
            if (i < 0 || i >= samples.length) {
                continue;
            }
            const t = position - i;
            const x = 2 * cutoff * t;
            const sinc = x === 0 ? 1 : Math.sin(Math.PI * x) / (Math.PI * x);
            const w = t / halfWidth;
            const window = Math.abs(w) >= 1 ? 0 : 0.42 + 0.5 * Math.cos(Math.PI * w) + 0.08 * Math.cos(2 * Math.PI * w);
            sum += samples[i] * 2 * cutoff * sinc * window;
        }
        output[n] = sum;
    }
    return output;
}

const rms = (samples, from = 0, to = samples.length) => {
    let sum = 0;
    for (let i = from; i < to; i++) {
        sum += samples[i] * samples[i];
    }
    return Math.sqrt(sum / Math.max(1, to - from));
};

/** How loud a note is: over its body, after the first half-second, if it's looped; or over its loudest 200 ms. */
function loudness(samples, looped) {
    if (looped) {
        return rms(samples, Math.round(outputRate * 0.5));
    }
    const window = Math.round(outputRate * 0.2);
    let loudest = 0;
    for (let from = 0; from + window <= samples.length; from += Math.round(window / 4)) {
        loudest = Math.max(loudest, rms(samples, from, from + window));
    }
    return loudest;
}

/** Cut a note to a second, then a loop of whole cycles of it, crossfaded so it runs seamlessly from its end back to 1 s in. */
function loopNote(note, frequency) {
    const loopSeconds = Math.round(frequency) / frequency;
    const loopSamples = Math.round(loopSeconds * outputRate);
    const length = Math.round(loopFrom * outputRate) + loopSamples;
    const output = note.slice(0, length);
    const fade = Math.round(crossfadeSeconds * outputRate);
    for (let i = 0; i < fade; i++) {
        const at = length - fade + i;
        // Whole cycles apart, so in step: a straight crossfade, ending on what the loop starts with.
        const w = (i + 1) / fade;
        output[at] = note[at] * (1 - w) + note[at - loopSamples] * w;
    }
    return output;
}

function fadeOut(note, seconds) {
    const fade = Math.round(seconds * outputRate);
    for (let i = 0; i < fade; i++) {
        note[note.length - fade + i] *= Math.cos((i + 1) / fade * Math.PI / 2);
    }
    return note;
}

/** A local page for Chromium to work in: WebCodecs needs a secure context, which localhost is. */
async function openBrowser() {
    const server = createServer((_, response) => {
        response.writeHead(200, { 'content-type': 'text/html' });
        response.end('<!doctype html><title>Samples</title>');
    });
    await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
    const browser = await chromium.launch();
    const page = await browser.newPage();
    await page.goto(`http://localhost:${server.address().port}/`);
    return { page, close: async () => { await browser.close(); server.close(); } };
}

/** Decode an Ogg file in Chromium, at 24 kHz. */
async function decode(page, bytes) {
    const samples = await page.evaluate(async (base64) => {
        const data = Uint8Array.from(atob(base64), c => c.charCodeAt(0));
        const context = new OfflineAudioContext(1, 1, 24000);
        const buffer = await context.decodeAudioData(data.buffer);
        return Array.from(buffer.getChannelData(0));
    }, bytes.toString('base64'));
    return Float32Array.from(samples);
}

/** Encode mono 24 kHz samples to Opus packets in Chromium. */
async function encode(page, samples, bitrate) {
    return page.evaluate(async ({ pcm, rate, bitrate }) => {
        const toBase64 = bytes => btoa(Array.from(bytes, b => String.fromCharCode(b)).join(''));
        const packets = [];
        let description = null;
        let failure = null;
        const encoder = new AudioEncoder({
            output: (chunk, metadata) => {
                const bytes = new Uint8Array(chunk.byteLength);
                chunk.copyTo(bytes);
                packets.push({ data: toBase64(bytes), duration: chunk.duration });
                const head = metadata?.decoderConfig?.description;
                if (head && !description) {
                    description = toBase64(ArrayBuffer.isView(head) ? new Uint8Array(head.buffer, head.byteOffset, head.byteLength) : new Uint8Array(head));
                }
            },
            error: (error) => {
                failure = String(error);
            },
        });
        encoder.configure({ codec: 'opus', sampleRate: rate, numberOfChannels: 1, bitrate });
        const data = Float32Array.from(pcm);
        encoder.encode(new AudioData({ format: 'f32', sampleRate: rate, numberOfFrames: data.length, numberOfChannels: 1, timestamp: 0, data }));
        await encoder.flush();
        encoder.close();
        if (failure) {
            throw new Error(failure);
        }
        return { packets, description };
    }, { pcm: Array.from(samples), rate: outputRate, bitrate });
}

/** How far a decoded note is out of step with the one encoded, in samples, and how closely they match. */
function compare(original, decoded) {
    let best = { lag: 0, correlation: -Infinity };
    for (let lag = -200; lag <= 200; lag++) {
        let sum = 0;
        let a = 0;
        let b = 0;
        for (let i = 2000; i < Math.min(original.length, decoded.length) - 2000; i++) {
            const x = original[i];
            const y = decoded[i + lag] ?? 0;
            sum += x * y;
            a += x * x;
            b += y * y;
        }
        const correlation = sum / Math.sqrt(a * b);
        if (correlation > best.correlation) {
            best = { lag, correlation };
        }
    }
    return best;
}

async function main() {
    const options = parseArgs(process.argv.slice(2));
    mkdirSync(options.to, { recursive: true });
    const { page, close } = await openBrowser();
    try {
        let target = 10 ** (-20 / 20);
        if (options.reference) {
            target = loudness(await decode(page, readFileSync(options.reference)), options.loop);
            console.log(`Matching ${basename(options.reference)}: ${(20 * Math.log10(target)).toFixed(1)} dBFS RMS`);
        }

        const files = readdirSync(options.from).filter(file => file.toLowerCase().endsWith('.wav')).sort();
        for (const file of files) {
            const { rate, samples } = readWav(readFileSync(join(options.from, file)));
            const onset = findOnset(samples, rate);
            const measured = measurePitch(samples, rate, onset + Math.round(rate * 1.2));
            const number = /(\d+)\D*$/.exec(file);
            const midi = options.names[file] ? midiOfName(options.names[file])
                : options.numbered !== null && number ? Number(number[1]) + options.numbered
                    : Math.round(midiOf(measured));
            const name = nameOf(midi);
            const fundamental = nearestOctave(measured, midi);
            const cents = (midiOf(fundamental) - midi) * 100;
            // Retuning plays the recording a little faster or slower.
            const retune = options.tune ? frequencyOf(midi) / fundamental : 1;
            const frequency = fundamental * retune;
            const seconds = options.loop ? loopFrom + 1.1 : options.length;

            let note = resample(samples, onset, rate * retune / outputRate, Math.round(seconds * outputRate));
            note = options.loop ? loopNote(note, frequency) : fadeOut(note, 0.2);
            const gain = target / loudness(note, options.loop);
            let peak = 0;
            for (let i = 0; i < note.length; i++) {
                note[i] *= gain;
                peak = Math.max(peak, Math.abs(note[i]));
            }

            const { packets, description } = await encode(page, note, options.bitrate);
            const audio = packets.map(packet => ({ data: Buffer.from(packet.data, 'base64'), duration: Math.round(packet.duration * 48000 / 1e6) }));
            // The pre-skip that Chromium's encoder gives doesn't always match its real delay (it has given half of it, as if at 24 kHz),
            // so it's measured: decoded with the encoder's, then corrected by how far the decoded note is out of step.
            let head = description ? Buffer.from(description, 'base64') : opusHead(312, outputRate);
            if (head.toString('ascii', 0, 8) !== 'OpusHead') {
                throw new Error('The encoder gave a description that isn\'t an OpusHead');
            }
            const samples48k = note.length * 48000 / outputRate;
            const trial = compare(note, await decode(page, writeOggOpus(head, audio, samples48k)));
            head = opusHead(preSkipOf(head) + trial.lag * 48000 / outputRate, outputRate);
            const ogg = writeOggOpus(head, audio, samples48k);
            const out = join(options.to, `${name}.ogg`);
            writeFileSync(out, ogg);

            const decoded = await decode(page, ogg);
            const { lag, correlation } = compare(note, decoded);
            if (lag !== 0 || decoded.length !== note.length) {
                console.warn(`  ${name} doesn't decode to what was encoded`);
            }
            console.log(`${file} → ${name}.ogg: measured ${measured.toFixed(2)} Hz (${cents >= 0 ? '+' : ''}${cents.toFixed(0)} cents${retune !== 1 ? ', retuned' : ''}), `
                + `${(note.length / outputRate).toFixed(3)} s, decodes to ${(decoded.length / outputRate).toFixed(3)} s, in step by ${lag} samples (match ${correlation.toFixed(3)}), `
                + `peak ${(20 * Math.log10(peak)).toFixed(1)} dBFS, pre-skip ${preSkipOf(head)}, ${ogg.length} bytes`);
            if (peak > 0.99) {
                console.warn(`  ${name} clips: lower the reference's loudness`);
            }
        }
    } finally {
        await close();
    }
}

await main();
