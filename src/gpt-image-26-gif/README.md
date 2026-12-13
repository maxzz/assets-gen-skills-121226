# Looping GIFs from GPT Image 2.6, converted for the web

A still, mascot, logo or prompt becomes a looping GPT Image 2.6 GIF sized to the frame budget
(pixel budget, approve-a-still workflow, loop-lock prompts — see [SKILL.md](./SKILL.md)), then the
converter turns that GIF into an animated WebP and, with `--mp4`, an H.264 MP4.

The converter is a TypeScript port of the MIT-licensed `gif2web.sh` from
[vargHQ/skills](https://github.com/vargHQ/skills) (`gpt-image-gif`). It does not need bash:
the GIF is probed in TypeScript (header and frame delays), and conversion spawns the same system
tools as the shell script — ffmpeg/gif2webp/magick for the WebP, ffmpeg for the opt-in MP4.

## Build

This skill lives in `src/gpt-image-26-gif/` inside a multi-skill repo whose root orchestrator builds every skill into the unified `skills/` folder. Run build commands from the repo root (two folders up from this README). Node.js 20 or newer.

```bash
npm install    # repo root, once: shared build/test tooling
npm run build  # Vite-builds this skill, assembles skills/gpt-image-26-gif/
npm test       # build (no bump) + typecheck + this skill's tests in test/
```

After you edit `gif2web.ts` (or anything under `gif2web/`) in this folder, run `npm run build` from the repo root. The Vite intermediate lands in this folder's `dist/`; the assembled, runnable copy is `skills/gpt-image-26-gif/dist/gif2web.js`.

### Build an installable skill folder

```bash
npm run build:skills   # repo root: bump patch versions, then build
pnpm dlx skills add ./skills/gpt-image-26-gif
```

`build:skills` first bumps the patch version (`scripts/bump-version.mjs` — updates this folder's `package.json`, with no git commit or tag; plain `npm run build` never bumps), then `scripts/build-skills.mjs` assembles `skills/gpt-image-26-gif/` — `SKILL.md` (version-synced from this folder's copy), the built `dist/gif2web.js`, `LICENSE` (copied from the repo root), and a minimal `package.json` with **no runtime dependencies** (the installed folder runs as-is). `test/` and the local archive in `assets/original/` are excluded from the output. Anyone can install that folder with the skills CLI (`pnpm dlx skills add ...`, or `npx skills add ...`; add `-g` for all projects). `skills/` is committed build output (unlike each skill's `dist/` intermediate), so the folder installs as-is from a fresh clone or straight from GitHub — rebuild and commit it together with any source change here (CI fails if it drifts).

| Path | Role |
|---|---|
| `gif2web.ts`, `gif2web/` (this folder) | Converter source |
| `dist/gif2web.js` (this folder) | Vite intermediate. Not committed. |
| `skills/gpt-image-26-gif/dist/gif2web.js` (repo root) | Assembled build. This is what you run from a source checkout. |
| `SKILL.md` (this folder) | Instructions for an agent that generates the GIF and then converts it |
| `test/cli.test.mjs` (this folder) | Converter tests |
| `assets/original/` (this folder) | Local archive: upstream shell skill, byte-preserved. Never installed. |

System tools (not npm dependencies): an animated-WebP encoder — ffmpeg with `libwebp_anim`,
`gif2webp`, or ImageMagick 7 `magick` with WebP support — and, only for `--mp4`, ffmpeg.
Force the WebP encoder with `GIF2WEB_WEBP=ffmpeg|gif2webp|magick`.

## Convert a GIF

From an installed skill folder:

```bash
node dist/gif2web.js pip_wave.gif                 # animated WebP next to the GIF
node dist/gif2web.js lol.gif out/ --quality 70
node dist/gif2web.js lol.gif out/ --mp4 --loops 1 --bg 0x1E1E1E --crf 23
```

From a source checkout, prefix the same commands with the assembled build instead: `node skills/gpt-image-26-gif/dist/gif2web.js ...`.

| Option | Does |
|---|---|
| `--mp4` | Also write `<name>.mp4` (needs ffmpeg; see below). Off by default |
| `--loops N` | MP4 loop count (default 3). Ignored with a warning without `--mp4` |
| `--bg COLOR` | Background the MP4's alpha is flattened onto (default white; any ffmpeg colour or `0xRRGGBB`) |
| `--quality Q` | WebP quality 1-100 (default 80) |
| `--crf N` | MP4 H.264 quality (default 23; lower = better and bigger) |
| `[out_dir]` | Positional output folder (default: next to the GIF) |

Output next to the GIF (or in `out_dir`): `<name>.webp` always (when an encoder is found),
`<name>.mp4` only with `--mp4` and ffmpeg present. The CLI prints one report line per output with
size and percentage of the GIF, naming the WebP tool actually used.

Failure behaviour: `--mp4` without ffmpeg prints that MP4 cannot be created until FFmpeg is
installed, still writes the WebP, and exits 0. No WebP encoder prints the same style of message
and still attempts a requested MP4. The exit code is 1 only when nothing was written.

## Repository

This skill is one folder (`src/gpt-image-26-gif/`) in a multi-skill repo: skill sources live under `src/<skill>/`, built outputs under `skills/<skill>/`. See the repo-root [`README.md`](../../README.md) for the layout, builds, and install commands. GitHub Actions runs `npm test` on push and pull request (repo-root `.github/workflows/ci.yml`); clone, run `npm install` at the root, then `npm run build`.

## License

MIT. See the repo-root [LICENSE](../../LICENSE) (copied into the built skill). The original skill and `gif2web.sh` are copyright vargHQ.
