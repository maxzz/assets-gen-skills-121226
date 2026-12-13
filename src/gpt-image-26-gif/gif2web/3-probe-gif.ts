import { CliError, type Probe } from "./9-types";

/**
 * Probe a GIF for the size report: canvas size from the Logical Screen
 * Descriptor, frame count from the image descriptors, and loop duration
 * from the Graphic Control Extension delays (stored in 1/100 s). This
 * replaces gif2web.sh's ffprobe calls, so a WebP-only run needs an encoder
 * but no ffprobe.
 */
export function probeGif(data: Uint8Array): Probe {
    if (!isGif(data)) {
        fail('not a GIF file (expected a GIF87a or GIF89a header)');
    }

    const width = (data[6] ?? 0) | ((data[7] ?? 0) << 8);
    const height = (data[8] ?? 0) | ((data[9] ?? 0) << 8);
    const packed = data[10] ?? 0;

    let offset = 13;
    if (packed & 0x80) {
        offset += 3 * 2 ** ((packed & 0x07) + 1); // global colour table
    }

    const delaysMs: number[] = [];
    let pendingDelayMs = 0;

    for (; ;) {
        const introducer = data[offset] ?? fail('unexpected end of file');
        offset += 1;

        if (introducer === 0x3b) {
            break; // trailer
        }

        if (introducer === 0x21) {
            // Extension: label byte, then data sub-blocks. A Graphic Control
            // Extension (0xF9) carries the next frame's delay.
            const label = data[offset] ?? fail('unexpected end of file');
            offset += 1;
            if (label === 0xf9) {
                const blockSize = data[offset] ?? fail('unexpected end of file');
                const delayAt = offset + 2; // size, packed fields, then delay (x2)
                if (blockSize >= 3 && delayAt + 1 < data.length) {
                    pendingDelayMs = ((data[delayAt] ?? 0) | ((data[delayAt + 1] ?? 0) << 8)) * 10;
                }
                offset = skipSubBlocks(data, offset + 1 + blockSize);
            } else {
                offset = skipSubBlocks(data, offset);
            }
            continue;
        }

        if (introducer === 0x2c) {
            // Image descriptor: 9 bytes (left, top, width, height, packed).
            const imagePacked = data[offset + 8] ?? fail('unexpected end of file');
            offset += 9;
            if (imagePacked & 0x80) {
                offset += 3 * 2 ** ((imagePacked & 0x07) + 1); // local colour table
            }
            offset += 1; // LZW minimum code size
            offset = skipSubBlocks(data, offset);
            delaysMs.push(pendingDelayMs);
            pendingDelayMs = 0;
            continue;
        }

        fail(`unknown block 0x${introducer.toString(16)} at offset ${offset - 1}`);
    }

    if (delaysMs.length === 0) {
        fail('no frames found');
    }

    return {
        width,
        height,
        frames: delaysMs.length,
        delaysMs,
        durationMs: delaysMs.reduce((sum, delay) => sum + delay, 0),
    };
}

//---------------------------------------------------------------------------

function fail(detail: string): never {
    throw new CliError(`cannot read GIF: ${detail}`);
}

function skipSubBlocks(data: Uint8Array, from: number): number {
    let cursor = from;
    for (; ;) {
        const size = data[cursor] ?? fail('unexpected end of file');
        cursor += 1;
        if (size === 0) return cursor;
        cursor += size;
        if (cursor > data.length) fail('unexpected end of file');
    }
}

function isGif(data: Uint8Array): boolean {
    return (
        data.length >= 13 &&
        data[0] === 0x47 && // G
        data[1] === 0x49 && // I
        data[2] === 0x46 && // F
        data[3] === 0x38 && // 8
        (data[4] === 0x37 || data[4] === 0x39) && // 7 | 9
        data[5] === 0x61 // a
    );
}
