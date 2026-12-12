# Game sprite sheets for Phaser and Godot

A 4×4 GPT Image sprite sheet becomes frames, a looping GIF, an atlas PNG, and a [TexturePacker JSON Hash](https://www.codeandweb.com/texturepacker/documentation/texture-atlas-formats#json-hash) file that Phaser's `load.atlas` reads. Godot uses the same atlas grid.

<p><img src="https://s3.varg.ai/files/194b94d0-58ff-4e8b-91de-4f1959d04013/file_1dadec5fbb07.webp" alt="A 4x4 sprite sheet of a cartoon knight beside the sliced run cycle." width="480"></p>

The sheet spec is the one @SSSS_CRYPTOMAN published for GPT Image (translated in [SKILL.md](./SKILL.md)). The slicer is a TypeScript port of the MIT-licensed `slice.sh` from [vargHQ/skills](https://github.com/vargHQ/skills) (`gpt-image-26-sprite-sheet`). It does not need bash or ImageMagick.

## Build

This skill lives in `src/gpt-image-26-sprite-sheet/` inside a multi-skill repo whose root orchestrator builds every skill into the unified `skills/` folder. Run build commands from the repo root (two folders up from this README). Node.js 20 or newer.

```bash
npm install    # repo root, once: shared build/test tooling
npm run build  # Vite-builds this skill, assembles skills/gpt-image-26-sprite-sheet/
npm test       # build (no bump) + typecheck + this skill's tests in test/
```

After you edit `slice.ts` (or anything under `slice/`) in this folder, run `npm run build` from the repo root. The Vite intermediate lands in this folder's `dist/`; the assembled, runnable copy is `skills/gpt-image-26-sprite-sheet/dist/slice.js`.

### Build an installable skill folder

```bash
npm run build:skills   # repo root: bump patch versions, then build
pnpm dlx skills add ./skills/gpt-image-26-sprite-sheet
```

`build:skills` first bumps the patch version (`scripts/bump-version.mjs` — updates this folder's `package.json`, with no git commit or tag; plain `npm run build` never bumps), then `scripts/build-skills.mjs` assembles `skills/gpt-image-26-sprite-sheet/` — `SKILL.md` (version-synced from this folder's copy), the built `dist/slice.js`, `LICENSE` (copied from the repo root), and a minimal `package.json` with the `sharp` runtime dependency. `test/` and the local archives in `assets/original/` and `assets/docs/` are excluded from the output. Anyone can install that folder with the skills CLI (`pnpm dlx skills add ...`, or `npx skills add ...`; add `-g` for all projects), then run `npm install` once inside the installed skill folder to fetch `sharp`. `skills/` is committed build output (unlike each skill's `dist/` intermediate), so the folder installs as-is from a fresh clone or straight from GitHub — rebuild and commit it together with any source change here (CI fails if it drifts).

| Path | Role |
|---|---|
| `slice.ts`, `slice/` (this folder) | Slicer source |
| `dist/slice.js` (this folder) | Vite intermediate. Not committed. |
| `skills/gpt-image-26-sprite-sheet/dist/slice.js` (repo root) | Assembled build. This is what you run from a source checkout. |
| `SKILL.md` (this folder) | Instructions for an agent that generates the sheet and then slices it |
| `test/cli.test.mjs` (this folder) | Slicer tests |
| `assets/original/`, `assets/docs/` (this folder) | Local archives: upstream snapshot and session notes. Never installed. |

Runtime dependency: [`sharp`](https://sharp.pixelplumbing.com/). [`gifenc`](https://github.com/mattdesl/gifenc) is bundled into `dist/slice.js`.

## Slice a sheet

From an installed skill folder:

```bash
node dist/slice.js knight_run.png 4 4
node dist/slice.js knight_run.png 4 4 --key white --align
node dist/slice.js knight_run.png 4 4 --frames 14 --fps 10
node dist/slice.js run.gif 9 1 --name run
```

From a source checkout, prefix the same commands with the assembled build instead: `node skills/gpt-image-26-sprite-sheet/dist/slice.js ...`.

| Option | Does |
|---|---|
| `--key COLOR` | Makes that background colour transparent (`white`, `#rrggbb`). Tolerance is `--fuzz` (default 8%). |
| `--align` | Moves each frame so the lowest drawn pixel sits on the median ground line. |
| `--center` | With `--align`, also centres each frame on the median horizontal centre. |
| `--fps N` | GIF speed and `meta.frameRate` (default 12). |
| `--frames N` | The first N cells, left to right, top to bottom. |
| `--name`, `--out` | File prefix and output folder. |

Output folder (default: next to the sheet, named `<name>_sprites`):

```text
frames/NAME_00.png …
NAME.gif
NAME_atlas.png
NAME.json
```

Use `--align` for idle, walk, and attack cycles. Leave it off for runs and jumps that include airborne frames: a frame in the air is pulled down onto the ground line.

A multi-page GIF is laid out left to right, one page per cell, and then sliced. Pass the page count as the column count and `1` as the row count.

## Use the atlas

Phaser 3:

```js
this.load.atlas('knight', 'knight_run_atlas.png', 'knight_run.json');
this.anims.create({
  key: 'run',
  frames: this.anims.generateFrameNames('knight', { prefix: 'knight_run_', start: 0, end: 15, zeroPad: 2 }),
  frameRate: 12,
  repeat: -1
});
this.add.sprite(400, 300, 'knight').play('run');
```

Godot 4 does not read the JSON. On an AnimatedSprite2D, use "Add frames from sprite sheet" on `NAME_atlas.png` and set Horizontal and Vertical from `meta.grid` (4 and 4).

## Repository

This skill is one folder (`src/gpt-image-26-sprite-sheet/`) in a multi-skill repo: skill sources live under `src/<skill>/`, built outputs under `skills/<skill>/`. See the repo-root [`README.md`](../../README.md) for the layout, builds, and install commands. GitHub Actions runs `npm test` on push and pull request (repo-root `.github/workflows/ci.yml`); clone, run `npm install` at the root, then `npm run build`.

## License

MIT. See the repo-root [LICENSE](../../LICENSE) (copied into the built skill). The original skill and `slice.sh` are copyright vargHQ. The 4×4 prompt is credited to [@SSSS_CRYPTOMAN](https://x.com/SSSS_CRYPTOMAN/status/2097797456117539136).
