// ASTRALIS — syntax gate.
// Walks every JavaScript module that ships, plus the two serverless handlers,
// and runs `node --check` on each. No dependencies, no build step.

import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DIRECTORIES = ['api', 'cosmos', 'engine', 'ui', 'scripts'];
const ROOT_FILES = ['main.js'];
const IGNORED = new Set(['node_modules', 'textures', 'docs', '_archive-cosmos-3d', '_archive-cyber-core', '.git']);

function walk(directory) {
  const files = [];
  for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
    if (IGNORED.has(entry.name)) continue;
    const absolute = path.join(directory, entry.name);
    if (entry.isDirectory()) files.push(...walk(absolute));
    else if (entry.isFile() && entry.name.endsWith('.js')) files.push(absolute);
  }
  return files;
}

const files = [
  ...ROOT_FILES.map((name) => path.join(ROOT, name)),
  ...DIRECTORIES.flatMap((name) => {
    const directory = path.join(ROOT, name);
    return fs.existsSync(directory) ? walk(directory) : [];
  })
];

let failures = 0;
for (const file of files) {
  const relative = path.relative(ROOT, file).replaceAll('\\', '/');
  const result = spawnSync(process.execPath, ['--check', file], { encoding: 'utf8' });
  if (result.status === 0) {
    console.log(`  ok  ${relative}`);
  } else {
    failures += 1;
    console.error(`FAIL  ${relative}`);
    const detail = String(result.stderr || result.stdout || '').trim();
    if (detail) console.error(detail.split('\n').map((line) => `      ${line}`).join('\n'));
  }
}

console.log('');
console.log(failures === 0
  ? `ASTRALIS · ${files.length} modules checked · ALL OK`
  : `ASTRALIS · ${failures} of ${files.length} modules failed syntax`);
process.exitCode = failures === 0 ? 0 : 1;
