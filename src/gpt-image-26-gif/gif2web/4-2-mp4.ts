import { runQuiet, findOnPath } from "./8-tools";

export interface Mp4Request {
    inputPath: string;
    outputPath: string;
    width: number;
    height: number;
    durationMs: number;
    loops: number;
    bg: string;
    crf: number;
}

/** True when an ffmpeg executable is on PATH. */
export function hasFfmpeg(): boolean {
    return findOnPath('ffmpeg') !== null;
}

/**
 * Write the looped H.264 MP4, mirroring gif2web.sh: the loop is built with
 * loop + tpad (the last frame is held so the final loop keeps its full
 * length), alpha is flattened onto --bg, output is even-sized yuv420p.
 */
export async function convertToMp4(request: Mp4Request): Promise<boolean> {
    const evenWidth = Math.floor(request.width / 2) * 2;
    const evenHeight = Math.floor(request.height / 2) * 2;
    const totalSeconds = (request.durationMs / 1000) * request.loops;
    
    const filter =
        `[0:v]loop=loop=${request.loops - 1}:size=32767:start=0,` +
        `tpad=stop_mode=clone:stop_duration=2,format=rgba,crop=${evenWidth}:${evenHeight}:0:0[fg];` +
        `color=c=${request.bg}:s=${evenWidth}x${evenHeight}:r=50[bg];` +
        `[bg][fg]overlay=shortest=1:format=auto,format=yuv420p[v]`;

    return runQuiet('ffmpeg', [
        '-y', '-v', 'error', '-i', request.inputPath,
        '-filter_complex', filter,
        '-map', '[v]', '-t', totalSeconds.toFixed(3),
        '-c:v', 'libx264', '-preset', 'slow', '-crf', String(request.crf),
        '-movflags', '+faststart', '-an', request.outputPath,
    ]);
}
