import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { dirname, join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const packageRoot = join(root, 'packages');
const packageDirs = readdirSync(packageRoot, { withFileTypes: true })
  .filter((entry) => entry.isDirectory())
  .map((entry) => join(packageRoot, entry.name));
const packageByName = new Map();
const allowedDependencies = new Map([
  ['@stack-o-scope/shared', new Set(['zod'])],
  ['@stack-o-scope/detection-engine', new Set(['@stack-o-scope/shared'])],
  ['@stack-o-scope/detection-rules', new Set(['@stack-o-scope/shared'])],
  ['@stack-o-scope/storage', new Set(['@stack-o-scope/shared', 'dexie'])],
]);

function collectTypeScriptFiles(directory) {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) return collectTypeScriptFiles(path);
    return /\.tsx?$/.test(entry.name) ? [path] : [];
  });
}

function workspaceDependencyNames(manifest) {
  return Object.keys({
    ...manifest.dependencies,
    ...manifest.devDependencies,
    ...manifest.peerDependencies,
  }).filter((name) => name.startsWith('@stack-o-scope/'));
}

for (const directory of packageDirs) {
  const manifest = JSON.parse(readFileSync(join(directory, 'package.json'), 'utf8'));
  packageByName.set(manifest.name, { directory, manifest });
}

for (const [name, { directory, manifest }] of packageByName) {
  const allowed = allowedDependencies.get(name);
  assert.ok(allowed, `Missing boundary policy for ${name}`);
  const publicEntry = manifest.exports?.['.'];
  assert.ok(typeof publicEntry === 'string', `${name} must declare a package root export`);
  assert.ok(
    readFileSync(join(directory, publicEntry), 'utf8'),
    `${name} public entrypoint does not exist: ${publicEntry}`,
  );
  const declaredDependencies = new Set([
    ...Object.keys(manifest.dependencies ?? {}),
    ...Object.keys(manifest.devDependencies ?? {}),
    ...Object.keys(manifest.peerDependencies ?? {}),
  ]);
  for (const dependency of workspaceDependencyNames(manifest)) {
    assert.ok(allowed.has(dependency), `${name} declares forbidden dependency ${dependency}`);
  }

  const sourceDirectory = join(directory, 'src');
  for (const file of collectTypeScriptFiles(sourceDirectory)) {
    const source = readFileSync(file, 'utf8');
    const imports = [...source.matchAll(/(?:from\s*|import\s*\()\s*['"]([^'"]+)['"]/g)].map(
      (match) => match[1],
    );
    for (const specifier of imports) {
      if (specifier.startsWith('.')) {
        const resolvedImport = resolve(dirname(file), specifier);
        const targetPackage = packageDirs.find(
          (candidate) =>
            resolvedImport === candidate || resolvedImport.startsWith(`${candidate}${sep}`),
        );
        assert.ok(
          !targetPackage || targetPackage === directory,
          `${name} must use a public package export instead of crossing into ${targetPackage}`,
        );
        continue;
      }
      if (specifier.startsWith('node:')) continue;
      const target = specifier.startsWith('@')
        ? specifier.split('/').slice(0, 2).join('/')
        : specifier.split('/')[0];
      assert.ok(
        declaredDependencies.has(target),
        `${name} imports undeclared dependency ${specifier}`,
      );
      if (target.startsWith('@stack-o-scope/')) {
        assert.ok(allowed.has(target), `${name} imports forbidden workspace package ${specifier}`);
        assert.equal(
          specifier,
          target,
          `${name} must import ${target} through its public root export`,
        );
      }
    }
  }
}

const graph = new Map(
  [...packageByName].map(([name, { manifest }]) => [
    name,
    workspaceDependencyNames(manifest).filter((dependency) => packageByName.has(dependency)),
  ]),
);
const visiting = new Set();
const visited = new Set();
function visit(name) {
  assert.ok(!visiting.has(name), `Circular workspace dependency detected at ${name}`);
  if (visited.has(name)) return;
  visiting.add(name);
  for (const dependency of graph.get(name) ?? []) visit(dependency);
  visiting.delete(name);
  visited.add(name);
}
for (const name of graph.keys()) visit(name);

console.log('Workspace imports and dependency graph satisfy package boundaries; no cycles found.');
