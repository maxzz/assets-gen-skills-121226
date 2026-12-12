// Build every skill under src/ into the unified output folder skills/.
//
// Discovery: each src/<name>/ folder that contains a SKILL.md is a skill;
// its package.json is both its source manifest and its build descriptor
// (the optional "skill" object: entry, viteConfig, builtFile, copy,
// exclude). There is no root SKILL.md — the skill-folder copy is the only
// build input, and the output copy gets its frontmatter version synced to
// the skill's package version.
//
// Per skill, this wipes and reassembles skills/<name>/ containing:
//   SKILL.md            (copied from src/<name>/, version-synced)
//   LICENSE             (skill-local if present, else the root LICENSE)
//   dist/<built file>   (Vite build of the skill, when it declares one)
//   assets/             (copied from src/<name>/assets/, minus the
//                        descriptor "exclude" paths — skill-local archives
//                        like assets/original and assets/docs stay local;
//                        no empty assets/ is created when nothing copies)
//   plus any descriptor "copy" paths
//   package.json        (generated minimal manifest: runtime deps only,
//                        so the installed skill folder runs standalone
//                        after one `npm install` inside it)
// test/ is dev-only and is never copied.
//
// Usage:
//   node scripts/build-skills.mjs            build every skill (no bump)
//   node scripts/build-skills.mjs <name>...  build only the named skills
// `npm run build:skills` bumps versions first (scripts/bump-version.mjs),
// then runs this. Plain `npm run build` / `npm test` never bump.

import { spawn } from 'node:child_process';
import { access, copyFile, mkdir, readFile, readdir, rm, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const srcDir = path.join(root, 'src');
const outRoot = path.join(root, 'skills');

async function exists(file) {
  try {
    await access(file);
    return true;
  } catch {
    return false;
  }
}

function runNode(args, cwd) {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, args, { cwd, stdio: 'inherit', windowsHide: true });
    child.on('error', reject);
    child.on('close', (code) => {
      if (code === 0) resolve();
      else reject(new Error(`Command failed (${code}): node ${args.join(' ')}`));
    });
  });
}

function isExcluded(relPosix, exclude) {
  return exclude.some((ex) => relPosix === ex || relPosix.startsWith(`${ex}/`));
}

// Recursively copy srcPath into destPath, skipping skill-relative exclude
// paths. Directories are created lazily, only when a file lands in them,
// so a fully-excluded tree leaves no empty folders behind.
async function copyTree(srcPath, destPath, skillDir, exclude) {
  let copied = 0;
  const entries = await readdir(srcPath, { withFileTypes: true });
  for (const entry of entries.sort((a, b) => a.name.localeCompare(b.name))) {
    const from = path.join(srcPath, entry.name);
    const rel = path.relative(skillDir, from).replaceAll(path.sep, '/');
    if (isExcluded(rel, exclude)) continue;
    if (entry.isDirectory()) {
      copied += await copyTree(from, path.join(destPath, entry.name), skillDir, exclude);
    } else if (entry.isFile()) {
      await mkdir(path.dirname(path.join(destPath, entry.name)), { recursive: true });
      await copyFile(from, path.join(destPath, entry.name));
      copied += 1;
    }
  }
  return copied;
}

async function copyPath(from, to, skillDir, exclude) {
  const rel = path.relative(skillDir, from).replaceAll(path.sep, '/');
  if (isExcluded(rel, exclude)) return 0;
  if ((await stat(from)).isDirectory()) {
    return copyTree(from, to, skillDir, exclude);
  }
  await mkdir(path.dirname(to), { recursive: true });
  await copyFile(from, to);
  return 1;
}

async function discoverSkills(filter) {
  const entries = await readdir(srcDir, { withFileTypes: true });
  const dirs = entries
    .filter((e) => e.isDirectory())
    .sort((a, b) => a.name.localeCompare(b.name))
    .map((e) => path.join(srcDir, e.name));

  const skills = [];
  for (const dir of dirs) {
    if (!(await exists(path.join(dir, 'SKILL.md')))) continue;
    const pkgFile = path.join(dir, 'package.json');
    if (!(await exists(pkgFile))) {
      throw new Error(`${path.relative(root, dir).replaceAll(path.sep, '/')}/ has a SKILL.md but no package.json.`);
    }
    const pkg = JSON.parse(await readFile(pkgFile, 'utf8'));
    if (!pkg.name) throw new Error(`${pkgFile} has no "name".`);
    if (pkg.name !== path.basename(dir)) {
      throw new Error(`Skill folder "${path.basename(dir)}" but package.json name is "${pkg.name}" — they must match.`);
    }
    if (filter.length > 0 && !filter.includes(pkg.name)) continue;
    skills.push({ name: pkg.name, dir, pkg });
  }
  if (filter.length > 0 && skills.length === 0) {
    throw new Error(`No skill named ${filter.join(', ')} found under src/.`);
  }
  if (skills.length === 0) {
    throw new Error('No skills found under src/ (a skill folder needs SKILL.md + package.json).');
  }
  return skills;
}

async function buildSkill({ name, dir: skillDir, pkg }) {
  const descriptor = pkg.skill ?? {};
  const exclude = (descriptor.exclude ?? []).map((p) => p.replaceAll('\\', '/').replace(/^\.\//, ''));
  const outDir = path.join(outRoot, name);
  const shown = path.relative(root, outDir).replaceAll(path.sep, '/');

  await rm(outDir, { recursive: true, force: true });
  await mkdir(outDir, { recursive: true });

  // Code skill: Vite-build its entry into its own dist/ intermediate.
  if (descriptor.viteConfig || descriptor.entry) {
    if (!descriptor.viteConfig) {
      throw new Error(`${name}: descriptor declares "entry" but no "viteConfig".`);
    }
    const viteBin = path.join(root, 'node_modules', 'vite', 'bin', 'vite.js');
    if (!(await exists(viteBin))) {
      throw new Error(`Vite not found at ${path.relative(root, viteBin).replaceAll(path.sep, '/')}. Run \`npm install\` at the repo root first.`);
    }
    // cwd is the skill folder, so the config's relative entry and outDir
    // resolve inside src/<name>/.
    await runNode([viteBin, 'build', '--config', path.join(skillDir, descriptor.viteConfig)], skillDir);
  }

  const files = [];

  if (descriptor.builtFile) {
    const built = path.join(skillDir, descriptor.builtFile);
    if (!(await exists(built))) {
      throw new Error(`Missing ${path.relative(root, built).replaceAll(path.sep, '/')}. Run the skill's Vite build first (or use \`npm run build\`).`);
    }
    const dest = path.join(outDir, descriptor.builtFile);
    await mkdir(path.dirname(dest), { recursive: true });
    await copyFile(built, dest);
    files.push(descriptor.builtFile.split('/')[0]);
  }

  // SKILL.md from the skill folder, frontmatter version synced to the
  // (possibly just-bumped) package version.
  const skillMd = await readFile(path.join(skillDir, 'SKILL.md'), 'utf8');
  await writeFile(
    path.join(outDir, 'SKILL.md'),
    skillMd.replace(/^(\s*version:\s*")[^"]+(")/m, `$1${pkg.version}$2`),
  );
  files.push('SKILL.md');

  const licenseSrc = (await exists(path.join(skillDir, 'LICENSE')))
    ? path.join(skillDir, 'LICENSE')
    : path.join(root, 'LICENSE');
  await copyFile(licenseSrc, path.join(outDir, 'LICENSE'));
  files.push('LICENSE');

  // Runtime assets by convention, minus descriptor-excluded archives.
  const assetsDir = path.join(skillDir, 'assets');
  if (await exists(assetsDir)) {
    const copied = await copyTree(assetsDir, path.join(outDir, 'assets'), skillDir, exclude);
    if (copied > 0) files.push('assets');
  }

  for (const rel of descriptor.copy ?? []) {
    const from = path.join(skillDir, rel);
    if (!(await exists(from))) {
      throw new Error(`${name}: descriptor "copy" path "${rel}" does not exist.`);
    }
    if ((await copyPath(from, path.join(outDir, rel), skillDir, exclude)) > 0) {
      files.push(rel.replaceAll('\\', '/').split('/')[0]);
    }
  }

  // Minimal manifest for the installed skill: enough for `npm install` in
  // the skill folder to fetch its runtime deps, and for the folder to
  // publish as-is.
  const manifest = {
    name: pkg.name,
    version: pkg.version,
    description: pkg.description,
    license: pkg.license,
    type: pkg.type ?? 'module',
    ...(pkg.engines ? { engines: pkg.engines } : {}),
    ...(pkg.bin ? { bin: pkg.bin } : {}),
    files: [...new Set(files)],
    ...(pkg.dependencies && Object.keys(pkg.dependencies).length > 0 ? { dependencies: pkg.dependencies } : {}),
  };
  await writeFile(path.join(outDir, 'package.json'), `${JSON.stringify(manifest, null, 2)}\n`);

  console.log(`Built skill folder: ${shown}/`);
  return name;
}

try {
  const filter = process.argv.slice(2);
  const skills = await discoverSkills(filter);
  const built = [];
  for (const skill of skills) {
    built.push(await buildSkill(skill));
  }

  console.log('\n--------------------------------');
  console.log(`Built ${built.length} skill(s) into skills/: ${built.join(', ')}`);
  console.log('Install with:');
  for (const name of built) {
    console.log(`  pnpm dlx skills add ./skills/${name}        (this project)`);
    console.log(`  pnpm dlx skills add ./skills/${name} -g     (all projects)`);
  }
  console.log('Or list every built skill at once: pnpm dlx skills add ./skills -l');
  console.log('Then run `npm install` once in the installed skill folder to fetch its runtime dependencies.');
  console.log('--------------------------------\n');
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error));
  process.exit(1);
}
