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
skills/                          gitignored unified build output:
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
  PNG, and a TexturePacker JSON atlas for Phaser; Godot uses the same grid.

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

`skills/` is gitignored build output, like each skill's own `dist/`
intermediate. Rebuilding wipes and reassembles each `skills/<name>/`.

## Install a skill

Build first, then install from the unified `skills/` folder with the
skills CLI:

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

Installing straight from a GitHub remote (`pnpm dlx skills add <owner>/<repo>`)
needs the built `skills/` output committed to the repo; until that decision
is made, `skills/` stays gitignored and local builds are the install source.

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
