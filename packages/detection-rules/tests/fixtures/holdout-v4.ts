import type { HoldoutCase } from './holdout-v2.js';

/** Fresh corpus after Nuxt, Shopify, and WooCommerce were researched and added. */
export const holdoutV4: readonly HoldoutCase[] = [
  {
    name: 'WordPress neighborhood publication',
    markup:
      '<!doctype html><html><head><meta name="generator" content="WordPress 6.9.1"><title>Neighborhood journal</title></head><body><article><h1>Neighborhood journal</h1></article></body></html>',
    expected: ['wordpress'],
    kind: 'positive',
    expectedVersions: { wordpress: '6.9.1' },
  },
  {
    name: 'Joomla public library calendar',
    markup:
      '<!doctype html><html><head><meta name="generator" content="Joomla! - Open Source Content Management"><title>Library events</title></head><body><main>Upcoming events</main></body></html>',
    expected: ['joomla'],
    kind: 'positive',
  },
  {
    name: 'jQuery asset on an educational resource page',
    markup:
      '<!doctype html><html><head><title>Learning resources</title></head><body><main>Resources</main><script src="/shared/jquery-3.7.1.min.js"></script></body></html>',
    expected: ['jquery'],
    kind: 'positive',
  },
  {
    name: 'Bootstrap official versioned CSS include',
    markup:
      '<!doctype html><html><head><title>Community guide</title><link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/bootstrap@5.3.8/dist/css/bootstrap.css"></head><body><main>Guide</main></body></html>',
    expected: ['bootstrap'],
    kind: 'positive',
    expectedVersions: { bootstrap: '5.3.8' },
  },
  {
    name: 'Vue client app mounted into its documented marker',
    markup:
      '<!doctype html><html><head><title>Trip planner</title></head><body><main data-v-app><h1>Trip planner</h1></main></body></html>',
    expected: ['vue'],
    kind: 'positive',
  },
  {
    name: 'Next.js Pages Router document root',
    markup:
      '<!doctype html><html><head><title>Public notice</title></head><body><div id="__next"><main><h1>Public notice</h1></main></div></body></html>',
    expected: ['nextjs'],
    kind: 'positive',
  },
  {
    name: 'Google Tag Manager installation loader',
    markup:
      '<!doctype html><html><head><title>Information service</title><script src="https://www.googletagmanager.com/gtm.js?id=GTM-H4J5K6"></script></head><body><main>Information</main></body></html>',
    expected: ['google-tag-manager'],
    kind: 'positive',
  },
  {
    name: 'Google tag loader for an Ads destination',
    markup:
      '<!doctype html><html><head><title>Service portal</title><script src="https://www.googletagmanager.com/gtag/js?id=AW-246813579"></script></head><body><main>Portal</main></body></html>',
    expected: ['google-tag'],
    kind: 'positive',
  },
  {
    name: 'Nuxt default root container',
    markup:
      '<!doctype html><html><head><title>Travel journal</title></head><body><div id="__nuxt"><main><h1>Travel journal</h1></main></div></body></html>',
    expected: ['nuxt'],
    kind: 'positive',
  },
  {
    name: 'Shopify section wrapper with documented id and class convention',
    markup:
      '<!doctype html><html><head><title>Maker shop</title></head><body><div id="shopify-section-header" class="shopify-section"><header>Maker shop</header></div><div id="shopify-section-main" class="shopify-section"><main>Products</main></div></body></html>',
    expected: ['shopify'],
    kind: 'positive',
  },
  {
    name: 'WooCommerce canonical frontend script and stylesheet pair',
    markup:
      '<!doctype html><html><head><title>Goods catalog</title><link rel="stylesheet" href="/wp-content/plugins/woocommerce/assets/css/woocommerce.css?ver=10.2.0"></head><body><main>Catalog</main><script src="/wp-content/plugins/woocommerce/assets/js/frontend/woocommerce.min.js?ver=10.2.0"></script></body></html>',
    expected: ['woocommerce'],
    kind: 'positive',
  },
  {
    name: 'WordPress store combines WooCommerce assets and Shopify-free theme',
    markup:
      '<!doctype html><html><head><meta name="generator" content="WordPress 6.9.2"><link rel="stylesheet" href="/wp-content/plugins/woocommerce/assets/css/woocommerce.css"></head><body><article>Store story</article><script src="/wp-content/plugins/woocommerce/assets/js/frontend/woocommerce.js"></script></body></html>',
    expected: ['wordpress', 'woocommerce'],
    kind: 'mixed',
    expectedVersions: { wordpress: '6.9.2' },
  },
  {
    name: 'Nuxt travel planner with a Vue-mounted island',
    markup:
      '<!doctype html><html><head><title>Route planner</title></head><body><div id="__nuxt"><main data-v-app><h1>Route planner</h1></main></div></body></html>',
    expected: ['nuxt', 'vue'],
    kind: 'mixed',
  },
  {
    name: 'plain accessibility article mentions platform names only in prose',
    markup:
      '<!doctype html><html><head><title>Platform glossary</title></head><body><main><p>WordPress, Joomla, Vue, Nuxt, Shopify, WooCommerce, Bootstrap, and React are discussed.</p></main></body></html>',
    expected: [],
    kind: 'absent',
  },
  {
    name: 'lookalike Shopify and WooCommerce markers lack corroborating signatures',
    markup:
      '<!doctype html><html><head><link rel="stylesheet" href="/wp-content/plugins/woocommerce/assets/css/woocommerce.css"></head><body><div class="shopify-section">Imitated class only</div><script src="https://assets.example.test/woocommerce.js"></script><main>Theme preview</main></body></html>',
    expected: [],
    kind: 'misleading',
  },
] as const satisfies readonly HoldoutCase[];
