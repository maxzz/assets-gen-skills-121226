export interface Options {
    inputPath: string;
    outDir: string;
    mp4: boolean;
    /** True when --loops, --bg or --crf was passed explicitly. */
    mp4FlagsProvided: boolean;
    loops: number;
    bg: string;
    quality: number;
    crf: number;
}

export interface Probe {
    width: number;
    height: number;
    frames: number;
    /** Per-frame delays in milliseconds, from GIF Graphic Control Extensions. */
    delaysMs: number[];
    /** One loop's duration in milliseconds (sum of frame delays). */
    durationMs: number;
}

export class CliError extends Error {
    constructor(message: string) {
        super(message);
        this.name = 'CliError';
    }
}
