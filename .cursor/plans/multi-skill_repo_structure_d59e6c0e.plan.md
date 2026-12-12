---
name: Multi-Skill Repo Structure
overview: Compare three layouts for turning this single-skill repo into a multi-skill repo whose per-skill source folders under src/ (each with its own assets/ and test/) build into one unified, gitignored output folder skills/ installable via `pnpm dlx skills add`, then migrate the one existing skill (`gpt-image-26-sprite-sheet`) as the first drop-in instance. No root-level assets/ folder and no root SKILL.md remain. No npm registry publishing, per your choice.
todos:
  - id: move-skill-folder
    content: Move skill sources incl. SKILL.md/README into src/gpt-image-26-sprite-sheet/ (code at skill root, test/ subfolder); distribute root assets/ into src/<skill>/assets/{original,docs}/ and remove root assets/; new repo-level root README
    status: completed
  - id: split-manifests
    content: Create src/<skill>/package.json (v1.0.5 + skill descriptor incl. assets exclude list, sharp runtime dep); slim root package.json to private orchestrator; regen lockfile
    status: completed
  - id: generalize-scripts
    content: Generalize bump-version.mjs per skill; replace build-skill.mjs with build-skills.mjs discovering src/* (SKILL.md read from skill folder) into skills/<name>/; rewire root build/test scripts
    status: completed
  - id: rewire-config
    content: Update tsconfig include, .gitignore (/skills/ build output), per-skill vite config entry; confirm CI unchanged
    status: completed
  - id: update-docs
    content: Update root + skill README/SKILL.md paths and add-a-skill recipe (all Markdown in skill folders, no root assets/)
    status: completed
  - id: verify-e2e
    content: Typecheck, test, build:skills (bump to 1.0.6), standalone smoke test, skills add -l discovery checks, no root assets/ or root SKILL.md remains
    status: completed
isProject: false
---

# Multi-Skill Repository Structure: Options and Migration Plan

## Context: how the repo works today

- The repo root **is** the single skill: [package.json](package.json) is named `gpt-image-26-sprite-sheet` v1.0.5 with `bin: slice-sprite-sheet -> ./dist/slice.js`, and [SKILL.md](SKILL.md), [src/slice.ts](src/slice.ts) (+ [src/slice/](src/slice/1-options.ts) helper modules), [vite.config.ts](vite.config.ts), and [test/cli.test.mjs](test/cli.test.mjs) all sit at the top level (code under the root `src/`).
- Build chain: Vite builds `src/slice.ts` to `dist/slice.js` (gifenc bundled, `sharp` external), then [scripts/build-skill.mjs](scripts/build-skill.mjs) assembles `skill-dist/gpt-image-26-sprite-sheet/` (gitignored) containing `SKILL.md` (version-synced by regex), `LICENSE`, `dist/slice.js`, and a generated minimal `package.json` carrying only the `sharp` runtime dependency. [scripts/bump-version.mjs](scripts/bump-version.mjs) patch-bumps the root version before each `build:skill`.
- Install path today: `pnpm dlx skills add ./skill-dist/gpt-image-26-sprite-sheet`, then `npm install` inside the installed folder fetches `sharp`. This works and must keep working.
- The root [assets/original/gpt-image-sprite-sheet/](assets/original/gpt-image-sprite-sheet/SKILL.md) (upstream shell-version snapshot) and [assets/docs/](assets/docs/2026.12.09.26,%201,%20build_skill.md) (session notes) are archives pertaining to this one skill, not repo-wide content. The migration below distributes them into that skill's own `src/<skill>/assets/` folder (byte-preserved, excluded from build output) and deletes the root `assets/` folder.
- Decisions already made: local `skills add` only (no npm publish); start with only the sprite-sheet skill, designed drop-in for future code (TypeScript/Vite) and prompt-only (SKILL.md only) skills; **all skill sources live under `src/<skill>/`, each skill folder may carry its own `assets/` and `test/` subfolders, all Markdown needed to build a skill (`SKILL.md`, skill `README.md`) lives in that skill's folder and is read from there, there is no root-level `assets/` folder and no root `SKILL.md` after migration (the root `README.md` is repo-level documentation only), and all build outputs go to the unified `skills/<skill>/` folder**.

## Options considered

### Option 1 (Recommended): Per-skill sources under `src/<skill>/` + thin root builder -> unified `skills/`

Each skill is a self-contained source folder under `src/`; a generalized Node builder discovers all of them, builds the code-based ones, and assembles every skill into the single unified output folder `skills/`. The root `package.json` becomes a private orchestrator (tooling deps + scripts only, no `bin`, no publishable `files`).

```text
package.json                      (private root orchestrator: vite/typescript/sharp/gifenc for build+test)
tsconfig.json                     (include: src/**/*.ts — covers skill code and per-skill vite configs)
scripts/build-skills.mjs          (discovers src/*, builds from each skill folder, assembles skills/<name>/)
scripts/bump-version.mjs          (generalized: bumps one skill's package.json)
src/
  gpt-image-26-sprite-sheet/      (source for one skill — all of its files live here)
    package.json                  (source manifest + build descriptor, see below)
    SKILL.md                      (build input, read from here; no root SKILL.md)
    README.md                     (skill's dev-facing README, not copied to output by default)
    vite.config.ts
    slice.ts                      (entry point, formerly src/slice.ts at root)
    slice/*.ts                    (helper modules, formerly src/slice/*.ts)
    assets/                       (runtime files, copied to output; see contract below)
      original/                   (local archive moved from root assets/, never copied)
      docs/                       (local session notes moved from root assets/, never copied)
    test/cli.test.mjs             (dev only; never copied to output)
    dist/                         (gitignored Vite intermediate, as today)
skills/                           (gitignored unified build output, one subfolder per skill)
  gpt-image-26-sprite-sheet/
    SKILL.md  LICENSE  package.json  dist/slice.js
    assets/                       (runtime assets only — archives excluded)
README.md                         (repo-level only: layout, build/install, add-a-skill recipe)
LICENSE                           (repo license, copied into every built skill)
```

There is no root `assets/` folder and no root `SKILL.md`: every asset and every Markdown file a skill needs sits inside `src/<skill>/` and is used from there during the build. The only root Markdown is the repo-level `README.md`, which documents the repository itself rather than any one skill.

Per-skill `assets/` vs `test/` contract: `assets/` holds files pertaining to that specific skill — runtime files the installed skill needs (images, reference files, raw scripts) are copied to `skills/<name>/assets/`, while skill-local archives (the moved `assets/original/` snapshot and `assets/docs/` session notes) stay in `src/<skill>/assets/` but are excluded from the output via the descriptor's `exclude` list; `test/` holds dev-only tests and fixtures and never reaches the output. Both folders are optional and conventional — the builder copies `assets/` if present (minus exclusions) with no further descriptor entry required, so a prompt-only skill can ship runtime assets with zero build configuration.

The per-skill descriptor lives in the skill's own `package.json`, reusing standard fields the output manifest already needs, plus one optional `skill` object for build specifics npm does not define:

```json
{
  "name": "gpt-image-26-sprite-sheet",
  "version": "1.0.5",
  "description": "Slice a game sprite sheet ...",
  "license": "MIT",
  "type": "module",
  "engines": { "node": ">=20" },
  "bin": { "slice-sprite-sheet": "./dist/slice.js" },
  "dependencies": { "sharp": "^0.35.6" },
  "skill": {
    "entry": "slice.ts",
    "viteConfig": "vite.config.ts",
    "builtFile": "dist/slice.js",
    "copy": [],
    "exclude": ["assets/original", "assets/docs"]
  }
}
```

A prompt-only skill simply omits `entry`/`viteConfig`/`builtFile`; the builder then only copies `SKILL.md`, `LICENSE`, `assets/` (minus `exclude` paths, if present), and its `copy` paths. Adding a skill = adding a folder under `src/`; no root file changes.

- Pros:
  - Minimal evolution of what already works: the current assemble step (copy SKILL.md with version sync, LICENSE, built file, generated minimal manifest) generalizes directly from one hardcoded skill to a discovered list.
  - True isolation per skill: own Vite config, entry name, externals, `assets/`, `test/`, archives, and version; one skill's build settings cannot break another's. Skill-specific assets and Markdown can never collide with another skill's or with root infra.
  - Drop-in for both kinds of future skills (TS/Vite code skills and prompt-only skills) with zero root edits; per-skill `assets/` and `test/` are conventions every new skill gets for free.
  - No new tooling concepts: plain Node scripts + the existing Vite/TypeScript setup; no workspace/lockfile semantics to learn or debug. The root `src/` folder also finally matches its name — it contains only skill sources, no loose files.
  - Each `skills/<name>/` is identical in shape to today's proven `skill-dist/<name>/`, so the install flow is unchanged.
- Cons:
  - Dependencies are not deduplicated by design: root holds build/test deps once (Vite, TypeScript, `sharp`, `gifenc` resolve upward from skill folders during development), and each built skill re-declares its own runtime deps for standalone install. Two skills needing `sharp` declare it twice (installed copies are independent anyway).
  - The builder is custom code that must stay correct (discovery, `assets/`/`test/`/exclude handling, manifest generation); it replaces npm's built-in packaging machinery.
  - Per-skill versions bump via the custom script rather than a package manager command.

### Option 2: npm Workspaces monorepo (each skill a workspace package)

Root `package.json` declares `"workspaces": ["src/*"]` (plus `pnpm-workspace.yaml` if pnpm is standardized); each `src/<name>/package.json` is a real workspace package, installed hoisted at the root. The same assembler still produces `skills/<name>/` with workspace fields stripped.

- Pros:
  - One root `npm install` installs everything with deduplication; shared deps (`sharp`, Vite) exist once.
  - Independent per-skill versions are native (`npm version` per workspace); each skill is publish-ready later if the no-publish decision ever changes.
  - Standard monorepo expectations; contributors familiar with workspaces need no custom discovery logic for installs.
- Cons:
  - Heaviest option for a repo with exactly one skill today: workspace semantics (hoisting, lockfile entries per package, `prepare` pitfalls) for no current benefit.
  - Prompt-only skills fit awkwardly: they must still be valid packages with manifests, scripts, and lockfile entries even though nothing builds.
  - Generated output manifests must be scrubbed of workspace-only fields, and a stray `skills add` pointed at a source folder would copy a workspace package under `src/<name>/` that references the root — the assembled `skills/<name>/` step remains mandatory anyway, so workspaces buy less than they appear to.
  - The repo currently mixes `package-lock.json` with `pnpm run` scripts; workspaces force settling the npm-vs-pnpm question first.

### Option 3: Single root package + one shared Vite build (skills as content subfolders)

Keep one root `package.json`/`vite.config.ts`/`tsconfig.json`; skills live at `src/<name>/SKILL.md` + sources, and a single multi-entry Vite config (rollup inputs keyed by skill) emits into `skills/<name>/dist/`. A copy step adds each `SKILL.md` and generated manifest.

- Pros:
  - One Vite and one TypeScript config to maintain; shared helper code between skills is trivial (one module graph).
  - Single build invocation builds literally everything atomically.
- Cons:
  - Coupling: every new skill edits the root Vite config, root `tsconfig.json`, and likely root `package.json`; skills with different entry names, externals, or banner needs fight over one config.
  - Multi-entry SSR builds complicate output naming (today's config hardcodes `entryFileNames: 'slice.js'` and the shebang banner for a single CLI).
  - Prompt-only skills bypass Vite entirely, so the "one build" still needs the same copy/manifest special-casing as Option 1 — shared-config simplicity is partly illusory.
  - Per-skill versions have no home: one root version for all skills, or the descriptor problem from Option 1 returns through the back door.

### Recommendation

**Option 1**, with your layout: sources under `src/<skill>/` (each with optional `assets/` and `test/`; no root `assets/` folder, no root `SKILL.md`), outputs unified under `skills/<skill>/`. It is the only option that matches all constraints you set — one skill today, drop-in for unknown future skills, local `skills add` distribution, sources in `src/`, builds in `skills/` — without paying for machinery (workspaces, publishable packages) that the constraints rule out. It also reuses the current, already-verified assembler logic almost verbatim, generalized from "the skill" to "every folder under `src/`".

```mermaid
flowchart LR
    srcSkills["src/<name>/ source folders"] --> builder["scripts/build-skills.mjs"]
    builder --> skillsOut["skills/<name>/ unified build output"]
    skillsOut --> skillsAdd["pnpm dlx skills add ./skills/<name>"]
    skillsAdd --> installed["installed skill folder + npm install for runtime deps"]
```

### Container `skills/` vs skill folders at the repo root, and installing directly from the repo

Yes, the single `skills/` container for built skills makes sense — and it is also what enables installing directly from the repository. Spreading built skill folders across the repo root would work against that goal:

- The skills CLI discovers skills in a GitHub repo at `skills/<name>/SKILL.md` (a root-level `SKILL.md` is only the single-skill-repo convention). Per-skill folders scattered at the root are not a discovery location, so `skills add <owner>/<repo>` would find nothing there, whereas the container layout is found with no path suffix at all.
- Sources under `src/<name>/SKILL.md` stay outside the CLI's discovery roots (repo root + `skills/`), so unbuilt sources are never mistaken for installable skills. The container also avoids root clutter and name collisions as skills multiply (a future skill folder can never clash with root `src/`, `scripts/`, or `test/`), and needs exactly one gitignore entry.
- Root-level folders would only save one path segment (`./skills/<name>` vs `./<name>`) — trivial, and not even needed: once the CLI scans the container it lists the skills and lets the user pick, or a `--skill <name>` filter selects one non-interactively (exact flag verified in step 7).
- Installing directly from the repo then has three forms, in order of convenience:
  - From GitHub, after pushing: `pnpm dlx skills add <owner>/<repo>` — no folder path needed. This requires the built `skills/` output to be **committed**, because a fresh clone otherwise contains only `src/` sources with no built `dist/`. Committing artifacts costs diff noise and stale-build risk (today just one bundled `dist/slice.js` per code skill), so the default stays gitignored for now; flip this only if zero-build GitHub installs become a hard requirement — an explicit decision, not a side effect.
  - Locally, after `npm run build:skills`: `pnpm dlx skills add ./skills` — one container path, CLI prompts/lists the skills. This is the day-to-day form under the gitignored-output default.
  - Fallback, proven today: `pnpm dlx skills add ./skills/<name>` — deterministic single-skill install for scripts and docs.
- Recommendation: keep the `skills/` container and gitignored output; document the parent form as primary once step 7 verifies discovery, with the per-skill path as fallback. Revisit committing `skills/` only together with the first GitHub publish.

## Migration steps (Option 1)

1. **Move the sprite-sheet skill under `src/gpt-image-26-sprite-sheet/`, flattening its code to the skill root, and distribute the root `assets/` into the skill.** New home for each current file:
   - [SKILL.md](SKILL.md) -> `src/gpt-image-26-sprite-sheet/SKILL.md` (build input, read from the skill folder; no root `SKILL.md` remains)
   - [src/slice.ts](src/slice.ts) -> `src/gpt-image-26-sprite-sheet/slice.ts`, and the [src/slice/](src/slice/1-options.ts) helper modules -> `src/gpt-image-26-sprite-sheet/slice/*.ts` (imports are relative, so they keep working unchanged)
   - [vite.config.ts](vite.config.ts) -> `src/gpt-image-26-sprite-sheet/vite.config.ts`, with its SSR entry changed from `src/slice.ts` to `slice.ts` and header-comment paths updated
   - [test/cli.test.mjs](test/cli.test.mjs) -> `src/gpt-image-26-sprite-sheet/test/cli.test.mjs`; its `root` now resolves to the skill folder, so `dist/slice.js` correctly means the per-skill Vite intermediate with no logic change
   - [README.md](README.md) -> `src/gpt-image-26-sprite-sheet/README.md` as the skill's dev-facing README (build/install paths updated); write a new repo-level root `README.md` (layout, build/install, add-a-skill recipe) — it documents the repo, not any one skill
   - [assets/original/gpt-image-sprite-sheet/](assets/original/gpt-image-sprite-sheet/SKILL.md) -> `src/gpt-image-26-sprite-sheet/assets/original/gpt-image-sprite-sheet/`, moved byte-for-byte untouched (the old `gpt-image-sprite-sheet` name inside is preserved; the standing rule that rename sweeps never touch the original snapshot now applies to this new path)
   - [assets/docs/](assets/docs/2026.12.09.26,%201,%20build_skill.md) (all five session notes) -> `src/gpt-image-26-sprite-sheet/assets/docs/`
   Then delete the emptied root `assets/` folder — no root-level `assets/` remains. Keep the single root [LICENSE](LICENSE) in place; the builder copies it into every built skill (a skill-local `LICENSE` inside `src/<skill>/` overrides later if a future skill differs). The moved archives sit in the skill's `assets/` alongside any future runtime assets, but are excluded from build output via the descriptor `exclude` list (step 2, enforced in step 4) — they are skill-local history, not installed content.
2. **Split the manifests.** Create `src/gpt-image-26-sprite-sheet/package.json` from the current root manifest: keep `name` (v1.0.5 carried over, no reset), `description`, `license`, `type`, `engines`, `bin`, and runtime `dependencies` (`sharp` only, as today), and add the `skill` descriptor shown above, including `"exclude": ["assets/original", "assets/docs"]` for the moved archives. Slim the root [package.json](package.json) to a private orchestrator: `private: true`, repo name, no `bin`/`files`, dev tooling (`vite`, `typescript`, `@types/node`) plus `sharp`/`gifenc` declared at root so builds and tests resolve them by walking up from skill folders. Drop the root `prepare` script (installing the repo no longer silently builds). Regenerate [package-lock.json](package-lock.json) with one `npm install`.
3. **Generalize the version bump.** Extend [scripts/bump-version.mjs](scripts/bump-version.mjs) to accept a skill name/path argument and patch that skill's `package.json` under `src/<name>/` (single JSON rewrite, no lockfile entry exists per skill without workspaces). Preserve today's semantics: bump runs before assembly only on the explicit skill-build command, never on plain build/test.
4. **Replace the assembler.** Rewrite [scripts/build-skill.mjs](scripts/build-skill.mjs) as [scripts/build-skills.mjs](scripts/build-skills.mjs): discover `src/*/package.json` folders that contain `SKILL.md` (sorted; optional name filter argument for a single skill) — the builder's only `SKILL.md` input is `src/<name>/SKILL.md`, there is no root one; per skill, wipe `skills/<name>/`, run its Vite build in its folder when a `viteConfig`/`entry` is declared (intermediate output stays at `src/<name>/dist/`), copy `SKILL.md` from the skill folder with the existing frontmatter-version sync, copy `LICENSE` (skill-local else root), copy `builtFile` into `skills/<name>/dist/`, copy `assets/` if present to `skills/<name>/assets/` skipping descriptor `exclude` paths, copy any extra descriptor `copy` paths, and write the generated minimal manifest using the same field pick-list as today's lines 44-56 (with `files` derived from what was actually copied). `test/` and excluded archive subtrees are never copied. Print one `pnpm dlx skills add ./skills/<name>` line per built skill. Root scripts become: `build` (assemble all, no bump), `build:skills` (bump built skills, then assemble — the successor to today's `build:skill`), `typecheck`, and `test` (build without bump, typecheck, then run every `src/*/test/*.test.mjs` via a small Node loop in the builder/test script rather than shell globs, for Windows/PowerShell safety).
5. **Rewire shared config.** Update [tsconfig.json](tsconfig.json) `include` to `src/**/*.ts` (this already covers per-skill Vite configs at `src/*/vite.config.ts`; one root typecheck for all skills until a second TS skill justifies per-skill configs). Update [.gitignore](.gitignore): replace `skill-dist/` with an anchored `/skills/` entry (the unified build output), keep `dist/` (now per-skill intermediates under `src/<skill>/dist/`) and `node_modules/`. [.github/workflows/ci.yml](.github/workflows/ci.yml) needs no change if root `npm test` orchestrates everything.
6. **Update docs.** New root `README.md` (repo-level only): layout diagram (`src/<skill>/` sources — each skill's `SKILL.md`, code, optional `assets/`/`test/`, archives inside its own `assets/` — with `skills/<skill>/` outputs; no root `assets/` folder, no root `SKILL.md`), `npm install` once at root, `npm run build:skills`, the install forms from the container-folder section above (local `skills add ./skills` after a build as primary, per-skill `./skills/<name>` as fallback, GitHub-repo form only if `skills/` artifacts are committed), and the add-a-skill recipe (new `src/<name>/` folder containing its `SKILL.md` + `package.json` descriptor; TS skills add `vite.config.ts`, entry `.ts` files, and `test/`; any skill-specific files — runtime assets or local archives — go in that skill's own `assets/`, archives listed in the descriptor `exclude`). In the moved skill README and `SKILL.md`, fix only path/command references (`skill-dist/` -> `skills/`, `src/slice.ts` -> `src/gpt-image-26-sprite-sheet/slice.ts` where the source repo is meant, `assets/original/` and `assets/docs/` root paths -> `src/gpt-image-26-sprite-sheet/assets/...`, `npm run build` meaning root build-all); the "run `npm install` in this skill's folder" installed-skill instructions stay as they are.
7. **Verify end to end.** (a) `npm run typecheck` and `npm test` pass (existing 4 tests, now from `src/gpt-image-26-sprite-sheet/test/`). (b) `npm run build:skills` bumps the skill to 1.0.6 and produces `skills/gpt-image-26-sprite-sheet/`; inspect that `SKILL.md` frontmatter version, generated `package.json`, and `dist/slice.js` shebang all match today's output shape, that no `test/` content and no excluded `assets/original/` or `assets/docs/` archive content leaked into the output, and that no root `assets/` folder and no root `SKILL.md` remain. (c) Standalone smoke test: copy the built folder to a temp dir, `npm install` there, and slice a generated sheet with its own `dist/slice.js`. (d) Verify CLI discovery for each install form with `-l`: `skills add ./skills/gpt-image-26-sprite-sheet -l` (proven path, fallback), `skills add ./skills -l` (container parent — confirm it lists the built skill, picks it interactively, and check whether `--skill <name>` selects it non-interactively), and `skills add . -l` at the repo root (confirm it does not also surface the unbuilt source at `src/gpt-image-26-sprite-sheet/SKILL.md` or the archive at `src/gpt-image-26-sprite-sheet/assets/original/.../SKILL.md` as duplicates). Document the container form as primary if it passes, per-skill path otherwise. The GitHub form (`skills add <owner>/<repo>`) is only claimed in docs if `skills/` artifacts are committed, per the container decision above.

## Out of scope

- Publishing any package to the npm registry, and adopting npm/pnpm workspaces (Option 2 remains available later; nothing in Option 1 blocks it).
- Migrating the other referenced skills (`gpt-image-gif`, `gpt-image-sticker-pack`, `gpt-image-2-6`, `gpt-image-markup-edit`, `varg-character-design`) — they become future drop-in folders under `src/`, each with its own `assets/`/`test/` as needed, with outputs under `skills/`.
- Any change to slicer behavior, `SKILL.md` content beyond paths/versions, or the contents of the moved archives (`src/<skill>/assets/original/`, `src/<skill>/assets/docs/`) beyond relocating them from the root `assets/` folder into the owning skill.
