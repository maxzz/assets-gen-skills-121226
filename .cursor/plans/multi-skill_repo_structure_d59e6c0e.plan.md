---
name: Multi-Skill Repo Structure
overview: Compare three layouts for turning this single-skill repo into a multi-skill repo whose per-skill source folders build into one unified, gitignored output folder installable via `pnpm dlx skills add`, then migrate the one existing skill (`gpt-image-26-sprite-sheet`) as the first drop-in instance. No npm registry publishing, per your choice.
todos:
  - id: move-skill-folder
    content: Move SKILL.md, src/, vite.config.ts, test/, README into skills/gpt-image-26-sprite-sheet/; new root README; assets/ untouched
    status: pending
  - id: split-manifests
    content: Create per-skill package.json (v1.0.5 + skill descriptor, sharp runtime dep); slim root package.json to private orchestrator; regen lockfile
    status: pending
  - id: generalize-scripts
    content: Generalize bump-version.mjs per skill; replace build-skill.mjs with build-skills.mjs discovering skills/* into dist-skills/<name>/; rewire root build/test scripts
    status: pending
  - id: rewire-config
    content: Update tsconfig include, .gitignore (dist-skills/), vite config comments; confirm CI unchanged
    status: pending
  - id: update-docs
    content: Update root + skill README/SKILL.md paths and add-a-skill recipe
    status: pending
  - id: verify-e2e
    content: Typecheck, test, build:skills (bump to 1.0.6), standalone smoke test, skills add -l discovery checks
    status: pending
isProject: false
---

# Multi-Skill Repository Structure: Options and Migration Plan

## Context: how the repo works today

- The repo root **is** the single skill: [package.json](package.json) is named `gpt-image-26-sprite-sheet` v1.0.5 with `bin: slice-sprite-sheet -> ./dist/slice.js`, and [SKILL.md](SKILL.md), [src/slice.ts](src/slice.ts) (+ [src/slice/](src/slice/1-options.ts)), [vite.config.ts](vite.config.ts), and [test/cli.test.mjs](test/cli.test.mjs) all sit at the top level.
- Build chain: Vite builds `src/slice.ts` to `dist/slice.js` (gifenc bundled, `sharp` external), then [scripts/build-skill.mjs](scripts/build-skill.mjs) assembles `skill-dist/gpt-image-26-sprite-sheet/` (gitignored) containing `SKILL.md` (version-synced by regex), `LICENSE`, `dist/slice.js`, and a generated minimal `package.json` carrying only the `sharp` runtime dependency. [scripts/bump-version.mjs](scripts/bump-version.mjs) patch-bumps the root version before each `build:skill`.
- Install path today: `pnpm dlx skills add ./skill-dist/gpt-image-26-sprite-sheet`, then `npm install` inside the installed folder fetches `sharp`. This works and must keep working.
- [assets/original/gpt-image-sprite-sheet/](assets/original/gpt-image-sprite-sheet/SKILL.md) (upstream shell-version snapshot) and [assets/docs/](assets/docs/2026.12.09.26,%201,%20build_skill.md) (session notes) are archives, not skills; they stay untouched outside the new layout.
- Decisions already made: local `skills add` only (no npm publish), start with only the sprite-sheet skill in its own folder, design must be drop-in for future code (TypeScript/Vite) and prompt-only (SKILL.md only) skills.

## Options considered

### Option 1 (Recommended): Independent `skills/<name>/` folders + thin root builder -> unified `dist-skills/`

Each skill is a self-contained source folder; a generalized Node builder discovers all of them, builds the code-based ones, and assembles every skill into one unified output folder. The root `package.json` becomes a private orchestrator (tooling deps + scripts only, no `bin`, no publishable `files`).

```text
package.json                      (private root orchestrator: vite/typescript/sharp/gifenc for build+test)
tsconfig.json                     (include: skills/**/*.ts, skills/*/vite.config.ts)
scripts/build-skills.mjs          (discovers skills/*, builds, assembles dist-skills/<name>/)
scripts/bump-version.mjs          (generalized: bumps one skill's package.json)
skills/
  gpt-image-26-sprite-sheet/
    package.json                  (source manifest + build descriptor, see below)
    SKILL.md
    vite.config.ts
    src/slice.ts, src/slice/*.ts
    test/cli.test.mjs
    dist/                         (gitignored Vite intermediate, as today)
dist-skills/                      (gitignored unified output, one subfolder per skill)
  gpt-image-26-sprite-sheet/
    SKILL.md  LICENSE  package.json  dist/slice.js
assets/original/, assets/docs/    (unchanged archives)
```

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
    "entry": "src/slice.ts",
    "viteConfig": "vite.config.ts",
    "builtFile": "dist/slice.js",
    "copy": ["assets"]
  }
}
```

A prompt-only skill simply omits `entry`/`viteConfig`/`builtFile`; the builder then only copies `SKILL.md`, `LICENSE`, and its `copy` paths. Adding a skill = adding a folder; no root file changes.

- Pros:
  - Minimal evolution of what already works: the current assemble step (copy SKILL.md with version sync, LICENSE, built file, generated minimal manifest) generalizes directly from one hardcoded skill to a discovered list.
  - True isolation per skill: own Vite config, entry name, externals, tests, and version; one skill's build settings cannot break another's.
  - Drop-in for both kinds of future skills (TS/Vite code skills and prompt-only skills) with zero root edits.
  - No new tooling concepts: plain Node scripts + the existing Vite/TypeScript setup; no workspace/lockfile semantics to learn or debug.
  - Each `dist-skills/<name>/` is identical in shape to today's proven `skill-dist/<name>/`, so the install flow is unchanged.
- Cons:
  - Dependencies are not deduplicated by design: root holds build/test deps once (Vite, TypeScript, `sharp`, `gifenc` resolve upward from skill folders during development), and each built skill re-declares its own runtime deps for standalone install. Two skills needing `sharp` declare it twice (installed copies are independent anyway).
  - The builder is custom code that must stay correct (discovery, copy lists, manifest generation); it replaces npm's built-in packaging machinery.
  - Per-skill versions bump via the custom script rather than a package manager command.

### Option 2: npm Workspaces monorepo (each skill a workspace package)

Root `package.json` declares `"workspaces": ["skills/*"]` (plus `pnpm-workspace.yaml` if pnpm is standardized); each `skills/<name>/package.json` is a real workspace package, installed hoisted at the root. The same assembler still produces `dist-skills/<name>/` with workspace fields stripped.

- Pros:
  - One root `npm install` installs everything with deduplication; shared deps (`sharp`, Vite) exist once.
  - Independent per-skill versions are native (`npm version` per workspace); each skill is publish-ready later if the no-publish decision ever changes.
  - Standard monorepo expectations; contributors familiar with workspaces need no custom discovery logic for installs.
- Cons:
  - Heaviest option for a repo with exactly one skill today: workspace semantics (hoisting, lockfile entries per package, `prepare` pitfalls) for no current benefit.
  - Prompt-only skills fit awkwardly: they must still be valid packages with manifests, scripts, and lockfile entries even though nothing builds.
  - Generated output manifests must be scrubbed of workspace-only fields, and a stray `skills add` pointed at a source folder would copy a workspace package that references the root — the assembled `dist-skills/` step remains mandatory anyway, so workspaces buy less than they appear to.
  - The repo currently mixes `package-lock.json` with `pnpm run` scripts; workspaces force settling the npm-vs-pnpm question first.

### Option 3: Single root package + one shared Vite build (skills as content subfolders)

Keep one root `package.json`/`vite.config.ts`/`tsconfig.json`; skills live at `skills/<name>/SKILL.md` + sources, and a single multi-entry Vite config (rollup inputs keyed by skill) emits into `dist-skills/<name>/dist/`. A copy step adds each `SKILL.md` and generated manifest.

- Pros:
  - One Vite and one TypeScript config to maintain; shared helper code between skills is trivial (one module graph).
  - Single build invocation builds literally everything atomically.
- Cons:
  - Coupling: every new skill edits the root Vite config, root `tsconfig.json`, and likely root `package.json`; skills with different entry names, externals, or banner needs fight over one config.
  - Multi-entry SSR builds complicate output naming (today's config hardcodes `entryFileNames: 'slice.js'` and the shebang banner for a single CLI).
  - Prompt-only skills bypass Vite entirely, so the "one build" still needs the same copy/manifest special-casing as Option 1 — shared-config simplicity is partly illusory.
  - Per-skill versions have no home: one root version for all skills, or the descriptor problem from Option 1 returns through the back door.

### Recommendation

**Option 1.** It is the only option that matches both constraints you set — one skill today, drop-in for unknown future skills, local `skills add` distribution — without paying for machinery (workspaces, publishable packages) that the constraints rule out. It also reuses the current, already-verified assembler logic almost verbatim, generalized from "the skill" to "every folder under `skills/`".

```mermaid
flowchart LR
    srcSkills["skills/<name>/ source folders"] --> builder["scripts/build-skills.mjs"]
    builder --> distSkills["dist-skills/<name>/ unified output"]
    distSkills --> skillsAdd["pnpm dlx skills add ./dist-skills/<name>"]
    skillsAdd --> installed["installed skill folder + npm install for runtime deps"]
```

## Migration steps (Option 1)

1. **Move the sprite-sheet skill into its own folder.** Move [SKILL.md](SKILL.md), [src/slice.ts](src/slice.ts) and [src/slice/](src/slice/1-options.ts), [vite.config.ts](vite.config.ts), and [test/cli.test.mjs](test/cli.test.mjs) into `skills/gpt-image-26-sprite-sheet/` preserving internal layout. The test file needs no logic change: its `root` resolves to the skill folder and `dist/slice.js` is then the per-skill Vite intermediate. Move the current [README.md](README.md) into the skill folder as its dev-facing README (adjusting the "Build an installable skill folder" paths); write a new root README describing the layout and the add-a-skill recipe. Keep the single root [LICENSE](LICENSE) in place; the builder copies it into every built skill (skill-local `LICENSE` overrides later if a future skill differs). Leave [assets/original/](assets/original/gpt-image-sprite-sheet/SKILL.md) and [assets/docs/](assets/docs/2026.12.09.26,%201,%20build_skill.md) untouched.
2. **Split the manifests.** Create `skills/gpt-image-26-sprite-sheet/package.json` from the current root manifest: keep `name` (v1.0.5 carried over, no reset), `description`, `license`, `type`, `engines`, `bin`, and runtime `dependencies` (`sharp` only, as today), and add the `skill` descriptor shown above. Slim the root [package.json](package.json) to a private orchestrator: `private: true`, repo name, no `bin`/`files`, dev tooling (`vite`, `typescript`, `@types/node`) plus `sharp`/`gifenc` declared at root so builds and tests resolve them by walking up from skill folders. Drop the root `prepare` script (installing the repo no longer silently builds). Regenerate [package-lock.json](package-lock.json) with one `npm install`.
3. **Generalize the version bump.** Extend [scripts/bump-version.mjs](scripts/bump-version.mjs) to accept a skill name/path argument and patch that skill's `package.json` (single JSON rewrite, no lockfile entry exists per skill without workspaces). Preserve today's semantics: bump runs before assembly only on the explicit skill-build command, never on plain build/test.
4. **Replace the assembler.** Rewrite [scripts/build-skill.mjs](scripts/build-skill.mjs) as [scripts/build-skills.mjs](scripts/build-skills.mjs): discover `skills/*/package.json` folders that contain `SKILL.md` (sorted; optional name filter argument for a single skill); per skill, wipe `dist-skills/<name>/`, run its Vite build in its own folder when a `viteConfig`/`entry` is declared, copy `SKILL.md` with the existing frontmatter-version sync, copy `LICENSE` (skill-local else root), copy `builtFile` and each `copy` path, and write the generated minimal manifest using the same field pick-list as today's lines 44-56 (with `files` derived from what was actually copied). Print one `pnpm dlx skills add ./dist-skills/<name>` line per built skill. Root scripts become: `build` (assemble all, no bump), `build:skills` (bump built skills, then assemble — the successor to today's `build:skill`), `typecheck`, and `test` (build without bump, typecheck, then run every `skills/*/test/*.test.mjs` via a small Node loop in the builder/test script rather than shell globs, for Windows/PowerShell safety).
5. **Rewire shared config.** Update [tsconfig.json](tsconfig.json) `include` to `skills/**/*.ts` and `skills/*/vite.config.ts` (one root typecheck for all skills until a second TS skill justifies per-skill configs). Update [.gitignore](.gitignore): replace `skill-dist/` with `dist-skills/`, keep `dist/` (now per-skill intermediates) and `node_modules/`. [vite.config.ts](vite.config.ts) moves unchanged except its header comment paths; it is invoked with the skill folder as cwd so its relative `src/slice.ts` entry and `dist` outDir keep working. [.github/workflows/ci.yml](.github/workflows/ci.yml) needs no change if root `npm test` orchestrates everything.
6. **Update docs.** New root README: layout diagram, `npm install` once at root, `npm run build:skills`, per-skill install commands, and the add-a-skill recipe (new folder + `SKILL.md` + `package.json` descriptor; TS skills add `vite.config.ts`/`src/`/`test/`). In the moved skill README and [SKILL.md](SKILL.md), fix only path/command references (`skill-dist/` -> `dist-skills/`, `npm run build` now meaning root build-all or run inside the skill folder); the "run `npm install` in this skill's folder" installed-skill instructions stay as they are.
7. **Verify end to end.** (a) `npm run typecheck` and `npm test` pass (existing 4 tests, now from the skill folder). (b) `npm run build:skills` bumps the skill to 1.0.6 and produces `dist-skills/gpt-image-26-sprite-sheet/`; inspect that `SKILL.md` frontmatter version, generated `package.json`, and `dist/slice.js` shebang all match today's output shape. (c) Standalone smoke test: copy the built folder to a temp dir, `npm install` there, and slice a generated sheet with its own `dist/slice.js`. (d) `pnpm dlx skills add ./dist-skills/gpt-image-26-sprite-sheet -l` lists the skill (proven path), and also try `skills add ./dist-skills -l` to learn whether the CLI discovers all skills under the unified parent folder; document whichever works, defaulting to the per-skill path.

## Out of scope

- Publishing any package to the npm registry, and adopting npm/pnpm workspaces (Option 2 remains available later; nothing in Option 1 blocks it).
- Migrating the other referenced skills (`gpt-image-gif`, `gpt-image-sticker-pack`, `gpt-image-2-6`, `gpt-image-markup-edit`, `varg-character-design`) — they become future drop-in folders under `skills/`.
- Any change to slicer behavior, `SKILL.md` content beyond paths/versions, or the `assets/original/` and `assets/docs/` archives.
