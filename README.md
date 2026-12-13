# Game asset generation skills

A collection of agent skills for generating game assets, kept as separate
source folders under `src/` and built into one unified `skills/` folder that
skills can be installed from.

## Layout

```text
src/
  <skill-name>/                  one folder per skill; everything for that
                                 skill lives here and builds from here
    SKILL.md                     skill instructions (the build input)
    README.md                    skill's dev-facing README
    package.json                 source manifest + "skill" build descriptor
    vite.config.ts               code skills only
    <entry>.ts, helpers...       code skills only
    assets/                      files pertaining to this skill only;
                                 runtime files are copied to the output,
                                 archives listed in the descriptor
                                 "exclude" stay local
    test/                        dev-only tests, never copied to output
skills/                          committed unified build output:
                                 skills/<skill-name>/ per skill, each a
                                 self-contained installable skill folder
scripts/                         root build/test tooling
package.json                     private root orchestrator (tooling only;
                                 not itself a skill, never published)
```

There is no root-level `assets/` folder and no root `SKILL.md`: every asset
and every Markdown file a skill needs lives in its own `src/<skill>/` folder.
The only Markdown at the root is this repo-level README.

## Skills

- [`gpt-image-26-sprite-sheet`](src/gpt-image-26-sprite-sheet/README.md) —
  slice a 4×4 GPT Image sprite sheet into frames, a looping GIF, an atlas
  PNG, and a TexturePacker JSON Hash atlas for Phaser; Godot uses the same grid.
- [`gpt-image-26-gif`](src/gpt-image-26-gif/README.md) —
  turn a still or prompt into a looping GPT Image 2.6 GIF within its pixel
  budget, then convert it to an animated WebP (and MP4 with `--mp4` when
  ffmpeg is present) for the web.

## Build

Node.js 20 or newer. Install the root tooling once:

```bash
npm install
```

```bash
npm run build          # build every skill into skills/<name>/ (no version bump)
npm run build:skills   # bump each built skill's patch version, then build
npm run typecheck      # typecheck all skill sources
npm test               # build (no bump) + typecheck + run every src/*/test/
```

`skills/` is committed build output (unlike each skill's own `dist/`
intermediate under `src/<skill>/`, which stays gitignored). It is what
`skills add` installs from a fresh clone or straight from GitHub, so
rebuild it and commit it in the same change as any `src/<skill>/` edit —
CI rebuilds and fails if the committed `skills/` differs from the
sources. Rebuilding wipes and reassembles each `skills/<name>/`.

## Install a skill

Install from the unified `skills/` folder with the skills CLI — no
build needed on a fresh clone, since the built output is committed
(rebuild first only if you have just edited `src/`):

```bash
npm run build:skills

pnpm dlx skills add ./skills                               # pick from the list
pnpm dlx skills add .                                      # same, from the repo root
pnpm dlx skills add ./skills --skill gpt-image-26-sprite-sheet  # one skill, non-interactively
pnpm dlx skills add ./skills/gpt-image-26-sprite-sheet     # one skill directly
pnpm dlx skills add ./skills/gpt-image-26-sprite-sheet -g  # all projects
```

Verified: each local form above (`-l` listing) finds the built skill(s) in
`skills/` and does not surface the unbuilt sources under `src/` or the
skill-local archives as duplicates.

Then run `npm install` once inside the installed skill folder to fetch its
runtime dependencies (for the sprite-sheet skill, that is `sharp`).

Installing straight from a GitHub remote needs no build either,
because the built `skills/` output is committed:

```bash
pnpm dlx skills add maxzz/assets-gen-skills-121226                # pick from the list
pnpm dlx skills add maxzz/assets-gen-skills-121226 --skill gpt-image-26-sprite-sheet
```

## Add a skill

1. Create `src/<skill-name>/` containing its `SKILL.md` and a `package.json`.
   The manifest carries the usual fields (`name`, `version`, `description`,
   `license`, `type`, `engines`, runtime `dependencies`) plus a `skill`
   build descriptor:

   ```json
   {
     "name": "<skill-name>",
     "version": "1.0.0",
     "description": "...",
     "license": "MIT",
     "type": "module",
     "engines": { "node": ">=20" },
     "skill": {
       "entry": "index.ts",
       "viteConfig": "vite.config.ts",
       "builtFile": "dist/index.js",
       "copy": [],
       "exclude": ["assets/original", "assets/docs"]
     }
   }
   ```

2. Code skills add their entry `.ts` files (at the skill folder root), a
   `vite.config.ts`, and tests under `test/`. Prompt-only skills omit
   `entry`/`viteConfig`/`builtFile` — the builder then only copies
   `SKILL.md`, `LICENSE`, and `assets/`.
3. Skill-specific files go in `assets/` inside the skill folder; runtime
   files are copied to the output, archives are listed in `exclude`.
4. Run `npm run build:skills` — the skill appears at `skills/<skill-name>/`
   with no root changes needed.

## License

MIT. See [LICENSE](LICENSE).
