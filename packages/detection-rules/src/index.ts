import {
  CONTRACT_SCHEMA_VERSION,
  RuleRegistrySchema,
  type DetectionRule,
  type RuleRegistry,
} from '@stack-o-scope/shared';

/** Production-candidate rules limited to tokens emitted by the reviewed F02 collector. */
const ruleSpecs = [
  {
    id: 'astro',
    name: 'Astro',
    category: 'frontend',
    source: 'html-marker',
    key: 'marker',
    value: 'astro-island',
    weight: 60,
  },
  {
    id: 'gatsby',
    name: 'Gatsby',
    category: 'frontend',
    source: 'dom',
    key: 'marker',
    value: 'gatsby-root',
    weight: 55,
  },
  {
    id: 'htmx',
    name: 'htmx',
    category: 'javascript',
    source: 'script-url',
    key: 'asset',
    value: 'htmx',
    weight: 55,
  },
  {
    id: 'prestashop',
    name: 'PrestaShop',
    category: 'ecommerce',
    source: 'js-global',
    key: 'descriptor',
    value: 'prestashop-global',
    weight: 55,
  },
  {
    id: 'matomo',
    name: 'Matomo',
    category: 'analytics',
    source: 'js-global',
    key: 'descriptor',
    value: 'matomo-global',
    weight: 55,
  },
  {
    id: 'magento',
    name: 'Magento Open Source / Adobe Commerce',
    category: 'ecommerce',
    source: 'html-marker',
    key: 'marker',
    value: 'magento-add-to-cart',
    weight: 55,
  },
  {
    id: 'd3',
    name: 'D3',
    category: 'javascript',
    source: 'script-url',
    key: 'asset',
    value: 'd3',
    weight: 55,
  },
  {
    id: 'plausible',
    name: 'Plausible Analytics',
    category: 'analytics',
    source: 'script-url',
    key: 'asset',
    value: 'plausible',
    weight: 55,
  },
  {
    id: 'cloudflare-web-analytics',
    name: 'Cloudflare Web Analytics',
    category: 'analytics',
    source: 'script-url',
    key: 'asset',
    value: 'cloudflare-web-analytics',
    weight: 55,
  },
  {
    id: 'remix',
    name: 'Remix',
    category: 'frontend',
    source: 'js-global',
    key: 'descriptor',
    value: 'remix-framework',
    weight: 55,
  },
  {
    id: 'alpinejs',
    name: 'Alpine.js',
    category: 'javascript',
    source: 'script-url',
    key: 'asset',
    value: 'alpinejs',
    weight: 55,
  },
  {
    id: 'chartjs',
    name: 'Chart.js',
    category: 'javascript',
    source: 'script-url',
    key: 'asset',
    value: 'chartjs',
    weight: 55,
  },
  {
    id: 'bulma',
    name: 'Bulma',
    category: 'css',
    source: 'resource-url',
    key: 'asset',
    value: 'bulma',
    weight: 55,
  },
  {
    id: 'materialize',
    name: 'Materialize',
    category: 'css',
    source: 'resource-url',
    key: 'asset',
    value: 'materialize',
    weight: 50,
  },
  {
    id: 'uikit',
    name: 'UIkit',
    category: 'css',
    source: 'resource-url',
    key: 'asset',
    value: 'uikit',
    weight: 50,
  },
  {
    id: 'foundation',
    name: 'Foundation',
    category: 'css',
    source: 'resource-url',
    key: 'asset',
    value: 'foundation',
    weight: 50,
  },
  {
    id: 'fathom',
    name: 'Fathom Analytics',
    category: 'analytics',
    source: 'script-url',
    key: 'asset',
    value: 'fathom',
    weight: 55,
  },
  {
    id: 'wordpress',
    name: 'WordPress',
    category: 'cms',
    source: 'meta',
    key: 'generator',
    value: 'wordpress',
    weight: 60,
  },
  {
    id: 'drupal',
    name: 'Drupal',
    category: 'cms',
    source: 'meta',
    key: 'generator',
    value: 'drupal',
    weight: 60,
  },
  {
    id: 'joomla',
    name: 'Joomla',
    category: 'cms',
    source: 'meta',
    key: 'generator',
    value: 'joomla',
    weight: 60,
  },
  {
    id: 'ghost',
    name: 'Ghost',
    category: 'cms',
    source: 'meta',
    key: 'generator',
    value: 'ghost',
    weight: 60,
  },
  {
    id: 'webflow',
    name: 'Webflow',
    category: 'cms',
    source: 'meta',
    key: 'generator',
    value: 'webflow',
    weight: 60,
  },
  {
    id: 'squarespace',
    name: 'Squarespace',
    category: 'cms',
    source: 'meta',
    key: 'generator',
    value: 'squarespace',
    weight: 60,
  },
  {
    id: 'wix',
    name: 'Wix',
    category: 'cms',
    source: 'meta',
    key: 'generator',
    value: 'wix',
    weight: 60,
  },
  {
    id: 'typo3',
    name: 'TYPO3',
    category: 'cms',
    source: 'meta',
    key: 'generator',
    value: 'typo3',
    weight: 60,
  },
  {
    id: 'vue',
    name: 'Vue',
    category: 'frontend',
    source: 'html-marker',
    key: 'marker',
    value: 'vue-root',
    weight: 50,
  },
  {
    id: 'angular',
    name: 'Angular',
    category: 'frontend',
    source: 'html-marker',
    key: 'marker',
    value: 'angular-root',
    weight: 50,
  },
  {
    id: 'nextjs',
    name: 'Next.js',
    category: 'frontend',
    source: 'dom',
    key: 'marker',
    value: 'nextjs-root',
    weight: 50,
  },
  {
    id: 'nuxt',
    name: 'Nuxt',
    category: 'frontend',
    source: 'dom',
    key: 'marker',
    value: 'nuxt-root',
    weight: 50,
  },
  {
    id: 'jquery',
    name: 'jQuery',
    category: 'javascript',
    source: 'script-url',
    key: 'asset',
    value: 'jquery',
    weight: 50,
  },
  {
    id: 'backbone',
    name: 'Backbone.js',
    category: 'javascript',
    source: 'js-global',
    key: 'descriptor',
    value: 'backbone-global',
    weight: 55,
  },
  {
    id: 'lodash',
    name: 'Lodash',
    category: 'javascript',
    source: 'script-url',
    key: 'asset',
    value: 'lodash',
    weight: 50,
  },
  {
    id: 'bootstrap',
    name: 'Bootstrap',
    category: 'css',
    source: 'resource-url',
    key: 'asset',
    value: 'bootstrap',
    weight: 50,
  },
  {
    id: 'shopify',
    name: 'Shopify',
    category: 'ecommerce',
    source: 'css',
    key: 'marker',
    value: 'shopify-section',
    weight: 50,
  },
  {
    id: 'google-tag-manager',
    name: 'Google Tag Manager',
    category: 'analytics',
    source: 'script-url',
    key: 'asset',
    value: 'google-tag-manager',
    weight: 50,
  },
  {
    id: 'google-tag',
    name: 'Google tag',
    category: 'analytics',
    source: 'script-url',
    key: 'asset',
    value: 'google-tag',
    weight: 50,
  },
] as const;

// Only these have a primary source that establishes the emitted browser artifact/token.
// Others remain disabled until signatures are supported by direct primary evidence.
const independentlySupported = new Set([
  'astro',
  'gatsby',
  'htmx',
  'prestashop',
  'matomo',
  'angular',
  'drupal',
  'typo3',
  'magento',
  'd3',
  'plausible',
  'remix',
  'alpinejs',
  'chartjs',
  'bulma',
  // Materialize: official dist artifact verified — dist/css/materialize(.min).css.
  'materialize',
  // UIkit: official dist artifact verified — dist/css/uikit(.min).css.
  'uikit',
  'fathom',
  'umami',
  'cloudflare-web-analytics',
  'wordpress',
  'joomla',
  'jquery',
  'bootstrap',
  'vue',
  'nextjs',
  'nuxt',
  'shopify',
  'woocommerce',
  'google-tag-manager',
  'google-tag',
  // Ghost: core renderer verified 2026-11-10 — ghost_head.js emits `Ghost <version>`.
  'ghost',
  // Backbone: library source verified 2026-11-11 — backbone.js UMD assigns root.Backbone.
  'backbone',
  // Lodash: official distribution script artifact (dist/lodash.min.js); the shared `_`
  // global is deliberately NOT probed because Underscore.js claims it too.
  'lodash',
  // Three.js: legacy UMD build assigns (globalThis||self).THREE; ESM script tags covered
  // by the script-asset condition.
  'three',
  // Webflow: vendor site verified 2026-11-11 — webflow.com emits "Webflow".
  'webflow',
  // Wix: vendor site verified 2026-11-11 — wix.com emits "Wix.com Website Builder";
  // the collector signature was corrected to the observed token.
  'wix',
  // Squarespace: customer-site emission confirmed via multiple secondary sources;
  // vendor-site observation showed no generator tag (disclosed in provenance).
  'squarespace',
  // Foundation: cdnjs artifact verified 2026-11-13 — foundation.min.css.
  'foundation',
  // React: UMD distribution verified 2026-11-11 — react@18.3.1/umd/react.production.min.js
  // assigns c.React = {} where c = globalThis||self. React 19 dropped UMD builds (ESM-only),
  // so the descriptor detects UMD-loaded React; the script-asset condition covers ESM script
  // tags; the legacy data-reactroot marker is retained at a lower weight.
  'react',
]);

const rules: DetectionRule[] = ruleSpecs.map(
  (spec) =>
    ({
      schemaVersion: CONTRACT_SCHEMA_VERSION,
      id: `builtin-${spec.id}`,
      revision: 1,
      enabled: independentlySupported.has(spec.id),
      technology: { id: spec.id, name: spec.name, category: spec.category },
      require: 'all',
      conditions: [
        {
          id: `${spec.id}-observable`,
          source: spec.source,
          key: spec.key,
          operator: 'equals',
          value: spec.value,
          caseSensitive: false,
          strength: 'specific',
          weight: spec.weight,
        },
      ],
      exclude: [],
      conflictsWith: [],
    }) as DetectionRule,
);

rules.push({
  schemaVersion: CONTRACT_SCHEMA_VERSION,
  id: 'builtin-woocommerce',
  revision: 1,
  enabled: true,
  technology: { id: 'woocommerce', name: 'WooCommerce', category: 'ecommerce' },
  require: 'all',
  conditions: [
    {
      id: 'woocommerce-frontend-script',
      source: 'script-url',
      key: 'asset',
      operator: 'equals',
      value: 'woocommerce-script',
      caseSensitive: false,
      strength: 'specific',
      weight: 35,
    },
    {
      id: 'woocommerce-frontend-style',
      source: 'resource-url',
      key: 'asset',
      operator: 'equals',
      value: 'woocommerce-style',
      caseSensitive: false,
      strength: 'specific',
      weight: 35,
    },
  ],
  exclude: [],
  conflictsWith: [],
});

rules.push({
  schemaVersion: CONTRACT_SCHEMA_VERSION,
  id: 'builtin-umami',
  revision: 1,
  enabled: true,
  technology: { id: 'umami', name: 'Umami Analytics', category: 'analytics' },
  require: 'all',
  conditions: [
    {
      id: 'umami-script-attribute',
      source: 'script-url',
      key: 'asset',
      operator: 'equals',
      value: 'umami',
      caseSensitive: false,
      strength: 'specific',
      weight: 30,
    },
    {
      id: 'umami-global-descriptor',
      source: 'js-global',
      key: 'descriptor',
      operator: 'equals',
      value: 'umami-global',
      caseSensitive: false,
      strength: 'specific',
      weight: 35,
    },
  ],
  exclude: [],
  conflictsWith: [],
});

rules.push({
  schemaVersion: CONTRACT_SCHEMA_VERSION,
  id: 'builtin-three',
  revision: 1,
  enabled: true,
  technology: { id: 'three', name: 'Three.js', category: 'javascript' },
  require: 'any',
  conditions: [
    {
      id: 'three-global-descriptor',
      source: 'js-global',
      key: 'descriptor',
      operator: 'equals',
      value: 'three-global',
      caseSensitive: false,
      strength: 'specific',
      weight: 50,
    },
    {
      id: 'three-script-asset',
      source: 'script-url',
      key: 'asset',
      operator: 'equals',
      value: 'three',
      caseSensitive: false,
      strength: 'specific',
      weight: 30,
    },
  ],
  exclude: [],
  conflictsWith: [],
});

rules.push({
  schemaVersion: CONTRACT_SCHEMA_VERSION,
  id: 'builtin-react',
  revision: 1,
  enabled: true,
  technology: { id: 'react', name: 'React', category: 'frontend' },
  require: 'any',
  conditions: [
    {
      id: 'react-global-descriptor',
      source: 'js-global',
      key: 'descriptor',
      operator: 'equals',
      value: 'react-global',
      caseSensitive: false,
      strength: 'specific',
      weight: 50,
    },
    {
      id: 'react-root-marker',
      source: 'html-marker',
      key: 'marker',
      operator: 'equals',
      value: 'react-root',
      caseSensitive: false,
      strength: 'specific',
      weight: 30,
    },
    {
      id: 'react-script-asset',
      source: 'script-url',
      key: 'asset',
      operator: 'equals',
      value: 'react',
      caseSensitive: false,
      strength: 'specific',
      weight: 30,
    },
  ],
  exclude: [],
  conflictsWith: [],
});

export const catalogProvenance = {
  version: 'f04-1',
  reviewedOn: '2026-11-04',
  fixtureLicense:
    'All corpus HTML is original, minimal test-authored material; no third-party catalog or source code copied.',
  rules: {
    wordpress: {
      source: 'https://developer.wordpress.org/reference/functions/get_the_generator/',
      sourceLicense:
        'WordPress core source is GPL-2.0-or-later; no source code copied into catalog',
      rationale:
        'Primary implementation emits `<meta name="generator" content="WordPress {version}">`.',
      limitations:
        'Filterable, may be removed or spoofed; detection says the page claims WordPress, not that the full site runs it.',
    },
    astro: {
      source:
        'https://github.com/withastro/astro/blob/main/packages/astro/src/runtime/server/astro-island.ts',
      sourceLicense: 'Astro source is MIT; no source code copied into catalog',
      rationale:
        'Astro’s primary island runtime defines the `<astro-island>` custom element and consumes its component URL and client directive attributes; collector emits a fixed marker only when the exact element has both `component-url` and `client` attributes.',
      limitations:
        'Astro pages without hydrated islands are missed; attributes can be imitated. This reports declared island markup, not successful JavaScript loading, hydration, or execution. No attribute values are retained.',
    },
    gatsby: {
      source:
        'https://github.com/gatsbyjs/gatsby/blob/master/packages/gatsby/cache-dir/default-html.js',
      sourceLicense: 'Gatsby source is MIT; no source code copied into catalog',
      rationale:
        'Gatsby’s default HTML renderer emits the application container with exact ID `___gatsby`; official custom-HTML guidance identifies that target container as required for application startup. Collector emits only the fixed `gatsby-root` marker.',
      limitations:
        'Custom html.js can change or omit the required container and cause misses; an arbitrary page can imitate the ID. This identifies declared Gatsby-shaped markup, not successful script loading or app execution.',
    },
    htmx: {
      source: 'https://github.com/bigskysoftware/htmx/blob/master/README.md',
      sourceLicense: 'htmx is 0BSD; no source code copied into catalog',
      rationale:
        'The primary project README provides the jsDelivr include at `cdn.jsdelivr.net/npm/htmx.org@{version}/dist/htmx.min.js`; the collector accepts only that exact host, numeric versioned package path, and the documented unminified/minified script filenames.',
      limitations:
        'Self-hosted, bundled, alternate-CDN, and proxy forms are missed; a matching script reference does not establish successful load, execution, or use. Only the bounded numeric package version and a fixed asset token are retained; query and fragment are discarded.',
    },
    prestashop: {
      source:
        'https://github.com/PrestaShop/PrestaShop/blob/develop/classes/controller/FrontController.php',
      sourceLicense: 'PrestaShop source is OSL-3.0; no source code copied into catalog',
      rationale:
        'PrestaShop FrontController registers a `prestashop` frontend object through `Media::addJsDef`; the core JS-definition pipeline exposes those named definitions to the storefront. The main-world collector checks only for the own-property descriptor and never invokes a getter or reads the value.',
      limitations:
        'Themes/modules may suppress or replace the definition, and unrelated code can create the same global. The presence does not prove commerce is enabled or the global value is usable; no object fields, values, or page text are collected.',
    },
    matomo: {
      source: 'https://developer.matomo.org/guides/tracking-javascript-guide',
      sourceLicense: 'Matomo developer documentation terms; factual reference only',
      rationale:
        'Matomo’s official JavaScript tracking snippet initializes the queue using `var _paq = window._paq = window._paq || []`. The main-world probe checks only the own-property descriptor for `_paq`; it does not access the queue or invoke any page code.',
      limitations:
        'The queue can be created without loading Matomo, and unrelated code could imitate it; descriptor presence indicates a declared integration convention, not executed tracking or analytics configuration. Queue contents and tracker/site identifiers are never collected.',
    },
    drupal: {
      source:
        'https://api.drupal.org/api/drupal/core!modules!system!system.module/function/system_page_attachments/11.x',
      sourceLicense: 'Drupal core is GPL-2.0-or-later; no source text copied into catalog',
      rationale:
        'Drupal core `system_page_attachments()` attaches a generator meta element with content `Drupal {major} (https://www.drupal.org)`. The existing collector matches the fixed Drupal product prefix and retains only its bounded numeric version token.',
      limitations:
        'Modules may remove or override the generator tag, and arbitrary pages can imitate it. This is an explicit page generator claim, not proof that Drupal powers the entire site; only the bounded version is retained.',
    },
    joomla: {
      source:
        'https://github.com/joomla/joomla-cms/blob/5.4-dev/libraries/src/Document/Renderer/Html/MetasRenderer.php',
      sourceLicense: 'Joomla core is GPL-2.0-or-later; no source code copied into catalog',
      rationale:
        'The primary HTML head renderer emits the document generator as meta name=generator; core defaults that value to “Joomla! - Open Source Content Management”. Collector recognizes only that canonical phrase plus the known Joomla name/version grammar.',
      limitations:
        'Generator can be changed, removed, or spoofed. The canonical default contains no version, so that detection remains version-unknown.',
    },
    ghost: {
      source:
        'https://github.com/TryGhost/Ghost/blob/main/ghost/core/frontend/helpers/ghost_head.js',
      sourceLicense: 'Ghost core is MIT; factual reference to the emitted markup only',
      rationale:
        'Core renderer verified 2026-11-10: ghost_head.js renders `<meta name="generator" content="Ghost \' + safeVersion + \'">`, matching the collector token `ghost` plus a bounded numeric version. Corroborated by docs.ghost.org ({{ghost_head}} outputs the generator tag).',
      limitations:
        'Themes may omit {{ghost_head}} or replace the whole head, and code injection can imitate the tag; a Ghost mention in page text is not evidence. The version grammar rejects prerelease suffixes.',
    },
    backbone: {
      source: 'https://github.com/jashkenas/backbone/blob/master/backbone.js',
      sourceLicense: 'Backbone is MIT; factual reference to the UMD global assignment only',
      rationale:
        'Library source verified 2026-11-11: the browser-global UMD path assigns `root.Backbone = factory(root, {}, root._, ...)`, establishing the exact global name `Backbone`. Corroborated by backbonejs.org API documentation, which documents the Backbone namespace throughout.',
      limitations:
        'Any page can define a Backbone global (spoofable); descriptor presence never implies execution or use. Backbone.VERSION exists but values are never read, so detection stays version-unknown.',
    },
    lodash: {
      source: 'https://github.com/lodash/lodash/tree/4.17.21/dist',
      sourceLicense: 'Lodash is MIT; factual reference to the distribution artifact naming only',
      rationale:
        'Official distribution verified 2026-11-11: the released script artifacts are named lodash.js / lodash.min.js, matching the jQuery-parity filename rule. The shared `_` global is deliberately not probed: Underscore.js assigns the same name, so a `_` descriptor cannot distinguish the two libraries.',
      limitations:
        'Filename-based matching is weaker than emitter evidence; bundlers that rename the artifact defeat it. Version stays unknown (dist filenames carry no version).',
    },
    three: {
      source: 'https://github.com/mrdoob/three.js/blob/r128/build/three.min.js',
      sourceLicense:
        'Three.js is MIT; factual reference to the UMD global assignment and artifact naming only',
      rationale:
        'Library source verified 2026-11-11: the legacy UMD build assigns `(globalThis||self).THREE = {}`, and the official build artifacts are three.js / three.min.js / three.module.js. Two independent specific signals (descriptor presence, script filename) with require-any.',
      limitations:
        'Modern ESM-only usage without a script tag or global is invisible; any page can define a THREE global (spoofable); version stays unknown.',
    },
    webflow: {
      source: 'https://webflow.com/',
      sourceLicense: 'Vendor production page; factual observation of the emitted generator tag',
      rationale:
        'Vendor site verified 2026-11-11 via rendered-head inspection: webflow.com emits `<meta name="generator" content="Webflow">`, matching the registered token. Corroborated by widespread customer-site reports.',
      limitations:
        'The vendor can change or remove its own generator tag; customer sites with removed head tags are missed. Custom head code can imitate the token.',
    },
    wix: {
      source: 'https://www.wix.com/',
      sourceLicense: 'Vendor production page; factual observation of the emitted generator tag',
      rationale:
        'Vendor site verified 2026-11-11 via rendered-head inspection: wix.com emits `<meta name="generator" content="Wix.com Website Builder">`. The registered signature was corrected from the fabricated `Wix`/`Wix.com <version>` form to this observed token.',
      limitations:
        'The vendor can change or remove its own generator tag; custom head code can imitate the token. Version is not part of the observed output and stays unknown.',
    },
    squarespace: {
      source: 'https://www.squarespace.com/',
      sourceLicense: 'Vendor production pages; factual observation only',
      rationale:
        'Customer-site emission confirmed via multiple consistent secondary fingerprint sources (2026-11-13): Squarespace customer sites emit `<meta name="generator" content="Squarespace">`. Vendor\u2019s own site (squarespace.com) does NOT emit a generator tag — this is disclosed. The collector regex `^squarespace(?:\\s+v)?$` matches the reported token.',
      limitations:
        'Evidence is customer-site emission via secondary sources, not vendor-site observation. The vendor can change or remove the tag. Version is bounded by the grammar; version-unknown for unversioned sites.',
    },
    foundation: {
      source: 'https://cdnjs.cloudflare.com/ajax/libs/foundation/6.9.0/css/foundation.min.css',
      sourceLicense:
        'Foundation is MIT; factual reference to the distribution artifact naming only',
      rationale:
        'CDN artifact verified 2026-11-13: foundation.min.css is hosted on cdnjs under the official foundation distribution. The collector recognizes the minified and unminified basenames on any host.',
      limitations:
        'Production sites typically compile CSS into their own stylesheet, so the original dist filename is rarely preserved. Detection coverage is low in practice. A declared stylesheet does not prove it loaded or was used.',
    },
    typo3: {
      source:
        'https://github.com/TYPO3/typo3/blob/main/typo3/sysext/core/Classes/Page/PageRenderer.php',
      sourceLicense: 'TYPO3 core is GPL-2.0-or-later; no source text copied into catalog',
      rationale:
        'Current TYPO3 core `PageRenderer` sets the default generator meta tag to exact value `TYPO3 CMS` in its constructor and includes API-managed meta tags in frontend rendering. Collector matches only this exact default claim and emits the normalized product token.',
      limitations:
        'Integrators may replace or remove the tag, and arbitrary pages can imitate it. No version is exposed by the default string; this identifies the page’s generator assertion, not guaranteed TYPO3 deployment.',
    },
    magento: {
      source:
        'https://github.com/magento/magento2/blob/2.4-develop/app/code/Magento/Catalog/view/frontend/templates/product/list.phtml',
      sourceLicense: 'Magento source is OSL-3.0; no source text copied into catalog',
      rationale:
        'Magento core product-list rendering emits a form with exact `data-role="tocart-form"` and a `data-mage-init` attribute. Collector requires both on a FORM, checks the role against a fixed literal, checks only initializer-attribute presence, and emits a fixed marker; it never reads initializer JSON or form values.',
      limitations:
        'This identifies the core Magento catalog add-to-cart markup convention only; custom themes may omit it, while unrelated code can imitate it. No product/SKU/form data or initializer contents are collected. It does not prove commerce is active, JavaScript loaded, or the form works; no version is directly established.',
    },
    d3: {
      source: 'https://d3js.org/getting-started',
      sourceLicense: 'D3 project is ISC; documentation factual reference only',
      rationale:
        'Official D3 getting-started documents both the browser UMD `<script src="https://cdn.jsdelivr.net/npm/d3@7">` include and an ES module CDN path `https://cdn.jsdelivr.net/npm/d3@7/+esm`. Collector recognizes only exact jsDelivr D3 package include paths and retains the bounded major version from the versioned package path.',
      limitations:
        'Only these documented CDN forms are recognized; npm bundles, self-hosting, other CDNs, and submodule-only imports are missed. A declared URL does not establish load or execution. The observed major is package URL metadata, not runtime version verification.',
    },
    plausible: {
      source: 'https://plausible.io/docs/proxy/guides/nginx',
      sourceLicense: 'Plausible documentation terms; factual URL convention only',
      rationale:
        'Plausible’s official integration docs show the account-specific script path at `https://plausible.io/js/pa-XXXXX.js`. Collector recognizes only that host and the constrained `/js/pa-{alphanumeric}.js` shape, emits a constant token, and discards the identifier/path.',
      limitations:
        'Self-hosted/proxied scripts and alternative versions are missed; the account-specific identifier is inspected only to match shape and never emitted. A declared reference does not prove the script loaded or analytics ran; another site can imitate it.',
    },
    remix: {
      source:
        'https://github.com/remix-run/remix/blob/remix%402.17.5/packages/remix-react/components.tsx',
      sourceLicense: 'Remix source is MIT; no source code copied into catalog',
      rationale:
        'Remix 2.17.5 `<Scripts>` emits `window.__remixContext` for static server context and `window.__remixRouteModules` in its route module bootstrap. MAIN-world probe requires own-property descriptors for both exact names, emits one fixed correlated marker, and never reads either global’s value.',
      limitations:
        'The pair may be absent in SPA/no-Scripts/custom entry output and can be imitated. It identifies this documented Remix 2 browser bootstrap convention, not successful loading, execution, or a current React Router framework app. No serialized loader data or module values are inspected.',
    },
    alpinejs: {
      source: 'https://alpinejs.dev/start-here',
      sourceLicense: 'Alpine.js project source/docs are MIT; documentation convention only',
      rationale:
        'Official Start Here documents the browser script `https://cdn.jsdelivr.net/npm/alpinejs@3.x.x/dist/cdn.min.js`. Collector recognizes only the exact jsDelivr package and CDN distribution file, retaining up to three numeric version components.',
      limitations:
        'Only documented jsDelivr CDN script URLs are recognized; unpkg, self-hosted, bundled, and alternate builds are missed. A reference does not prove load or initialization; path can be imitated.',
    },
    chartjs: {
      source: 'https://www.chartjs.org/docs/latest/getting-started',
      sourceLicense: 'Chart.js project is MIT; documentation convention only',
      rationale:
        'Official quick start uses `<script src="https://cdn.jsdelivr.net/npm/chart.js"></script>`, while integration docs identify the UMD distribution as `dist/chart.umd.min.js`. Collector accepts only the jsDelivr Chart.js UMD path, with an optional bounded numeric package version.',
      limitations:
        'Other CDNs, bundlers, and alternate package subpaths are missed. The documented unversioned package URL has unknown version. Declared URL does not prove loading, execution, or chart creation.',
    },
    bulma: {
      source: 'https://versions.bulma.io/0.9.4/documentation/overview/start',
      sourceLicense: 'Bulma project is MIT; documentation convention only',
      rationale:
        'Official Bulma 0.9.4 installation documentation provides the versioned jsDelivr stylesheet path `/npm/bulma@0.9.4/css/bulma.min.css`. Collector recognizes only this package/file shape on jsDelivr and retains a bounded numeric version.',
      limitations:
        'The source is explicitly version 0.9.4 documentation; later versions or files outside this shape may be missed. Other CDNs and compiled/self-hosted CSS are missed. A declared stylesheet does not prove it loaded or was used.',
    },
    materialize: {
      source: 'https://github.com/materializecss/materialize',
      sourceLicense:
        'Materialize is MIT; factual reference to the distribution artifact naming only',
      rationale:
        'Official distribution verified 2026-11-11: the released stylesheet artifacts are materialize.css / materialize.min.css under dist/css/. The collector recognizes the minified and unminified basenames on any host.',
      limitations:
        'Production sites typically compile CSS into their own stylesheet, so the original dist filename is rarely preserved. Detection coverage is low in practice. A declared stylesheet does not prove it loaded or was used.',
    },
    uikit: {
      source: 'https://github.com/uikit/uikit',
      sourceLicense: 'UIkit is MIT; factual reference to the distribution artifact naming only',
      rationale:
        'Official distribution verified 2026-11-11: the released stylesheet artifact is uikit.css under dist/css/. The collector recognizes the unminified basename on any host.',
      limitations:
        'Production sites typically compile CSS into their own stylesheet, so the original dist filename is rarely preserved. Detection coverage is low in practice. A declared stylesheet does not prove it loaded or was used.',
    },
    fathom: {
      source: 'https://usefathom.com/docs/script/embed',
      sourceLicense:
        'Fathom documentation terms; only the public integration URL convention is referenced',
      rationale:
        'Fathom’s official embed instructions use the exact script URL `https://cdn.usefathom.com/script.js`. Collector matches only this script host/path and emits a fixed token. It does not inspect the `data-site` identifier or other attributes.',
      limitations:
        'Custom domains/proxies, self-hosting, and script rewrites are missed. A reference can be copied or blocked and does not prove analytics loads or records data. No version is present in this URL.',
    },
    umami: {
      source: 'https://docs.umami.is/docs/tracker-configuration',
      sourceLicense:
        'Umami repository is MIT; only the documented attribute convention is referenced',
      rationale:
        'The official tracker configuration documents the product-specific `data-website-id` attribute on its script element, and tracker-function docs expose `umami.track`. Detection requires both script-element attribute presence and an own-property descriptor for the `umami` global. Neither attribute nor global values are read; configurable URLs are not used as a signature.',
      limitations:
        'Unrelated use of the attribute alone, or an unrelated `umami` property alone, does not match; a page can deliberately imitate both. Custom wrappers that omit either observable are missed. The pair is evidence of a declared/initialized integration, not proof of successful analytics transmission. Version is unavailable.',
    },
    'cloudflare-web-analytics': {
      source:
        'https://developers.cloudflare.com/web-analytics/data-metrics/data-origin-and-collection/',
      sourceLicense:
        'Cloudflare documentation terms; only the public beacon URL convention is referenced',
      rationale:
        'Cloudflare documents its Web Analytics performance beacon at the exact URL `https://static.cloudflareinsights.com/beacon.min.js`; the collector recognizes only that exact script host and path and emits a fixed token.',
      limitations:
        'This is evidence of a declared Cloudflare Web Analytics beacon only, not Cloudflare hosting, proxying, or other Cloudflare services; official docs describe both proxied and non-proxied sites. A reference can be copied or blocked and does not prove loading or data transmission. Custom proxy/self-hosted variants are missed; no version is reported.',
    },
    react: {
      source: 'https://unpkg.com/react@18.3.1/umd/react.production.min.js',
      sourceLicense: 'React is MIT; factual reference to the UMD global assignment only',
      rationale:
        'UMD distribution verified 2026-11-11: the official react@18.3.1 UMD build assigns `c.React = {}` where `c` falls back to `globalThis||self`, establishing the exact global name `React`. The script artifact `react.production.min.js` under the `umd/` path is established by the same distribution. The legacy `data-reactroot` marker is retained at a lower weight (SSR/legacy output only). React 19 dropped UMD builds (ESM-only, no global).',
      limitations:
        'Any page can define a React global (spoofable); descriptor presence never implies execution or use. Version stays unknown (values not read). ESM-bundled React without a UMD script tag or global is invisible.',
    },
    vue: {
      source: 'https://github.com/vuejs/core/blob/main/packages/runtime-dom/src/index.ts',
      sourceLicense: 'Vue source is MIT; no source text copied into catalog',
      rationale: 'Primary runtime sets data-v-app on the DOM container after client app.mount().',
      limitations:
        'Does not identify Vue SSR-only output or every deployment; marker can be spoofed.',
    },
    angular: {
      source:
        'https://github.com/angular/angular/blob/main/packages/core/src/render3/component_ref.ts',
      sourceLicense: 'Angular source is MIT; no source text copied into catalog',
      rationale:
        'Angular core root-view creation installs the `ng-version` root attribute; Angular DevTools also uses that attribute to recognize an Angular application. The collector emits only a fixed marker and never retains the version attribute value.',
      limitations:
        'The attribute can be removed by application code or imitated by unrelated markup; custom renderers may behave differently. No Angular version is reported, and its presence does not establish successful application startup.',
    },
    nextjs: {
      source: 'https://github.com/vercel/next.js/blob/canary/packages/next/src/server/render.tsx',
      sourceLicense: 'Next.js source is MIT; no source text copied into catalog',
      rationale:
        'Primary Pages Router renderer emits a wrapper with id=__next; the collector recognizes this exact root id.',
      limitations:
        'Pages Router coverage only; custom documents or other modes may omit it; user markup can spoof it.',
    },
    nuxt: {
      source: 'https://nuxt.com/docs/3.x/api/nuxt-config#rootid',
      sourceLicense: 'Nuxt documentation: CC BY 4.0',
      rationale:
        'Nuxt documents the default rootId as `__nuxt` and documents mounting the Vue app to `#__nuxt`; collector observes only this exact root ID.',
      limitations:
        'The root ID is configurable, spoofable, and can be absent in custom templates; this observes a declared DOM root, not successful hydration or server deployment.',
    },
    jquery: {
      source: 'https://jquery.com/download/',
      sourceLicense: 'jQuery source is MIT; no source or documentation text copied into catalog',
      rationale:
        'Official download page documents browser script artifact naming; collector recognizes the versioned jquery-*.min.js basename in script src.',
      limitations:
        'A script reference does not prove successful loading or use; renamed/bundled copies are missed.',
    },
    bootstrap: {
      source: 'https://getbootstrap.com/docs/5.3/getting-started/introduction/',
      sourceLicense:
        'Bootstrap source is MIT; docs CC BY 3.0; no source or documentation text copied into catalog',
      rationale:
        'Official Bootstrap quick-start documents the versioned jsDelivr path `/npm/bootstrap@{numeric version}/dist/css/bootstrap.min.css`; collector requires that exact CDN host/path and emits only a fixed token plus bounded numeric version.',
      limitations:
        'Self-hosted, alternate-CDN, bundled, or customized assets are missed. A URL reference does not prove successful loading or applied styles; CDN filename lookalikes elsewhere are intentionally ignored.',
    },
    shopify: {
      source: 'https://shopify.dev/docs/storefronts/themes/architecture/sections/section-schema',
      sourceLicense: 'Shopify.dev documentation terms; factual reference only',
      rationale:
        'Shopify documents generated section wrappers with class `shopify-section` and ID prefix `shopify-section-`; collector requires both the exact class token and nonempty prefixed ID before emitting a fixed marker.',
      limitations:
        'Custom markup can imitate the wrapper; themes without rendered sections or custom rendering are missed. It does not identify Shopify hosting or prove commerce functionality.',
    },
    woocommerce: {
      source:
        'https://github.com/woocommerce/woocommerce/blob/trunk/plugins/woocommerce/includes/class-wc-frontend-scripts.php',
      sourceLicense: 'WooCommerce source is GPL-2.0-or-later; no source code copied into catalog',
      rationale:
        'WooCommerce core registers the `woocommerce` frontend JavaScript and CSS from its plugin assets. Collector emits fixed asset tokens only for exact canonical script/style path suffixes; rule requires both sources, not one generic filename.',
      limitations:
        'Custom content directories, CDN rewrites, bundling, disabled assets, and filtering cause misses. Paths are configurable and can be imitated; the references do not prove that either asset loaded or executed. No URL, query, or version is retained.',
    },
    'google-tag-manager': {
      source: 'https://developers.google.com/tag-platform/tag-manager/web/datalayer',
      sourceLicense: 'Google developer documentation terms; factual URL convention only',
      rationale:
        'Google’s official installation example loads https://www.googletagmanager.com/gtm.js?id=GTM-...; collector matches only that exact host and path and discards all query data.',
      limitations:
        'A script reference does not prove successful loading, an active container, or which tags it deploys; proxy/custom-domain installations are missed.',
    },
    'google-tag': {
      source: 'https://developers.google.com/tag-platform/gtagjs/install',
      sourceLicense: 'Google developer documentation terms; factual URL convention only',
      rationale:
        'Google’s official installation documentation names the gtag.js loader at www.googletagmanager.com/gtag/js; collector matches only its exact host/path and discards all query data.',
      limitations:
        'Google documents this tag for multiple Google products, so this is not evidence of Google Analytics specifically; a script reference does not prove successful loading or use.',
    },
  },
} as const;

const parsed = RuleRegistrySchema.parse({
  schemaVersion: CONTRACT_SCHEMA_VERSION,
  catalogVersion: catalogProvenance.version,
  rules,
});

export const productionRuleRegistry: RuleRegistry = parsed;
export const productionRules: readonly DetectionRule[] = parsed.rules;
export { RuleRegistrySchema };
export type { DetectionRule, RuleRegistry } from '@stack-o-scope/shared';
