import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const output = resolve('.output/chrome-mv3');
const manifestPath = resolve(output, 'manifest.json');
assert.ok(existsSync(manifestPath), `Missing generated manifest: ${manifestPath}`);
const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
assert.equal(manifest.manifest_version, 3, 'Expected Manifest V3');
assert.deepEqual([...manifest.permissions].sort(), [
  'activeTab',
  'scripting',
  'sidePanel',
  'storage',
]);
assert.equal(manifest.host_permissions, undefined, 'Broad host permissions are not allowed');
assert.equal(
  manifest.optional_host_permissions,
  undefined,
  'Optional host permissions are not allowed',
);
assert.equal(manifest.content_scripts, undefined, 'No always-on content scripts are allowed');
assert.equal(
  manifest.content_security_policy.extension_pages,
  "script-src 'self'; object-src 'none'; base-uri 'none'; connect-src 'none'",
);
assert.ok(existsSync(resolve(output, 'popup.html')), 'Popup entrypoint was not generated');
assert.ok(existsSync(resolve(output, 'sidepanel.html')), 'Side-panel entrypoint was not generated');
console.log('Manifest permissions, CSP, and popup/side-panel outputs validated.');
