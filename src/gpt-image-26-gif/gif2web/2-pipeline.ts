import { mkdir, readFile, stat } from "node:fs/promises";
import path from "node:path";

import { probeGif } from "./3-probe-gif";
import { convertToWebp, pickWebpTool } from "./4-1-webp";
import { convertToMp4, hasFfmpeg } from "./4-2-mp4";
import { print_GifLine, print_Mp4Line, print_WebpLine } from "./7-report";
import { CliError, type Options } from "./9-types";

export async function convertGif(options: Options): Promise<number> {
    let gifBytes: number;
    try {
        gifBytes = await fileSize(options.inputPath);
    } catch {
        throw new CliError(`no such file: ${options.inputPath}`);
    }

    // --- probe the GIF ----------------------------------------------------

    const probe = probeGif(await readFile(options.inputPath));

    if (!options.mp4 && options.mp4FlagsProvided) {
        console.error('note: --loops/--bg/--crf only apply with --mp4; ignoring them');
    }

    await mkdir(options.outDir, { recursive: true });
    const name = path.basename(options.inputPath, path.extname(options.inputPath));
    const webpPath = path.join(options.outDir, `${name}.webp`);
    const mp4Path = path.join(options.outDir, `${name}.mp4`);

    // --- animated WebP (default output) -----------------------------------

    let written = 0;
    const webpTool = await pickWebpTool();
    let webpWritten = false;
    if (webpTool === null) {
        console.error(
            'WebP not created: no WebP encoder found (need ffmpeg with libwebp_anim, \n' +
                'gif2webp or magick with WebP support; set GIF2WEB_WEBP=ffmpeg|gif2webp|magick to choose)',
        );
    } else if (await convertToWebp(webpTool, options.inputPath, webpPath, options.quality)) {
        webpWritten = true;
        written += 1;
    } else {
        console.error(`WebP not created: ${webpTool} failed to convert ${options.inputPath}`);
    }

    // --- MP4 (opt-in with --mp4; needs ffmpeg) ----------------------------

    let mp4Written = false;
    if (options.mp4) {
        if (!hasFfmpeg()) {
            console.error(
                'MP4 not created: MP4 cannot be created until FFmpeg is installed (install ffmpeg to enable --mp4)',
            );
        } else if (
            await convertToMp4({
                inputPath: options.inputPath,
                outputPath: mp4Path,
                width: probe.width,
                height: probe.height,
                durationMs: probe.durationMs,
                loops: options.loops,
                bg: options.bg,
                crf: options.crf,
            })
        ) {
            mp4Written = true;
            written += 1;
        } else {
            console.error(`MP4 not created: ffmpeg failed to convert ${options.inputPath}`);
        }
    }

    // --- report -------------------------------------------------------------

    print_GifLine(options.inputPath, probe.width, probe.height, probe.frames, probe.durationMs, gifBytes);
    if (webpWritten && webpTool !== null) {
        print_WebpLine(webpPath, await fileSize(webpPath), gifBytes, webpTool, options.quality);
    }
    if (mp4Written) {
        print_Mp4Line(mp4Path, await fileSize(mp4Path), gifBytes, probe.durationMs, options.loops, options.crf, options.bg);
    }

    //-----------------------------------------------------------------------

    return written > 0 ? 0 : 1;
}

async function fileSize(file: string): Promise<number> {
    return (await stat(file)).size;
}
