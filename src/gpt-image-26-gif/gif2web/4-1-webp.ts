import { runCapture, runQuiet, findOnPath } from "./8-tools";

export type WebpTool = (typeof WEBP_TOOLS)[number];

//---------------------------------------------------------------------------

const WEBP_TOOLS = ['ffmpeg', 'gif2webp', 'magick'] as const;

/**
 * Pick the animated-WebP encoder, mirroring gif2web.sh: GIF2WEB_WEBP forces
 * one, otherwise the first found of ffmpeg (with libwebp_anim), gif2webp,
 * then magick with WebP support.
 */
export async function pickWebpTool(): Promise<WebpTool | null> {
    const forced = process.env.GIF2WEB_WEBP;

    if (forced !== undefined && forced !== '') {
        if (!(WEBP_TOOLS as readonly string[]).includes(forced)) {
            return null;
        }

        if (await toolWorks(forced as WebpTool)) {
            return forced as WebpTool;
        }

        return null;
    }

    for (const tool of WEBP_TOOLS) {
        if (await toolWorks(tool)) {
            return tool;
        }
    }

    return null;
}

async function toolWorks(tool: WebpTool): Promise<boolean> {
    if (tool === 'ffmpeg') {
        const encoders = await runCapture('ffmpeg', ['-hide_banner', '-encoders']);
        return encoders !== null && /(^|\s)libwebp_anim(\s|$)/m.test(encoders);
    }

    if (tool === 'gif2webp') {
        return findOnPath('gif2webp') !== null;
    }

    const formats = await runCapture('magick', ['-list', 'format']);
    
    return formats !== null && /(^|\s)WEBP(\s|$)/im.test(formats);
}

//---------------------------------------------------------------------------

/** Write the animated WebP with the picked tool; true on success. */
export async function convertToWebp(tool: WebpTool, inputPath: string, outputPath: string, quality: number): Promise<boolean> {
    const args =
        tool === 'ffmpeg'
            ? ['-y', '-v', 'error', '-i', inputPath, '-c:v', 'libwebp_anim', '-lossless', '0',
                '-q:v', String(quality), '-compression_level', '6', '-loop', '0', outputPath]
            : tool === 'gif2webp'
                ? ['-quiet', '-mixed', '-q', String(quality), '-m', '6', inputPath, '-o', outputPath]
                : [inputPath, '-coalesce', '-quality', String(quality),
                    '-define', 'webp:method=6', '-loop', '0', outputPath];
    return runQuiet(tool, args);
}
