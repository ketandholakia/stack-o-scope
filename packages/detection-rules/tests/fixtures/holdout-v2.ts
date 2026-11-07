/** Independently authored v2 holdout. It is isolated from the calibration fixture module. */
export interface HoldoutCase {
  readonly name: string;
  readonly markup: string;
  readonly expected: readonly string[];
  readonly kind: 'positive' | 'mixed' | 'absent' | 'misleading';
  readonly expectedVersions?: Readonly<Record<string, string>>;
}

export const holdoutV2: readonly HoldoutCase[] = [
  {
    name: 'editorial CMS page with standard footer',
    markup:
      '<!doctype html><html><head><meta name="generator" content="WordPress 6.8.1"><title>Field notes</title></head><body><main><article><h1>Field notes</h1></article></main><footer>Copyright</footer></body></html>',
    expected: ['wordpress'],
    kind: 'positive',
    expectedVersions: { wordpress: '6.8.1' },
  },
  {
    name: 'Joomla document with its default generator metadata',
    markup:
      '<!doctype html><html><head><meta charset="utf-8"><meta name="generator" content="Joomla! - Open Source Content Management"><title>Community calendar</title></head><body><header>Events</header><main>Listings</main></body></html>',
    expected: ['joomla'],
    kind: 'positive',
  },
  {
    name: 'versioned jQuery loaded from a vendor directory',
    markup:
      '<!doctype html><html><head><title>Legacy account portal</title></head><body><main>Account overview</main><script defer src="/vendor/jquery-3.7.1.min.js?build=public"></script></body></html>',
    expected: ['jquery'],
    kind: 'positive',
  },
  {
    name: 'Bootstrap stylesheet from a public package CDN',
    markup:
      '<!doctype html><html><head><link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/bootstrap@5.3.4/dist/css/bootstrap.min.css"><title>Schedule</title></head><body><main><h1>Schedule</h1></main></body></html>',
    expected: ['bootstrap'],
    kind: 'positive',
  },
  {
    name: 'client-mounted Vue application in a content page',
    markup:
      '<!doctype html><html><head><title>Release notes</title></head><body><header>Documentation</header><main data-v-app><h1>Release notes</h1><p>Version history</p></main></body></html>',
    expected: ['vue'],
    kind: 'positive',
  },
  {
    name: 'Next Pages Router shell with hashed static chunk',
    markup:
      '<!doctype html><html><head><title>Product guide</title><script defer src="/_next/static/chunks/pages/guide-93a12.js"></script></head><body><div id="__next"><main><h1>Product guide</h1></main></div></body></html>',
    expected: ['nextjs'],
    kind: 'positive',
  },
  {
    name: 'GTM container loader with a distinct container identifier',
    markup:
      '<!doctype html><html><head><title>Campaign site</title><script async src="https://www.googletagmanager.com/gtm.js?id=GTM-Z9Y8X7"></script></head><body><main>Campaign details</main></body></html>',
    expected: ['google-tag-manager'],
    kind: 'positive',
  },
  {
    name: 'Google tag loader configured for an Ads destination',
    markup:
      '<!doctype html><html><head><title>Service information</title><script async src="https://www.googletagmanager.com/gtag/js?id=AW-123456789"></script></head><body><main>Service details</main></body></html>',
    expected: ['google-tag'],
    kind: 'positive',
  },
  {
    name: 'mixed WordPress site with independent frontend assets',
    markup:
      '<!doctype html><html><head><meta name="generator" content="WordPress 6.8.2"><link rel="stylesheet" href="/assets/bootstrap.min.css"></head><body><main><article>News</article></main><script src="/vendor/jquery-3.7.1.min.js"></script></body></html>',
    expected: ['wordpress', 'jquery', 'bootstrap'],
    kind: 'mixed',
    expectedVersions: { wordpress: '6.8.2' },
  },
  {
    name: 'mixed Vue interface with legacy UI assets',
    markup:
      '<!doctype html><html><head><link rel="stylesheet" href="https://static.example.test/ui/bootstrap.min.css"></head><body><div data-v-app><h1>Inventory</h1></div><script src="https://static.example.test/vendor/jquery-3.6.4.min.js"></script></body></html>',
    expected: ['vue', 'jquery', 'bootstrap'],
    kind: 'mixed',
  },
  {
    name: 'plain article mentions products only in copy',
    markup:
      '<!doctype html><html><head><title>Technology history</title><meta name="description" content="WordPress, Joomla, React, Vue, Bootstrap, Google tag"></head><body><main><p>Drupal, Shopify, Next.js, jQuery and GTM are discussed in this article.</p></main></body></html>',
    expected: [],
    kind: 'absent',
  },
  {
    name: 'lookalike host and filenames do not establish vendor assets',
    markup:
      '<!doctype html><html><head><link rel="stylesheet" href="https://assets.example.test/bootstrap.min.css"><script src="https://analytics.example.test/gtag/js?id=G-FAKE"></script></head><body><script src="https://www.googletagmanager.com.evil.test/gtm.js?id=GTM-FAKE"></script><main>Plain HTML</main></body></html>',
    expected: [],
    kind: 'misleading',
  },
] as const;

/** Frozen result before Bootstrap was narrowed after this holdout exposed a basename false positive. */
export const frozenHoldoutV2Results = {
  fixtures: 12,
  tp: 13,
  fp: 1,
  fn: 0,
  tn: 82,
  precision: 13 / 14,
  observableRecall: 1,
  falsePositiveRate: 1 / 83,
  reportedVersions: 2,
  correctReportedVersions: 2,
  unknownVersions: 12,
  unknownVersionRate: 12 / 14,
  falseHighConfidence: 0,
  finding: 'bootstrap matched the bootstrap.min.css basename on an unrelated host',
} as const;
