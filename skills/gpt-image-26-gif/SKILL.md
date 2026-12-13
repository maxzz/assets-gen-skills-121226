---
name: gpt-image-26-gif
description: >-
  Turn a still, mascot, logo or a plain prompt into a looping animated GIF with GPT Image 2.6 on
  varg (output_format gif): the sprite-sheet pixel budget with a measured table of frame sizes that
  fit 2, 4, 6, 9, 12 and 16 frames, the approve-a-still-first workflow, loop-lock prompt wording,
  frame_duration_ms, transparent backgrounds, the failure modes (text in frames, fast motion,
  boiling backgrounds) and post-processing to animated WebP and, with --mp4, MP4 with
  dist/gif2web.js — the Vite build of src/gpt-image-26-gif/gif2web.ts in the source repo. Use
  when someone asks for a GIF, an animated mascot or logo, a looping wave, blink or bounce, a
    10|  reaction GIF, "animate this image" as a GIF, or a GIF that was rejected or came back broken. Not
  for sticker packs per messenger (gpt-image-sticker-pack), game sprite sheets and atlases
  (gpt-image-26-sprite-sheet) or real video clips (varg-ai, kling-4-prompting).
license: MIT
compatibility: >-
  Needs Node.js 20 or newer. No `npm install` runs in this installed skill folder: the converter
  has no npm runtime dependencies, but the WebP step needs ffmpeg with libwebp_anim, gif2webp, or
  ImageMagick 7 (magick) with WebP support on PATH (force one with
  `GIF2WEB_WEBP=ffmpeg|gif2webp|magick`). MP4 is opt-in (`--mp4`) and needs ffmpeg; without it,
  the WebP is still written and the CLI reports that MP4 cannot be created until FFmpeg is
  installed. In a source checkout, run `npm install` at the repo root and `npm run build` to
  assemble `skills/gpt-image-26-gif/dist/gif2web.js` with Vite. Making
  the GIF still needs a VARG_API_KEY or the varg MCP connection
  (https://mcp.varg.ai/mcp). A GIF costs the same as one image: 3-7 credits (measured 2026-11-05
  upstream; carried over by this port, see Tested).
metadata:
  version: "1.0.0"
  adapted-from: "vargHQ/skills gpt-image-gif scripts/gif2web.sh"
---

# Looping GIFs with GPT Image 2.6

GPT Image 2.6 returns a real animated GIF when you set `output_format: "gif"`. It draws all frames as
one sprite sheet, then cuts the sheet into frames
([@op7418](https://x.com/op7418/status/2118184315507118272) on ChatGPT; the API errors below show the
same sheet). That one fact explains most of what follows: the frames share one image's pixel budget,
and one image's price. Model guide and prices: the `gpt-image-2-6` skill.

Examples made on varg with `gpt_image_2_6` (2026-11-04/05):

| Example | Made from | Settings |
|---|---|---|
| [Paper boat on a night sea](https://s3.varg.ai/files/194b94d0-58ff-4e8b-91de-4f1959d04013/file_1ddefdae1769.gif) | a prompt only | 9 frames, default 4:3 (1024×768), 150 ms |
| [Mascot "Pip" waves and hops](https://s3.varg.ai/files/194b94d0-58ff-4e8b-91de-4f1959d04013/file_4fbc831c7e61.gif) | [the approved still](https://s3.varg.ai/files/194b94d0-58ff-4e8b-91de-4f1959d04013/file_5ed17708b8d2.png) in `files` | 9 frames of 768×768, 140 ms |
| [Sticker "LOL"](https://s3.varg.ai/files/194b94d0-58ff-4e8b-91de-4f1959d04013/file_bf63bc35e66a.gif) | the same still | 6 frames of 768×768, 160 ms, transparent |
| [Failure: "ON MY WAY!"](https://s3.varg.ai/files/194b94d0-58ff-4e8b-91de-4f1959d04013/file_bc93f0b7710a.gif) | the same still | three words garbled from frame to frame |
| [Ball bounce, 12 frames](https://s3.varg.ai/files/194b94d0-58ff-4e8b-91de-4f1959d04013/file_88ea686c7ad5.gif) | a prompt only | 12 frames of 768×768, `quality: low`, 3 credits, default 200 ms |

Frame times are read from the files.

## 1. The pixel budget (measured 2026-11-05 on varg)

`image_size` (or the `aspect_ratio` preset) sets the size of **each frame**. fal lays the frames out
on a grid and checks the whole sheet:

- the sheet's longest edge must be ≤ 3840 px,
- the sheet must be ≤ 8,294,400 px (3840×2160), and so must frames × frame area,
- the sheet must be ≥ 655,360 px (9 frames of 256×256 were "below the minimum pixel budget",
  [@KakiponzuX](https://x.com/KakiponzuX/status/2118183717512306775)),
- frame sides are multiples of 16.

Which grids fal tries, read from its error messages (we sent oversize requests, which fail for free):

| Frames | Grids fal tries | Measured |
|---|---|---|
| 2-8 | 4×2 or 2×4 (eight cells, even for 2 frames) | 2, 4, 6, 8 |
| 9 | 3×3 | 9 |
| 12 | 4×3, 3×4 or 4×4 | 12 |
| 16 | 4×4 | 16 |
| 10, 11, 13-15 | not measured | |

So a square frame can be at most 960 px for 2-9 frames (four or three cells across 3840 px), 816 px
for 12 and 720 px for 16. 9 frames of 960² and 16 frames of 720² both worked: their sheets are exactly
8,294,400 px, so the limit includes the boundary. What fits:

| Frames | Largest square frame | Worked (measured) | Rejected (measured) | `4:3` preset (1024×768) | `16:9` preset | `1:1` preset (1024×1024) |
|---|---|---|---|---|---|---|
| 2 | 960 (computed) | — | 2048² | fits (2×4 grid, computed) | fits (computed) | no (4096 px sheet, computed) |
| 4 | 960 (computed) | — | 2048² | fits (computed) | fits (computed) | no (computed) |
| 6 | 960 (computed) | 768² | 1024² | fits (computed) | fits (computed) | no |
| 9 | 960 (measured) | 960², 768², 1024×768, 512² ([@KakiponzuX](https://x.com/KakiponzuX/status/2118183717512306775)) | 1024², 256² (@KakiponzuX) | fits | fits (computed) | no |
| 12 | 816 (computed) | 768² | 1024² | no (computed) | fits (3×4 grid, computed) | no |
| 16 | 720 (measured) | 720² | 976×528 (sheet 3904 px wide) | no (computed) | no (computed) | no (computed) |

"Computed" follows from the rules above; we did not run it. **Safe defaults: `image_size: {"width": 768,
"height": 768}` for 2-12 frames, 720×720 or smaller for 16, or the default 4:3 preset for up to 9
frames.** `num_images` above 1 splits the same budget across all outputs (fal).

The error text names the sheet it tried, e.g. `No supported sheet fits 6 GIF frames at size
'1024x1024'. Invalid size '4096x2048'. The longest edge must be less than or equal to 3840.` Divide the
sheet by the frame size to see the grid, then shrink the frame.

## 2. Workflow: approve a still first

1. **Make or pick the still.** For a mascot or logo, one clean still on a plain or transparent
   background (`background: "transparent"`, PNG). Approve it before any GIF: when the GIF is made from
   the same still every time, the character and colours drift less
   ([@yyf940515](https://x.com/yyf940515/status/2118201631011430480): without a saved reference, faces
   and colours drift after 5-6 GIFs). 6 credits.
2. **Upload it** (`create_upload` on the MCP, or `POST /v2/files`), so you have an `https://s3.varg.ai/…`
   URL. The upload tools list PNG, JPEG and WebP for images, not GIF.
3. **Make the GIF from the still** on the edit route: the still in `files`, `output_format: "gif"`, a
   frame count and a size from the table, the motion prompt (section 3). 6-7 credits.
4. **Check the frames**, not just the preview: `magick in.gif -coalesce +append strip.png` puts them side
   by side. Look for a changing face, moving text, a boiling background and a jump from the last frame
   to the first.
5. **Fix one thing and rerun**: smaller motion, a fixed background, fewer words. Keep the rest of the
   prompt identical.
6. **Convert for the web**: `node dist/gif2web.js in.gif` (section 6).

The call (MCP):

```json
call_tool({
  "tool": "image",
  "input": {
    "model": "gpt_image_2_6",
    "prompt": "Animate the character from the reference image. Motion: Pip waves its right paw twice, then does one small hop. 9 frames. The first and last frame show the same resting pose, so the loop has no jump. Same size, position and ground line in every frame; fixed camera, no zoom. Plain white background that stays the same in every frame. Flat colours, no text.",
    "files": [{"url": "https://s3.varg.ai/files/194b94d0-58ff-4e8b-91de-4f1959d04013/file_5ed17708b8d2.png"}],
    "provider_options": {"fal": {
      "output_format": "gif",
      "frame_count": 9,
      "image_size": {"width": 768, "height": 768},
      "frame_duration_ms": 140,
      "quality": "high"
    }}
  },
  "wait": true
})
```

Over REST the same `input` goes to `POST https://api.varg.ai/v2/image` (see the `gpt-image-2-6` skill
section 6). Text only (no `files`) works the same way on the text-to-image route.

## 3. Prompt: the motion and the loop lock

OpenAI's advice: "Start with the artwork and describe the motion you want. Try a wave, a double take,
or a victory dance that loops back to the starting pose"
([@OpenAIDevs](https://x.com/OpenAIDevs/status/2118124755442151684)).

Template:

```
Animate the [character / logo / object] from the reference image.
Motion: [ONE simple action: waves twice / blinks and sways / bounces once / turns its head and back].
[N] frames.
The first and last frame show the same resting pose, so the loop has no jump.
Same size, position and ground line in every frame; fixed camera, no zoom, no camera move.
[Plain white | transparent] background that stays the same in every frame.
Flat colours, no gradients, no text.
```

The loop-lock lines come from people who measured the difference: writing "loop first/last frame
identical + lock character proportions" into the prompt made API GIFs much better for
[@freeman1266](https://x.com/freeman1266/status/2118188822752317443); @goan999999 asks for "固定人物大小和位置"
(keep the figure's size and position fixed) and "最后一帧能接回第一帧" (the last frame can join back to
the first) ([prompt](https://x.com/goan999999/status/2118178984181805490)).

Short motions people liked:

- 「まばたきして、ふわっと揺れて」 "blink and sway softly"
  ([@IHayato](https://x.com/IHayato/status/2118151619212890291))
- 「このキャラの喜怒哀楽のGIFよろ」 "GIFs of this character's joy, anger, sorrow and fun, please"
  ([@tetumemo](https://x.com/tetumemo/status/2118129204449697985)): four GIFs, one emotion each
- a wave, a double take, a victory dance (OpenAI, above)

`reasoning_effort` matters more for motion than for stills: at low complexity Flare skipped the rotation
frames of a backflip; high was smoother ([@gabrielchua](https://x.com/gabrielchua/status/2118135343354720648),
an OpenAI engineer). Use `reasoning_effort: "high"` for GIFs.

## 4. Timing, size and background

- **`frame_duration_ms`**: 20-2000, "rounded to 10 ms" (fal). Default 200 ms (measured: our 12-frame GIF
  without it played at 200 ms). Loop length = frames × duration: 9 × 200 ms = 1.8 s. 120-160 ms reads
  as lively, 200 ms as calm. A GIF's frame delay is stored in 1/100 s, so use multiples of 10 ms.
- **Frames**: 6-9 is enough for a wave or a blink. 2-8 frames all use the same eight-cell sheet, so 8
  frames take no more pixels than 2. Above 9, each frame gets smaller (section 1), and more frames do not
  help if the motion itself is choppy.
- **`background: "transparent"`** works: our sticker GIFs came back with 54-62% transparent pixels. GIF
  has 1-bit alpha, so edges are hard; on dark chats a white fringe can show. If you need soft edges,
  make a PNG sprite sheet instead and assemble it yourself (the `gpt-image-26-sprite-sheet` skill in this
  repo).
- **Colours**: a GIF frame has 256 colours, so gradients and soft edges band; flat-colour characters
  work best ([@pyy_invest](https://x.com/pyy_invest/status/2118193596306280486)).

## 5. Failure → fix

| What you see | Fix |
|---|---|
| A sentence in the frames garbles ("ON MY WAY!" broke; "LOL" and "THANKS!" held; measured) | One short word per GIF, or no text in the GIF and add the caption later |
| A still image with motion lines instead of an animation (ChatGPT, [@goan999999](https://x.com/goan999999/status/2118178981363249325)) | In the API, `output_format: "gif"` always returns frames; in ChatGPT ask for the frames first |
| Fast or complex motion is wrong: a 360 kickflip ([@justynclark](https://x.com/justynclark/status/2118189691820482677)), a backflip at low effort ([@gabrielchua](https://x.com/gabrielchua/status/2118135343354720648)) | One slow action; `reasoning_effort: "high"`; for real action use a video model |
| Choppy motion, few in-between poses ([@798145343h](https://x.com/798145343h/status/2118164732989608405); our boat and wave GIFs) | Smaller motion over the same frame count; or accept it as a sticker look |
| The background boils, clouds and feathers change every frame ([@pigeon__s](https://x.com/pigeon__s/status/2118129644037939511)) | Plain or transparent background, "stays the same in every frame" |
| Still and moving parts in one GIF break ([@AM09_21](https://x.com/AM09_21/status/2118143217434800219)) | Animate one subject; for games make each sprite separately |
| An illustration turns into a grainy stock-photo GIF ([@goaimode](https://x.com/goaimode/status/2118171944285511917)) | Attach the approved still in `files` and name the style |
| Pixel art fails ([@Angaisb_](https://x.com/Angaisb_/status/2118126997855674470)) | Flat cartoon frames, pixelate afterwards |
| A dance prompt blocked by output moderation ([@KakiponzuX](https://x.com/KakiponzuX/status/2118183717512306775)) | Reword the motion; a wave passed |
| `No supported sheet fits N GIF frames` | Smaller `image_size` or fewer frames (section 1) |
| `GIF frames exceed the total request pixel budget` | frames × frame area is over 8,294,400 px: shrink the frames |
| `WebP not created: no WebP encoder found`, or `MP4 cannot be created until FFmpeg is installed` | Install ffmpeg (with libwebp support), gif2webp, or ImageMagick 7 for the WebP; install ffmpeg for `--mp4`. The other output is still written when its tool exists |

## 6. Post-processing: dist/gif2web.js

A GIF is the biggest way to ship an animation. The converter is `dist/gif2web.js` in this skill
folder, built by Vite from `gif2web.ts` here (in the source repo:
`src/gpt-image-26-gif/gif2web.ts`, assembled to `skills/gpt-image-26-gif/dist/gif2web.js`). Run
that file. Do not reimplement the probe/convert/report steps. It is a TypeScript port of `gif2web.sh`:
no bash is needed, and the GIF header/frame delays are probed in TypeScript (no ffprobe). It writes
an animated WebP (keeps transparency and frame times) by default and, only with `--mp4`, an H.264
MP4 (the loop played N times, alpha flattened onto a colour), then prints a size report.

```bash
node dist/gif2web.js pip_wave.gif                 # -> pip_wave.webp next to it
node dist/gif2web.js lol.gif out/ --quality 70
node dist/gif2web.js lol.gif out/ --mp4 --loops 1 --bg 0x1E1E1E --crf 23
```

In a source checkout, prefix the same commands with the assembled build instead:
`node skills/gpt-image-26-gif/dist/gif2web.js ...`. If `dist/gif2web.js` is missing, run
`npm install` then `npm run build` at the repo root. After any edit to `gif2web.ts` in the source
repo, run `npm run build` at the repo root.

| Option | Does |
|---|---|
| `--mp4` | Also write `<name>.mp4`. Needs ffmpeg on PATH. Without ffmpeg the WebP is still written, the CLI reports that MP4 cannot be created until FFmpeg is installed, and the exit code stays 0 because one output succeeded. Off by default |
| `--loops N`, `--bg COLOR`, `--crf N` | MP4 loop count (default 3), flatten background (default white; any ffmpeg colour or `0xRRGGBB`) and H.264 quality (default 23, lower = better and bigger). Without `--mp4` they are ignored with a `note: ... only apply with --mp4` warning |
| `--quality Q` | WebP quality 1-100 (default 80) |
| `[out_dir]` | Positional output folder (default: next to the GIF) |

The WebP encoder is the first tool found: ffmpeg with `libwebp_anim`, then `gif2webp`, then `magick`
with WebP support. Force one with `GIF2WEB_WEBP=ffmpeg|gif2webp|magick`. If no encoder is found the
CLI prints `WebP not created: no WebP encoder found ...` and still attempts an `--mp4` request. The
exit code is 0 when at least one output was written and 1 when nothing was written (for example,
`--mp4` with neither ffmpeg nor a WebP encoder). The printed report names the tool actually used
(`via ffmpeg`, `via gif2webp`, or `via magick`), so sizes from different encoders are not directly
comparable.

Upstream `gif2web.sh` was tested 2026-11-05 on the examples below with gif2webp for the WebP,
`--loops 3`, crf 23:

| GIF | GIF size | WebP | MP4 (3 loops) |
|---|---|---|---|
| boat, 9 × 1024×768 | 885 KB | 214 KB (24%) | 415 KB (47%) |
| mascot wave, 9 × 768² | 841 KB | 266 KB (32%) | 467 KB (55%) |
| sticker LOL, 6 × 768², transparent | 433 KB | 167 KB (39%) | 288 KB (66%); 98 KB for 1 loop |

This port re-measured the same three files on 2026-12-12 with `dist/gif2web.js` (WebP via ffmpeg
`libwebp_anim`, the first encoder found on that machine, quality 80; MP4 with `--mp4 --loops 3`,
crf 23). The TypeScript probe read the same dimensions, frame counts and loop durations
(9 × 150 ms, 9 × 140 ms, 6 × 160 ms):

| GIF | GIF size | WebP | MP4 (3 loops) |
|---|---|---|---|
| boat, 9 × 1024×768 | 885 KB | 215 KB (24%) | 415 KB (47%) |
| mascot wave, 9 × 768² | 841 KB | 267 KB (32%) | 465 KB (55%) |
| sticker LOL, 6 × 768², transparent | 433 KB | 169 KB (39%) | 286 KB (66%) |

[@joseamijares](https://x.com/joseamijares/status/2118166783500980721) measured WebP at 80-91% smaller
than the GIF; upstream's came out 61-76% smaller at quality 80. Use the WebP on web pages, the MP4 for social
posts and video editors, and keep the GIF for chats and tools that only take GIF.

The model's GIFs carry a C2PA content-credentials block (checked 2026-11-05); the WebP and MP4 do not.
Keep the original if you need the provenance.

## Tested

2026-12-12, this port: `npm test` covers `--help` and bad arguments (missing input, unknown flag),
a default run that writes an animated WebP whose decoded pages match the GIF's frame size/count and
no MP4, the positional output folder with `--quality` and the warn-and-ignore note for `--loops`
without `--mp4`, an `--mp4` run when ffmpeg is present, the no-tools case (both soft-fail messages,
exit 1, nothing written), and a magick-only PATH case (WebP written, MP4 message printed, exit 0).
The converter was also re-run on 2026-12-12 on the three public example GIFs above (boat, mascot
wave, sticker LOL), downloaded from their `s3.varg.ai` links: probe dimensions/frames/durations
matched the upstream settings, and the WebP (via ffmpeg) and MP4 sizes matched the upstream gif2webp
table in section 6 within 2 KB. The port-measured table is in section 6; always note the encoder
named in a report line before comparing sizes across machines.

Generation claims in sections 1-5 (pixel budget grids and errors, the example GIFs and their
settings, frame times, costs) are **carried over from upstream, tested 2026-11-05 on varg, and were
not re-verified by this port**: the port environment had no `VARG_API_KEY` and no varg MCP
connection, so no new GIFs were generated and no oversize probes were sent. Re-probe the budget
(free failed requests) and regenerate examples before quoting those numbers as fresh measurements.
Upstream, for reference, tested on varg 2026-11-05: the grid and budget errors in section 1 (free
failed requests for 2, 4, 6, 8, 9, 12 and 16 frames), three GIFs at `quality: low` for 3 credits each
(12 × 768², 16 × 720², 9 × 960²), the default 200 ms frame time, and `gif2web.sh` on the boat, mascot
and sticker GIFs (both the gif2webp and the ImageMagick path).

## Related skills

`gpt-image-2-6` (model guide, prices), `gpt-image-sticker-pack`
(one GIF per emotion, exported for six messengers), `gpt-image-26-sprite-sheet`
(PNG sheets you slice yourself), `gpt-image-markup-edit` (fix the still before
you animate it).
Upstream: [vargHQ/skills](https://github.com/vargHQ/skills) (`gpt-image-gif`, `scripts/gif2web.sh`, MIT).
