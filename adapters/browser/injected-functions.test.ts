import { afterEach, expect, test } from 'vitest';
import { CollectorPayloadSchema } from '@stack-o-scope/shared';
import {
  isolatedCollector,
  isValidDescriptorProbeResult,
  mainWorldDescriptorProbe,
} from './injected-functions.js';

const originalReact = Object.getOwnPropertyDescriptor(globalThis, 'React');
const originalPrestaShop = Object.getOwnPropertyDescriptor(globalThis, 'prestashop');
const originalMatomoQueue = Object.getOwnPropertyDescriptor(globalThis, '_paq');
const originalUmami = Object.getOwnPropertyDescriptor(globalThis, 'umami');
const originalRemixContext = Object.getOwnPropertyDescriptor(globalThis, '__remixContext');
const originalRemixModules = Object.getOwnPropertyDescriptor(globalThis, '__remixRouteModules');
const originalDocument = Object.getOwnPropertyDescriptor(globalThis, 'document');
const originalLocation = Object.getOwnPropertyDescriptor(globalThis, 'location');
const originalNodeFilter = Object.getOwnPropertyDescriptor(globalThis, 'NodeFilter');
afterEach(() => {
  if (originalReact) Object.defineProperty(globalThis, 'React', originalReact);
  else Reflect.deleteProperty(globalThis, 'React');
  if (originalPrestaShop) Object.defineProperty(globalThis, 'prestashop', originalPrestaShop);
  else Reflect.deleteProperty(globalThis, 'prestashop');
  if (originalMatomoQueue) Object.defineProperty(globalThis, '_paq', originalMatomoQueue);
  else Reflect.deleteProperty(globalThis, '_paq');
  if (originalUmami) Object.defineProperty(globalThis, 'umami', originalUmami);
  else Reflect.deleteProperty(globalThis, 'umami');
  if (originalRemixContext)
    Object.defineProperty(globalThis, '__remixContext', originalRemixContext);
  else Reflect.deleteProperty(globalThis, '__remixContext');
  if (originalRemixModules)
    Object.defineProperty(globalThis, '__remixRouteModules', originalRemixModules);
  else Reflect.deleteProperty(globalThis, '__remixRouteModules');
  for (const [name, descriptor] of [
    ['document', originalDocument],
    ['location', originalLocation],
    ['NodeFilter', originalNodeFilter],
  ] as const) {
    if (descriptor) Object.defineProperty(globalThis, name, descriptor);
    else Reflect.deleteProperty(globalThis, name);
  }
});

test('the serialized isolated-world collector emits only sanitized fixture features', async () => {
  const { Window } = await import('happy-dom');
  const window = new Window({ url: 'https://fixture.test/path-secret?query-secret=yes' });
  window.document.head.innerHTML =
    '<meta name="generator" content="WordPress 6.5.1"><meta name="generator" content="Joomla! - Open Source Content Management">';
  window.document.body.innerHTML = `
    <div id="__next" data-reactroot data-secret="DATA_ATTRIBUTE_CANARY" class="wp-block">PAGE_TEXT_CANARY</div>
    <div id="__nuxt">Nuxt root</div>
    <div id="___gatsby">Gatsby root</div>
    <div id="shopify-section-header" class="shopify-section">Shop wrapper</div>
    <astro-island component-url="/_astro/Card.abc.js" client="visible"></astro-island>
    <input value="FORM_VALUE_CANARY">
    <script src="/wp-includes/path-secret.js?query-secret=yes"></script>
    <script src="https://www.googletagmanager.com/gtm.js?id=GTM-PRIVATE123"></script>
    <script src="https://www.googletagmanager.com/gtag/js?id=G-PRIVATE123"></script>
    <link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/bootstrap@5.3.8/dist/css/bootstrap.min.css?asset=private">
    <script src="https://cdn.jsdelivr.net/npm/htmx.org@2.0.11/dist/htmx.min.js?token=private"></script>
    <script src="https://cdn.jsdelivr.net/npm/d3@7/+esm?d3-secret=private"></script>
    <script src="https://plausible.io/js/pa-PRIVATE123CANARY.js?plausible-secret=private"></script>
    <script src="https://cdn.jsdelivr.net/npm/alpinejs@3.14.9/dist/cdn.min.js?asset-secret=private"></script>
    <script src="https://cdn.jsdelivr.net/npm/chart.js@4.4.3/dist/chart.umd.min.js?asset-secret=private"></script>
    <script defer src="https://cdn.usefathom.com/script.js" data-site="FATHOM-PRIVATE-CANARY"></script>
    <script defer src="https://analytics.example/script.js" data-website-id="UMAMI-PRIVATE-CANARY"></script>
    <script src="https://cdn.example/unrelated.js" data-website-id="OTHER-PRIVATE-CANARY"></script>
    <div data-website-id="OTHER-ELEMENT-CANARY"></div>
    <link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/bulma@0.9.4/css/bulma.min.css?asset-secret=private">
    <script src="/wp-content/plugins/woocommerce/assets/js/frontend/woocommerce.js?ver=10.2.0"></script>
    <link rel="stylesheet" href="/wp-content/plugins/woocommerce/assets/css/woocommerce.css?ver=10.2.0">
  `;
  window.document.cookie = 'wordpress_logged_in_user=COOKIE_VALUE_CANARY';
  Object.defineProperty(globalThis, 'document', { configurable: true, value: window.document });
  Object.defineProperty(globalThis, 'location', { configurable: true, value: window.location });
  Object.defineProperty(globalThis, 'NodeFilter', { configurable: true, value: window.NodeFilter });

  const result = CollectorPayloadSchema.parse(isolatedCollector());
  const serialized = JSON.stringify(result);
  expect(result.features).toEqual(
    expect.arrayContaining([
      expect.objectContaining({ source: 'meta', value: 'wordpress', version: '6.5.1' }),
      expect.objectContaining({ source: 'meta', value: 'joomla' }),
      expect.objectContaining({ source: 'dom', value: 'nextjs-root' }),
      expect.objectContaining({ source: 'dom', value: 'nuxt-root' }),
      expect.objectContaining({ source: 'dom', value: 'gatsby-root' }),
      expect.objectContaining({ source: 'css', value: 'shopify-section' }),
      expect.objectContaining({ source: 'html-marker', value: 'astro-island' }),
      expect.objectContaining({ source: 'script-url', value: 'woocommerce-script' }),
      expect.objectContaining({ source: 'resource-url', value: 'woocommerce-style' }),
      expect.objectContaining({ source: 'script-url', value: 'wordpress' }),
      expect.objectContaining({ source: 'script-url', value: 'google-tag-manager' }),
      expect.objectContaining({ source: 'script-url', value: 'google-tag' }),
      expect.objectContaining({ source: 'resource-url', value: 'bootstrap', version: '5.3.8' }),
      expect.objectContaining({ source: 'script-url', value: 'htmx', version: '2.0.11' }),
      expect.objectContaining({ source: 'script-url', value: 'd3', version: '7' }),
      expect.objectContaining({ source: 'script-url', value: 'plausible' }),
      expect.objectContaining({ source: 'script-url', value: 'alpinejs', version: '3.14.9' }),
      expect.objectContaining({ source: 'script-url', value: 'chartjs', version: '4.4.3' }),
      expect.objectContaining({ source: 'script-url', value: 'fathom' }),
      expect.objectContaining({ source: 'script-url', value: 'umami' }),
      expect.objectContaining({ source: 'resource-url', value: 'bulma', version: '0.9.4' }),
      expect.objectContaining({ source: 'cookie-name', value: 'wordpress-auth-cookie' }),
    ]),
  );
  for (const canary of [
    'PAGE_TEXT_CANARY',
    'FORM_VALUE_CANARY',
    'COOKIE_VALUE_CANARY',
    'DATA_ATTRIBUTE_CANARY',
    'path-secret',
    'query-secret',
    'GTM-PRIVATE123',
    'G-PRIVATE123',
    'bootstrap@5.3.8',
    'htmx.org@2.0.11',
    'd3@7',
    'pa-PRIVATE123CANARY',
    'd3-secret',
    'plausible-secret',
    'asset-secret',
    'FATHOM-PRIVATE-CANARY',
    'UMAMI-PRIVATE-CANARY',
    'OTHER-PRIVATE-CANARY',
    'OTHER-ELEMENT-CANARY',
    'token=private',
    'wp-content/plugins/woocommerce/assets',
    'ver=10.2.0',
  ]) {
    expect(serialized).not.toContain(canary);
  }
  await window.happyDOM.abort();
});

test('fixed global probe reports descriptor presence without invoking getters', () => {
  let invoked = false;
  Object.defineProperty(globalThis, 'prestashop', {
    configurable: true,
    get() {
      invoked = true;
      throw new Error('PrestaShop getter must not run');
    },
  });
  Object.defineProperty(globalThis, '_paq', {
    configurable: true,
    get() {
      invoked = true;
      throw new Error('Matomo queue getter must not run');
    },
  });
  Object.defineProperty(globalThis, 'umami', {
    configurable: true,
    get() {
      invoked = true;
      throw new Error('Umami getter must not run');
    },
  });
  Object.defineProperty(globalThis, 'React', {
    configurable: true,
    get() {
      invoked = true;
      throw new Error('page getter must not run');
    },
  });
  const payload = mainWorldDescriptorProbe() as {
    features: Array<{ source: string; key: string; value: string }>;
  };
  expect(payload.features).toContainEqual({
    source: 'js-global',
    key: 'descriptor',
    value: 'react-global',
  });
  expect(payload.features).toContainEqual({
    source: 'js-global',
    key: 'descriptor',
    value: 'matomo-global',
  });
  expect(payload.features).toContainEqual({
    source: 'js-global',
    key: 'descriptor',
    value: 'umami-global',
  });
  expect(payload.features).toContainEqual({
    source: 'js-global',
    key: 'descriptor',
    value: 'prestashop-global',
  });
  expect(invoked).toBe(false);
});

test('Remix correlated descriptors are reduced to fixed tokens without reading values', () => {
  let invoked = false;
  for (const name of ['__remixContext', '__remixRouteModules'])
    Object.defineProperty(globalThis, name, {
      configurable: true,
      get() {
        invoked = true;
        throw new Error('Remix bootstrap getters must not run');
      },
    });
  const payload = mainWorldDescriptorProbe() as {
    features: Array<{ source: string; key: string; value: string }>;
  };
  expect(payload.features).toContainEqual({
    source: 'js-global',
    key: 'descriptor',
    value: 'remix-framework',
  });
  expect(invoked).toBe(false);
});

test('a `$` alias alone is not a jQuery signal; the jQuery descriptor still matches', () => {
  const cleanup: Array<[string, PropertyDescriptor | undefined]> = [];
  const define = (name: string, value: unknown) => {
    cleanup.push([name, Object.getOwnPropertyDescriptor(globalThis, name)]);
    Object.defineProperty(globalThis, name, { configurable: true, value });
  };
  try {
    define('$', function dollarAlias() {});
    let payload = mainWorldDescriptorProbe() as {
      features: Array<{ source: string; key: string; value: string }>;
    };
    expect(payload.features).not.toContainEqual(
      expect.objectContaining({ value: 'jquery-global' }),
    );

    define('jQuery', function jQuery() {});
    payload = mainWorldDescriptorProbe() as {
      features: Array<{ source: string; key: string; value: string }>;
    };
    expect(payload.features).toContainEqual({
      source: 'js-global',
      key: 'descriptor',
      value: 'jquery-global',
    });
  } finally {
    for (const [name, descriptor] of cleanup.reverse()) {
      if (descriptor) Object.defineProperty(globalThis, name, descriptor);
      else Reflect.deleteProperty(globalThis, name);
    }
  }
});

test('probe results are only valid as fixed descriptor payloads', () => {
  const valid = { features: [{ source: 'js-global', key: 'descriptor', value: 'react-global' }] };
  expect(isValidDescriptorProbeResult(valid)).toBe(true);
  expect(isValidDescriptorProbeResult({ features: [] })).toBe(true);
  for (const invalid of [
    undefined,
    null,
    'features',
    {},
    { features: 'react-global' },
    { features: [undefined] },
    { features: [{ source: 'page', key: 'descriptor', value: 'react-global' }] },
    { features: [{ source: 'js-global', key: 'marker', value: 'react-global' }] },
    { features: [{ source: 'js-global', key: 'descriptor', value: 42 }] },
    { features: [{ source: 'js-global', key: 'descriptor', value: 'react-global', extra: true }] },
  ]) {
    expect(isValidDescriptorProbeResult(invalid)).toBe(false);
  }
});

test('Drupal session cookie names must be exactly 32 hex characters', async () => {
  const { Window } = await import('happy-dom');
  const window = new Window({ url: 'https://fixture.test/' });
  // sess + 12 hex matched the previous loose pattern and must no longer match.
  window.document.cookie = 'sessabcdefgh=OLD_PATTERN_CANARY';
  window.document.cookie = `SESS${'a'.repeat(32)}=COOKIE_VALUE_CANARY`;
  window.document.cookie = `SSESS${'b'.repeat(32)}=COOKIE_VALUE_CANARY`;
  window.document.cookie = `SESS${'c'.repeat(31)}=TOO_SHORT_CANARY`;
  Object.defineProperty(globalThis, 'document', { configurable: true, value: window.document });
  Object.defineProperty(globalThis, 'location', { configurable: true, value: window.location });
  Object.defineProperty(globalThis, 'NodeFilter', { configurable: true, value: window.NodeFilter });
  try {
    const result = CollectorPayloadSchema.parse(isolatedCollector());
    // SESS... and SSESS... dedupe to the single fixed token; loose/short names emit nothing.
    expect(result.features).toEqual([
      { source: 'cookie-name', key: 'name', value: 'drupal-session-cookie' },
    ]);
    expect(result.sources['cookie-name']).toBe('available');
    expect(JSON.stringify(result)).not.toContain('OLD_PATTERN_CANARY');
    expect(JSON.stringify(result)).not.toContain('TOO_SHORT_CANARY');
  } finally {
    await window.happyDOM.abort();
  }
});
