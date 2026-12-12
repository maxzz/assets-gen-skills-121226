// Run every skill's tests: src/*/test/*.test.mjs, discovered in the
// filesystem rather than via a shell glob, so it behaves the same in
// PowerShell and on POSIX shells. Skills without a test/ folder are
// skipped; a repo with no tests at all is an error.
import { spawn } from 'node:child_process';
import { readdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const srcDir = path.join(root, 'src');

const entries = await readdir(srcDir, { withFileTypes: true });
const files = [];
for (const entry of entries.filter((e) => e.isDirectory()).sort((a, b) => a.name.localeCompare(b.name))) {
  const testDir = path.join(srcDir, entry.name, 'test');
  let names;
  try {
    names = await readdir(testDir);
  } catch {
    continue;
  }
  for (const name of names.filter((n) => n.endsWith('.test.mjs')).sort()) {
    files.push(path.join(testDir, name));
  }
}

if (files.length === 0) {
  console.error('No tests found under src/*/test/.');
  process.exit(1);
}

const child = spawn(process.execPath, ['--test', ...files], {
  cwd: root,
  stdio: 'inherit',
  windowsHide: true,
});
child.on('error', (error) => {
  console.error(error.message);
  process.exit(1);
});
child.on('close', (code) => process.exit(code ?? 1));
