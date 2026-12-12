/*
 * Writes Opus packets into an Ogg file (RFC 7845): the OpusHead and OpusTags headers, then the audio, with its granule positions,
 * so a decoder skips the encoder's lookahead at the start and trims the padding at the end, giving back exactly the samples encoded.
 */

const crcTable = Array.from({ length: 256 }, (_, i) => {
    let crc = i << 24;
    for (let bit = 0; bit < 8; bit++) {
        crc = crc & 0x80000000 ? (crc << 1) ^ 0x04c11db7 : crc << 1;
    }
    return crc >>> 0;
});

function crc32(bytes) {
    let crc = 0;
    for (const byte of bytes) {
        crc = ((crc << 8) ^ crcTable[((crc >>> 24) ^ byte) & 0xff]) >>> 0;
    }
    return crc;
}

/** One Ogg page holding whole packets. */
function page(packets, { serial, sequence, granule, first, last }) {
    const lacing = packets.flatMap((packet) => {
        const values = Array(Math.floor(packet.length / 255)).fill(255);
        values.push(packet.length % 255);
        return values;
    });
    if (lacing.length > 255) {
        throw new Error('Too many packets for one page');
    }
    const header = Buffer.alloc(27 + lacing.length);
    header.write('OggS', 0, 'ascii');
    header[4] = 0;
    header[5] = (first ? 0x02 : 0) | (last ? 0x04 : 0);
    header.writeBigInt64LE(BigInt(granule), 6);
    header.writeUInt32LE(serial, 14);
    header.writeUInt32LE(sequence, 18);
    header[26] = lacing.length;
    Buffer.from(lacing).copy(header, 27);
    const bytes = Buffer.concat([header, ...packets]);
    bytes.writeUInt32LE(crc32(bytes), 22);
    return bytes;
}

/** The OpusHead header for a mono stream. Pre-skip is in 48 kHz samples. */
export function opusHead(preSkip, inputSampleRate) {
    const head = Buffer.alloc(19);
    head.write('OpusHead', 0, 'ascii');
    head[8] = 1;
    head[9] = 1;
    head.writeUInt16LE(preSkip, 10);
    head.writeUInt32LE(inputSampleRate, 12);
    head.writeInt16LE(0, 16);
    head[18] = 0;
    return head;
}

/** The pre-skip an OpusHead gives, in 48 kHz samples. */
export function preSkipOf(head) {
    return head.readUInt16LE(10);
}

function opusTags() {
    const vendor = Buffer.from('All Hands music samples', 'utf8');
    const tags = Buffer.alloc(8 + 4 + vendor.length + 4);
    tags.write('OpusTags', 0, 'ascii');
    tags.writeUInt32LE(vendor.length, 8);
    vendor.copy(tags, 12);
    tags.writeUInt32LE(0, 12 + vendor.length);
    return tags;
}

/**
 * An Ogg Opus file from its OpusHead and audio packets, each with its duration in 48 kHz samples.
 * `samples` is how many 48 kHz samples of audio there really are, which trims the encoder's padding from the end.
 */
export function writeOggOpus(head, packets, samples) {
    const serial = 0x416c6c48;
    const preSkip = preSkipOf(head);
    const pages = [
        page([head], { serial, sequence: 0, granule: 0, first: true }),
        page([opusTags()], { serial, sequence: 1, granule: 0 }),
    ];

    let granule = preSkip;
    let pending = [];
    let segments = 0;
    for (let i = 0; i < packets.length; i++) {
        const { data, duration } = packets[i];
        const packetSegments = Math.floor(data.length / 255) + 1;
        if (segments + packetSegments > 255) {
            pages.push(page(pending, { serial, sequence: pages.length, granule }));
            pending = [];
            segments = 0;
        }
        pending.push(data);
        segments += packetSegments;
        granule += duration;
    }
    // The last page's granule position says where the audio ends, so the decoder drops the padding after it.
    pages.push(page(pending, { serial, sequence: pages.length, granule: Math.min(granule, preSkip + samples), last: true }));
    return Buffer.concat(pages);
}
