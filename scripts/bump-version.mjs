// Bump the patch version of one or more skills before they are built.
// Each skill's version lives in its own src/<name>/package.json (there are
// no npm workspaces, so per-skill versions are not in the root lockfile;
// the generated output manifest in skills/<name>/ carries the version).
// Pure Node on purpose: the previous `pnpm version patch` shells out to
// `npm version`, which warns about pnpm's env config (npm warn Unknown env
// config ...) and may break when npm drops those keys. No git commit or
// tag is created.
//
// Usage:
//   node scripts/bump-version.mjs            bump every skill under src/
//   node scripts/bump-version.mjs <name>...  bump only the named skills
//                                            (plain folder name, or a
//                                            src/<name> path)
import { access, readFile, readdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const srcDir = path.join(root, 'src');

// Re-serialise with the file's own indentation so the diff stays one line.
function indentOf(raw) {
  return raw.match(/\n( +)\S/)?.[1] ?? 2;
}

async function readJson(file) {
  const raw = await readFile(file, 'utf8');
  return { raw, data: JSON.parse(raw), indent: indentOf(raw) };
}

async function exists(file) {
  try {
    await access(file);
    return true;
  } catch {
    return false;
  }
}

async function bumpSkill(skillDir) {
  const pkgFile = path.join(skillDir, 'package.json');
  const pkg = await readJson(pkgFile);

  const match = /^(\d+)\.(\d+)\.(\d+)$/.exec(pkg.data.version ?? '');
  if (!match) {
    console.error(`Refusing to bump non-semver version "${pkg.data.version}" in ${pkgFile}.`);
    process.exit(1);
  }
  const next = `${match[1]}.${match[2]}.${Number(match[3]) + 1}`;
  const current = pkg.data.version;
  pkg.data.version = next;
  await writeFile(pkgFile, `${JSON.stringify(pkg.data, null, pkg.indent)}\n`);

  const shown = path.relative(root, pkgFile).replaceAll(path.sep, '/');
  console.log(`Bumped ${shown}: ${current} -> ${next}`);
}

async function discoverSkills() {
  const entries = await readdir(srcDir, { withFileTypes: true });
  const dirs = [];
  for (const entry of entries.filter((e) => e.isDirectory()).sort((a, b) => a.name.localeCompare(b.name))) {
    const dir = path.join(srcDir, entry.name);
    if (await exists(path.join(dir, 'package.json'))) dirs.push(dir);
  }
  return dirs;
}

const requested = process.argv.slice(2).filter((arg) => arg !== '--all');
let targets;
if (requested.length > 0) {
  targets = requested.map((arg) => {
    const dir = /[/\\]/.test(arg) ? path.resolve(root, arg) : path.resolve(srcDir, arg);
    if (path.dirname(dir) !== srcDir) {
      console.error(`Skill "${arg}" is not a folder directly under src/.`);
      process.exit(1);
    }
    return dir;
  });
  for (const dir of targets) {
    if (!(await exists(path.join(dir, 'package.json')))) {
      console.error(`No package.json in ${path.relative(root, dir).replaceAll(path.sep, '/')}/ — not a skill folder.`);
      process.exit(1);
    }
  }
} else {
  targets = await discoverSkills();
}

if (targets.length === 0) {
  console.error('No skills found under src/ (a skill folder needs a package.json).');
  process.exit(1);
}

for (const dir of targets) {
  await bumpSkill(dir);
}
