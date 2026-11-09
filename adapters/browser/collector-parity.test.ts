import { afterEach, expect, test } from 'vitest';
import { collectPageEvidence } from './page-collector.js';
import { isolatedCollector } from './injected-functions.js';

/**
 * Divergence guard: page-collector.ts (reviewed module copy) and injected-functions.ts
 * (self-contained serialized copy) must produce identical payloads for identical fixtures,
 * including truncation behavior. If one changes, this test fails until both are updated.
 */
const FIXTURE_BODY = `
  <meta name="generator" content="WordPress 6.5.1">
  <meta name="generator" content="Joomla! - Open Source Content Management">
  <div id="__next" data-reactroot class="wp-block">PAGE_TEXT_CANARY</div>
  <div id="___gatsby">Gatsby root</div>
  <div id="shopify-section-header" class="shopify-section">Shop wrapper</div>
  <astro-island component-url="/_astro/Card.abc.js" client="visible"></astro-island>
  <script src="/wp-includes/path-secret.js?query-secret=yes"></script>
  <script src="https://www.googletagmanager.com/gtm.js?id=GTM-PRIVATE123"></script>
  <script src="https://www.googletagmanager.com/gtag/js?id=G-PRIVATE123"></script>
  <link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/bootstrap@5.3.8/dist/css/bootstrap.min.css?asset=private">
  <script src="https://cdn.jsdelivr.net/npm/htmx.org@2.0.11/dist/htmx.min.js?token=private"></script>
  <script src="https://cdn.jsdelivr.net/npm/d3@7/+esm?d3-secret=private"></script>
  <script src="https://cdn.jsdelivr.net/npm/alpinejs@3.14.9/dist/cdn.min.js?asset-secret=private"></script>
  <script src="https://cdn.jsdelivr.net/npm/chart.js@4.4.3/dist/chart.umd.min.js?asset-secret=private"></script>
  <script defer src="https://cdn.usefathom.com/script.js" data-site="FATHOM-PRIVATE-CANARY"></script>
  <script defer src="https://analytics.example/script.js" data-website-id="UMAMI-PRIVATE-CANARY"></script>
  <script src="/wp-content/plugins/woocommerce/assets/js/frontend/woocommerce.js?ver=10.2.0"></script>
  <link rel="stylesheet" href="/wp-content/plugins/woocommerce/assets/css/woocommerce.css?ver=10.2.0">
  <link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/bulma@0.9.4/css/bulma.min.css?asset-secret=private">
`;

const originals = new Map<string, PropertyDescriptor | undefined>();

function installPageGlobals(window: import('happy-dom').Window) {
  for (const name of ['document', 'location', 'NodeFilter'] as const) {
    originals.set(name, Object.getOwnPropertyDescriptor(globalThis, name));
    Object.defineProperty(globalThis, name, { configurable: true, value: window[name] });
  }
}

afterEach(async () => {
  for (const [name, descriptor] of [...originals.entries()].reverse()) {
    if (descriptor) Object.defineProperty(globalThis, name, descriptor);
    else Reflect.deleteProperty(globalThis, name);
  }
  originals.clear();
});

test('both collector implementations agree on a rich fixture page', async () => {
  const { Window } = await import('happy-dom');
  const window = new Window({ url: 'https://fixture.test/path-secret?query-secret=yes' });
  window.document.head.innerHTML =
    '<meta name="generator" content="WordPress 6.5.1"><meta name="generator" content="Joomla! - Open Source Content Management">';
  window.document.body.innerHTML = FIXTURE_BODY;
  window.document.cookie = 'wordpress_logged_in_user=COOKIE_VALUE_CANARY';
  window.document.cookie = `SESS${'a'.repeat(32)}=COOKIE_VALUE_CANARY`;
  window.document.cookie = 'wordpress_test_cookie=COOKIE_VALUE_CANARY';
  installPageGlobals(window);

  const fromModule = collectPageEvidence(
    window.document as unknown as Document,
    window.location.href,
  );
  const fromInjected = isolatedCollector();
  expect(fromInjected).toEqual(fromModule);
  expect(fromModule.features.length).toBeGreaterThan(10);
  expect(Object.values(fromModule.sources)).not.toContain('truncated');
  await window.happyDOM.abort();
});

test('both collector implementations agree on resource-limit truncation', async () => {
  const { Window } = await import('happy-dom');
  const window = new Window({ url: 'https://fixture.test/' });
  // 400 recognized scripts followed by enough unrecognized ones to pass the 500-resource
  // budget, so both the feature list and the truncated-source set must line up exactly.
  const scripts = [
    ...Array.from({ length: 400 }, (_, i) => `<script src="/vendor/jquery-${i}.min.js"></script>`),
    ...Array.from({ length: 200 }, (_, i) => `<script src="/vendor/unknown-${i}.js"></script>`),
  ].join('\n');
  window.document.body.innerHTML = scripts;
  installPageGlobals(window);

  const fromModule = collectPageEvidence(
    window.document as unknown as Document,
    window.location.href,
  );
  const fromInjected = isolatedCollector();
  expect(fromInjected).toEqual(fromModule);
  // Every basename dedupes to the single fixed jquery token; the 100 unrecognized scripts
  // add nothing, and the resource overflow truncates both URL sources.
  expect(fromModule.features).toEqual([{ source: 'script-url', key: 'asset', value: 'jquery' }]);
  expect(fromModule.sources['script-url']).toBe('truncated');
  expect(fromModule.sources['resource-url']).toBe('truncated');
  await window.happyDOM.abort();
});

test('both collector implementations agree on cookie budget truncation', async () => {
  const { Window } = await import('happy-dom');
  const window = new Window({ url: 'https://fixture.test/' });
  // 101 recognized cookie names: the 100-pair budget must truncate both implementations.
  const cookies = Array.from({ length: 101 }, (_, i) => `wp-settings-${i}=COOKIE_VALUE_CANARY`);
  for (const cookie of cookies) window.document.cookie = cookie;
  installPageGlobals(window);

  const fromModule = collectPageEvidence(
    window.document as unknown as Document,
    window.location.href,
  );
  const fromInjected = isolatedCollector();
  expect(fromInjected).toEqual(fromModule);
  expect(fromModule.sources['cookie-name']).toBe('truncated');
  await window.happyDOM.abort();
});
