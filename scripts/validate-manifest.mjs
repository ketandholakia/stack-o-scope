import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const output = resolve('.output/chrome-mv3');
const manifestPath = resolve(output, 'manifest.json');
assert.ok(existsSync(manifestPath), `Missing generated manifest: ${manifestPath}`);
const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
assert.equal(manifest.manifest_version, 3, 'Expected Manifest V3');
const packageVersion = JSON.parse(readFileSync('package.json', 'utf8')).version;
assert.equal(manifest.version, packageVersion, 'Manifest version must come from package.json');
assert.deepEqual(manifest.icons, {
  16: 'icons/16.png',
  32: 'icons/32.png',
  48: 'icons/48.png',
  128: 'icons/128.png',
});
for (const iconPath of Object.values(manifest.icons)) {
  assert.ok(existsSync(resolve(output, iconPath)), `Missing icon file: ${iconPath}`);
}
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
// Release-audit surface (F11): no externally reachable or dev-facing extension surfaces.
assert.equal(
  manifest.web_accessible_resources,
  undefined,
  'Web-accessible resources would expose extension pages to pages',
);
assert.equal(
  manifest.externally_connectable,
  undefined,
  'External connectivity would allow pages to message the extension',
);
assert.equal(manifest.devtools_page, undefined, 'No devtools page is expected');
assert.equal(manifest.chrome_url_overrides, undefined, 'No chrome:// overrides are expected');
assert.equal(
  manifest.minimum_chrome_version,
  '116',
  'Minimum Chrome version is pinned for MV3 APIs',
);
assert.equal(
  manifest.content_security_policy.extension_pages,
  "script-src 'self'; object-src 'none'; base-uri 'none'; connect-src 'none'",
);
assert.ok(existsSync(resolve(output, 'popup.html')), 'Popup entrypoint was not generated');
assert.ok(existsSync(resolve(output, 'sidepanel.html')), 'Side-panel entrypoint was not generated');
console.log('Manifest permissions, CSP, and popup/side-panel outputs validated.');
