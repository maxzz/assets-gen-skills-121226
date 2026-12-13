/**
 * Turn a GIF into an animated WebP (and, with --mp4, an H.264 MP4), then print
 * a size report. TypeScript port of vargHQ/skills gpt-image-gif
 * scripts/gif2web.sh (MIT).
 *
 * Usage: node dist/gif2web.js <in.gif> [out_dir] [options]
 *   --mp4          also write an MP4 (needs ffmpeg; off by default)
 *   --loops N      MP4 loop count (default 3, only with --mp4)
 *   --bg COLOR     MP4 background, alpha flattened onto it (default white)
 *   --quality Q    WebP quality 1-100 (default 80)
 *   --crf N        MP4 H.264 quality, lower = better and bigger (default 23)
 *
 * Writes <name>.webp next to the GIF (or in out_dir), plus <name>.mp4 with
 * --mp4. No bash needed; probing is done in TypeScript.
 */
import { parseOptions } from "./gif2web/1-options";
import { convertGif } from "./gif2web/2-pipeline";
import { CliError } from "./gif2web/9-types";

try {
    process.exit(await convertGif(parseOptions(process.argv.slice(2))));
} catch (error) {
    if (error instanceof CliError) {
        console.error(error.message);
    } else if (error instanceof Error) {
        console.error(error.stack ?? error.message);
    } else {
        console.error(String(error));
    }
    process.exit(1);
}
