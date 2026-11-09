import { existsSync, readdirSync, readFileSync, realpathSync } from 'node:fs';
import { join } from 'node:path';

/**
 * F11 license inventory: walks the production runtime dependency closure (root + workspace
 * packages) through node_modules and prints name/version/license/repository. Dev-only tools
 * (typescript, vitest, eslint, …) are excluded on purpose.
 */
const root = process.cwd();
const workspacePackages = [
  'packages/shared',
  'packages/detection-engine',
  'packages/detection-rules',
  'packages/storage',
];

function productionDependencies(packageRoot) {
  const manifest = JSON.parse(readFileSync(join(packageRoot, 'package.json'), 'utf8'));
  return Object.keys(manifest.dependencies ?? {});
}

function resolvePackage(name) {
  const direct = join(root, 'node_modules', name);
  if (existsSync(direct)) return realpathSync(direct);
  // pnpm layout: resolve through the requesting package's node_modules is complex; use
  // node_modules/.pnpm lookup by scanning for the newest matching directory.
  const pnpmDir = join(root, 'node_modules', '.pnpm');
  if (!existsSync(pnpmDir)) return undefined;
  const prefix = `${name.replace('/', '+')}@`;
  const entry = readdirSafe(pnpmDir).find((candidate) => candidate.startsWith(prefix));
  if (!entry) return undefined;
  const packageDir = join(pnpmDir, entry, 'node_modules', name);
  return existsSync(packageDir) ? realpathSync(packageDir) : undefined;
}

function readdirSafe(directory) {
  try {
    return readdirSync(directory);
  } catch {
    return [];
  }
}

const seen = new Map();
const queue = [];
for (const workspace of workspacePackages) {
  for (const dependency of productionDependencies(join(root, workspace))) queue.push(dependency);
}
for (const dependency of productionDependencies(root)) queue.push(dependency);

while (queue.length > 0) {
  const name = queue.shift();
  if (name.startsWith('@stack-o-scope/')) continue; // first-party workspace packages
  if (seen.has(name)) continue;
  const packageDir = resolvePackage(name);
  if (!packageDir) {
    seen.set(name, { name, version: '?', license: '?', repository: 'unresolved' });
    continue;
  }
  const manifest = JSON.parse(readFileSync(join(packageDir, 'package.json'), 'utf8'));
  seen.set(name, {
    name: manifest.name ?? name,
    version: manifest.version ?? '?',
    license: manifest.license ?? 'UNDECLARED',
    repository:
      typeof manifest.repository === 'string'
        ? manifest.repository
        : (manifest.repository?.url ?? manifest.homepage ?? ''),
  });
  for (const dependency of Object.keys(manifest.dependencies ?? {})) queue.push(dependency);
}

const rows = [...seen.values()].sort((left, right) => left.name.localeCompare(right.name));
for (const row of rows) {
  console.log(`${row.name}\t${row.version}\t${row.license}\t${row.repository}`);
}
console.error(`${rows.length} production runtime packages`);
