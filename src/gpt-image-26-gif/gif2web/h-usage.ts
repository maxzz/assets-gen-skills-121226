export const USAGE = `gif2web.js - turn a GIF into an animated WebP and, with --mp4, an H.264 MP4,
then print a size report.

Usage: node dist/gif2web.js <in.gif> [out_dir] [options]
  out_dir        where to write <name>.webp and <name>.mp4 (default: next to the GIF)
  --mp4          also write the MP4. Needs ffmpeg; without it, WebP is still
                 written and a message explains MP4 needs ffmpeg installed.
                 Off by default.
  --loops N      how many times the loop plays in the MP4 (default 3; only
                 with --mp4). An MP4 has no loop flag; a page can still loop
                 it with <video loop>.
  --bg COLOR     background for the MP4, which has no alpha (default white;
                 any ffmpeg colour or 0xRRGGBB)
  --quality Q    WebP quality 1-100 (default 80)
  --crf N        H.264 quality for the MP4, lower = better and bigger (default 23)

The WebP comes from the first tool found: ffmpeg with libwebp_anim, gif2webp
(libwebp tools) or ImageMagick 7 (magick) with WebP support. Force one with
GIF2WEB_WEBP=ffmpeg|gif2webp|magick. Needs Node.js 20+.
From this repository: npm install && npm run build.
`;
