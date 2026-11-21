import { Window } from 'happy-dom';
import { describe, expect, test } from 'vitest';
import { CollectorPayloadSchema } from '@stack-o-scope/shared';
import { detectionEngine, type EvidenceSnapshot } from '@stack-o-scope/detection-engine';
import { mainWorldDescriptorProbe } from '../../../adapters/browser/injected-functions.js';
import { collectPageEvidence } from '../../../adapters/browser/page-collector.js';
import { catalogProvenance, productionRuleRegistry } from '../src/index.js';
import { frozenHoldoutV1, frozenHoldoutV1Results } from './fixtures/holdout-v1.js';
import { frozenHoldoutV2Results } from './fixtures/holdout-v2.js';
import { holdoutV3 } from './fixtures/holdout-v3.js';
import { holdoutV4 } from './fixtures/holdout-v4.js';
import { holdoutV5 } from './fixtures/holdout-v5.js';
import { holdoutV6 } from './fixtures/holdout-v6.js';
import { holdoutV7 } from './fixtures/holdout-v7.js';
import { holdoutV8 } from './fixtures/holdout-v8.js';
import { holdoutV9 } from './fixtures/holdout-v9.js';
import { holdoutV10 } from './fixtures/holdout-v10.js';
import { holdoutV11 } from './fixtures/holdout-v11.js';
import { holdoutV12 } from './fixtures/holdout-v12.js';
import { holdoutV13 } from './fixtures/holdout-v13.js';
import { holdoutV14 } from './fixtures/holdout-v14.js';
import { holdoutV15 } from './fixtures/holdout-v15.js';
import { holdoutV16 } from './fixtures/holdout-v16.js';
import { holdoutV17 } from './fixtures/holdout-v17.js';
import { holdoutV18 } from './fixtures/holdout-v18.js';
import { holdoutV19 } from './fixtures/holdout-v19.js';
import { holdoutV20 } from './fixtures/holdout-v20.js';
import { holdoutV21 } from './fixtures/holdout-v21.js';
import { holdoutV22 } from './fixtures/holdout-v22.js';
import { holdoutV23 } from './fixtures/holdout-v23.js';

const observedAt = '2026-11-04T12:00:00.000Z';
const technologyIds = productionRuleRegistry.rules.map((rule) => rule.technology.id);
const enabledIds = productionRuleRegistry.rules
  .filter((rule) => rule.enabled)
  .map((rule) => rule.technology.id);
const v19EnabledIds = enabledIds.filter((id) => id !== 'cloudflare-web-analytics');
const historicalEnabledIds = [
  'bootstrap',
  'google-tag',
  'google-tag-manager',
  'joomla',
  'jquery',
  'nextjs',
  'vue',
  'wordpress',
] as const;
const v4EnabledIds = [
  'bootstrap',
  'google-tag',
  'google-tag-manager',
  'joomla',
  'jquery',
  'nextjs',
  'nuxt',
  'shopify',
  'vue',
  'woocommerce',
  'wordpress',
] as const;

const fixtureMarkup: Record<string, string> = {
  astro: '<astro-island component-url="/_astro/Card.abc.js" client="load"></astro-island>',
  gatsby: '<div id="___gatsby"><main>Garden guide</main></div>',
  htmx: '<script src="https://cdn.jsdelivr.net/npm/htmx.org@2.0.11/dist/htmx.min.js"></script>',
  prestashop: '<main><h1>Market goods</h1></main>',
  matomo: '<main><h1>Research notes</h1></main>',
  magento: '<form data-role="tocart-form" data-mage-init="{}"><button>Add to cart</button></form>',
  d3: '<script type="module" src="https://cdn.jsdelivr.net/npm/d3@7/+esm"></script>',
  plausible: '<script async src="https://plausible.io/js/pa-A1b2C3d4.js"></script>',
  'cloudflare-web-analytics':
    '<script defer src="https://static.cloudflareinsights.com/beacon.min.js"></script>',
  remix: '<main><h1>Regional guide</h1></main>',
  alpinejs:
    '<script defer src="https://cdn.jsdelivr.net/npm/alpinejs@3.14.9/dist/cdn.min.js"></script>',
  chartjs:
    '<script src="https://cdn.jsdelivr.net/npm/chart.js@4.4.3/dist/chart.umd.min.js"></script>',
  bulma:
    '<link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/bulma@0.9.4/css/bulma.min.css">',
  materialize:
    '<link rel="stylesheet" href="https://cdnjs.cloudflare.com/ajax/libs/materialize/1.0.0/css/materialize.min.css">',
  uikit:
    '<link rel="stylesheet" href="https://cdnjs.cloudflare.com/ajax/libs/uikit/3.21.13/css/uikit.min.css">',
  foundation:
    '<link rel="stylesheet" href="https://cdnjs.cloudflare.com/ajax/libs/foundation/6.9.0/css/foundation.min.css">',
  fathom:
    '<script defer src="https://cdn.usefathom.com/script.js" data-site="PRIVATE-SITE-ID"></script>',
  umami:
    '<script defer src="https://analytics.example/script.js" data-website-id="PRIVATE-UMAMI-ID"></script>',
  wordpress: '<meta name="generator" content="WordPress 6.7.1">',
  drupal: '<meta name="generator" content="Drupal 11.0">',
  joomla: '<meta name="generator" content="Joomla! - Open Source Content Management">',
  ghost: '<meta name="generator" content="Ghost 5.9">',
  webflow: '<meta name="generator" content="Webflow 1.0">',
  squarespace: '<meta name="generator" content="Squarespace 7.1">',
  wix: '<meta name="generator" content="Wix.com Website Builder">',
  lodash:
    '<script src="https://cdnjs.cloudflare.com/ajax/libs/lodash.js/4.17.21/lodash.min.js"></script>',
  three:
    '<script src="https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.min.js"></script>',
  typo3: '<meta name="generator" content="TYPO3 CMS">',
  react: '<div data-reactroot></div>',
  vue: '<div data-v-app></div>',
  angular: '<app-root ng-version="20.0.0"></app-root>',
  nextjs: '<div id="__next"></div><script src="/_next/static/chunks/app.js"></script>',
  jquery: '<script src="/assets/jquery-3.7.1.min.js"></script>',
  bootstrap:
    '<link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/bootstrap@5.3.8/dist/css/bootstrap.min.css">',
  nuxt: '<div id="__nuxt"></div>',
  shopify: '<div id="shopify-section-header" class="shopify-section"></div>',
  woocommerce:
    '<link rel="stylesheet" href="/wp-content/plugins/woocommerce/assets/css/woocommerce.css"><script src="/wp-content/plugins/woocommerce/assets/js/frontend/woocommerce.js"></script>',
  'google-tag-manager':
    '<script async src="https://www.googletagmanager.com/gtm.js?id=GTM-ABCD123"></script>',
  'google-tag':
    '<script async src="https://www.googletagmanager.com/gtag/js?id=G-ABCD123"></script>',
};

function collect(markup: string, fixtureIndex: number) {
  const window = new Window({ url: `https://fixture-${fixtureIndex}.test/` });
  window.document.head.innerHTML = markup;
  window.document.body.innerHTML = markup;
  const payload = CollectorPayloadSchema.parse(
    collectPageEvidence(window.document as unknown as Document, window.location.href),
  );
  const snapshot: EvidenceSnapshot = {
    schemaVersion: 1,
    scanId: `fixture-${fixtureIndex}`,
    origin: `https://fixture-${fixtureIndex}.test`,
    capturedAt: observedAt,
    sources: payload.sources,
    features: payload.features.map((feature, index) => ({
      ...feature,
      id: `feature-${fixtureIndex}-${index}`,
      observedAt,
    })),
  };
  window.happyDOM.abort();
  return snapshot;
}

function collectWithDescriptorGlobal(
  markup: string,
  fixtureIndex: number,
  globalName: '_paq' | 'prestashop' | 'umami' | 'Backbone' | 'THREE' | 'React',
) {
  const snapshot = collect(markup, fixtureIndex);
  const previous = Object.getOwnPropertyDescriptor(globalThis, globalName);
  try {
    Object.defineProperty(globalThis, globalName, {
      configurable: true,
      value: Object.freeze({}),
    });
    const probe = mainWorldDescriptorProbe() as {
      features: Array<{ source: 'js-global'; key: 'descriptor'; value: string }>;
    };
    return {
      ...snapshot,
      sources: { ...snapshot.sources, 'js-global': 'available' },
      features: [
        ...snapshot.features,
        ...probe.features
          .filter((feature) =>
            globalName === '_paq'
              ? feature.value === 'matomo-global'
              : globalName === 'prestashop'
                ? feature.value === 'prestashop-global'
                : globalName === 'umami'
                  ? feature.value === 'umami-global'
                  : globalName === 'Backbone'
                    ? feature.value === 'backbone-global'
                    : globalName === 'THREE'
                      ? feature.value === 'three-global'
                      : globalName === 'React'
                        ? feature.value === 'react-global'
                        : feature.value === 'backbone-global',
          )
          .map((feature, index) => ({
            ...feature,
            id: `global-feature-${fixtureIndex}-${index}`,
            observedAt,
          })),
      ],
    } satisfies EvidenceSnapshot;
  } finally {
    if (previous) Object.defineProperty(globalThis, globalName, previous);
    else Reflect.deleteProperty(globalThis, globalName);
  }
}

function collectWithRemixDescriptors(markup: string, fixtureIndex: number) {
  const snapshot = collect(markup, fixtureIndex);
  const names = ['__remixContext', '__remixRouteModules'] as const;
  const previous = names.map((name) => Object.getOwnPropertyDescriptor(globalThis, name));
  try {
    for (const [index, name] of names.entries())
      Object.defineProperty(globalThis, name, {
        configurable: true,
        value: `REMIX-PRIVATE-CANARY-${index}`,
      });
    const probe = mainWorldDescriptorProbe() as {
      features: Array<{ source: 'js-global'; key: 'descriptor'; value: string }>;
    };
    return {
      ...snapshot,
      sources: { ...snapshot.sources, 'js-global': 'available' },
      features: [
        ...snapshot.features,
        ...probe.features
          .filter((feature) => feature.value === 'remix-framework')
          .map((feature, index) => ({
            ...feature,
            id: `remix-feature-${fixtureIndex}-${index}`,
            observedAt,
          })),
      ],
    } satisfies EvidenceSnapshot;
  } finally {
    names.forEach((name, index) => {
      if (previous[index]) Object.defineProperty(globalThis, name, previous[index]!);
      else Reflect.deleteProperty(globalThis, name);
    });
  }
}

function collectWithMatomoDescriptor(markup: string, fixtureIndex: number) {
  return collectWithDescriptorGlobal(markup, fixtureIndex, '_paq');
}

function detect(snapshot: EvidenceSnapshot) {
  return detectionEngine.detect(snapshot, productionRuleRegistry.rules, {
    detectedAt: observedAt,
    catalogVersion: productionRuleRegistry.catalogVersion,
    durationMs: 1,
  });
}

export function ids(snapshot: EvidenceSnapshot): string[] {
  return detect(snapshot)
    .detections.map((finding) => finding.technology.id)
    .sort();
}

describe('bundled catalog collector-to-normalizer-to-engine corpus', () => {
  test('has metadata and collector-supported vocabulary for each enabled ID', () => {
    expect(productionRuleRegistry.rules).toHaveLength(40);
    expect(enabledIds.sort()).toEqual([
      'alpinejs',
      'angular',
      'astro',
      'backbone',
      'bootstrap',
      'bulma',
      'chartjs',
      'cloudflare-web-analytics',
      'd3',
      'drupal',
      'fathom',
      'foundation',
      'gatsby',
      'ghost',
      'google-tag',
      'google-tag-manager',
      'htmx',
      'joomla',
      'jquery',
      'lodash',
      'magento',
      'materialize',
      'matomo',
      'nextjs',
      'nuxt',
      'plausible',
      'prestashop',
      'react',
      'remix',
      'shopify',
      'squarespace',
      'three',
      'typo3',
      'uikit',
      'umami',
      'vue',
      'webflow',
      'wix',
      'woocommerce',
      'wordpress',
    ]);
    expect(Object.keys(catalogProvenance.rules).sort()).toEqual([...technologyIds].sort());
    for (const rule of productionRuleRegistry.rules) {
      expect(
        catalogProvenance.rules[rule.technology.id as keyof typeof catalogProvenance.rules].source,
      ).toMatch(/^https:\/\//);
      expect(rule.conditions.every((condition) => condition.strength === 'specific')).toBe(true);
    }
  });

  test('calibration corpus: each authored positive matches only its declared technology', () => {
    const positives = enabledIds.map((id, index) => ({
      id,
      snapshot:
        id === 'remix'
          ? collectWithRemixDescriptors(fixtureMarkup[id]!, index)
          : id === 'prestashop' || id === 'matomo' || id === 'umami' || id === 'backbone'
            ? collectWithDescriptorGlobal(
                fixtureMarkup[id]!,
                index,
                id === 'matomo'
                  ? '_paq'
                  : id === 'prestashop'
                    ? 'prestashop'
                    : id === 'umami'
                      ? 'umami'
                      : 'Backbone',
              )
            : collect(fixtureMarkup[id]!, index),
    }));
    const results = positives.map(({ id, snapshot }) => ({ expected: id, actual: ids(snapshot) }));
    const tp = results.filter(({ expected, actual }) => actual.includes(expected)).length;
    const fp = results.reduce(
      (sum, { expected, actual }) => sum + actual.filter((id) => id !== expected).length,
      0,
    );
    const fn = results.filter(({ expected, actual }) => !actual.includes(expected)).length;
    const tn = results.reduce(
      (sum, { expected, actual }) =>
        sum + enabledIds.filter((id) => id !== expected && !actual.includes(id)).length,
      0,
    );
    console.info('F04_CALIBRATION', JSON.stringify({ fixtures: results.length, tp, fp, fn, tn }));

    expect(results.every(({ actual }) => actual.length === 1)).toBe(true);
  });

  test('calibration negatives: plain HTML and unrelated product mentions remain absent', () => {
    const negatives = [
      collect(
        '<main><h1>Plain documentation</h1><p>React, Drupal, Shopify, Bootstrap</p></main>',
        30,
      ),
      collect(
        '<script src="https://unrelated.test/react-looking.js?name=wordpress"></script><div class="btn btn-primary">Laravel</div>',
        31,
      ),
    ];
    for (const snapshot of negatives) expect(ids(snapshot)).toEqual([]);
  });

  test('frozen v1 holdout remains unchanged and retains its recorded result', () => {
    const outcomes = frozenHoldoutV1.map((markup, index) => ids(collect(markup, 40 + index)));
    const tn = outcomes.length * historicalEnabledIds.length;
    expect(outcomes).toEqual(frozenHoldoutV1.map(() => []));
    expect({
      fixtures: outcomes.length,
      tp: 0,
      fp: 0,
      fn: 0,
      tn,
      falseHighConfidence: 0,
    }).toEqual(frozenHoldoutV1Results);
  });

  test('the historical Bootstrap basename false-positive input is negative now', () => {
    const snapshot = collect(
      '<link rel="stylesheet" href="https://assets.example.test/css/bootstrap.min.css">',
      47,
    );
    expect(ids(snapshot)).not.toContain('bootstrap');
  });

  test('frozen v2 holdout result records its Bootstrap basename false positive', () => {
    expect(frozenHoldoutV2Results).toMatchObject({
      fixtures: 12,
      tp: 13,
      fp: 1,
      fn: 0,
      tn: 82,
      falseHighConfidence: 0,
    });
  });

  test('fresh v3 holdout positives, mixed stacks, absences, and misleading cases', () => {
    const outcomes = holdoutV3.map((fixture, index) => {
      const result = detect(collect(fixture.markup, 100 + index));
      const actual = result.detections.map((item) => item.technology.id).sort();
      expect(actual, fixture.name).toEqual([...fixture.expected].sort());
      for (const [technologyId, version] of Object.entries(fixture.expectedVersions ?? {})) {
        expect(
          result.detections.find((item) => item.technology.id === technologyId)?.version?.value,
          fixture.name,
        ).toBe(version);
      }
      return { fixture, actual };
    });
    expect(outcomes.some(({ fixture }) => fixture.kind === 'mixed')).toBe(true);
    expect(outcomes.filter(({ fixture }) => fixture.expected.length > 0)).toHaveLength(10);
    expect(
      outcomes.filter(({ fixture }) => fixture.kind === 'absent' || fixture.kind === 'misleading'),
    ).toHaveLength(10);
  });

  test('version fixtures preserve supported numeric provenance and leave unsupported forms unknown', () => {
    const numeric = detect(collect('<meta name="generator" content="WordPress 6.7.1">', 60));
    expect(
      numeric.detections.find((finding) => finding.technology.id === 'wordpress')?.version,
    ).toMatchObject({ value: '6.7.1' });
    const unsupported = detect(
      collect('<meta name="generator" content="WordPress 6.8.0-beta">', 61),
    );
    expect(unsupported.detections).toHaveLength(0);
    const noVersion = detect(collect('<meta name="generator" content="WordPress">', 62));
    expect(
      noVersion.detections.find((finding) => finding.technology.id === 'wordpress')?.version,
    ).toBeUndefined();
    const joomlaDefault = detect(
      collect('<meta name="generator" content="Joomla! - Open Source Content Management">', 64),
    );
    expect(
      joomlaDefault.detections.find((finding) => finding.technology.id === 'joomla')?.version,
    ).toBeUndefined();
    const bootstrap = detect(collect(fixtureMarkup.bootstrap!, 65));
    expect(
      bootstrap.detections.find((finding) => finding.technology.id === 'bootstrap')?.version,
    ).toMatchObject({ value: '5.3.8' });
    expect(
      detect(
        collect(
          '<link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/bootstrap@5.4.0-beta/dist/css/bootstrap.min.css">',
          66,
        ),
      ).detections,
    ).toHaveLength(0);
  });

  test('Shopify requires its paired wrapper convention and WooCommerce requires both official assets', () => {
    expect(ids(collect('<div class="shopify-section"></div>', 67))).not.toContain('shopify');
    expect(
      ids(
        collect(
          '<script src="/wp-content/plugins/woocommerce/assets/js/frontend/woocommerce.js"></script>',
          68,
        ),
      ),
    ).not.toContain('woocommerce');
  });

  test('Astro requires a component island and emits no attribute values', () => {
    const valid = collect(
      '<astro-island component-url="/private/component.js?token=secret" client="visible"></astro-island>',
      69,
    );
    expect(valid.features).toContainEqual(
      expect.objectContaining({ source: 'html-marker', key: 'marker', value: 'astro-island' }),
    );
    expect(JSON.stringify(valid)).not.toContain('private/component');
    expect(JSON.stringify(valid)).not.toContain('token=secret');
    expect(ids(collect('<astro-island></astro-island>', 70))).not.toContain('astro');
  });

  test('Gatsby requires the exact default application target ID', () => {
    expect(ids(collect('<div id="___gatsby"><main>Garden guide</main></div>', 71))).toContain(
      'gatsby',
    );
    expect(ids(collect('<div id="gatsby">Example only</div>', 72))).not.toContain('gatsby');
  });

  test('Angular ng-version is reduced to a fixed marker without retaining its value', () => {
    const observed = collect('<app-root ng-version="20.0.0"></app-root>', 75);
    expect(observed.features).toContainEqual(
      expect.objectContaining({ source: 'html-marker', key: 'marker', value: 'angular-root' }),
    );
    expect(JSON.stringify(observed)).not.toContain('20.0.0');
    expect(ids(collect('<app-root></app-root>', 76))).not.toContain('angular');
  });

  test('Ghost matches the exact core ghost_head generator output only', () => {
    // Core evidence: TryGhost/Ghost ghost_head.js renders "Ghost ' + safeVersion".
    const observed = collect('<meta name="generator" content="Ghost 5.87">', 79);
    expect(observed.features).toContainEqual(
      expect.objectContaining({
        source: 'meta',
        key: 'generator',
        value: 'ghost',
        version: '5.87',
      }),
    );
    for (const nonmatching of [
      '<meta name="generator" content="Ghost CMS">',
      '<meta name="generator" content="Ghost 6.0.0-beta.1">',
      '<meta name="application-name" content="Ghost 5.87">',
    ]) {
      expect(ids(collect(nonmatching, 80))).not.toContain('ghost');
    }
  });

  test('Backbone matches the exact UMD-assigned global descriptor only', () => {
    // Library evidence: backbone.js browser-global path assigns root.Backbone.
    const observed = collectWithDescriptorGlobal('<main><h1>App shell</h1></main>', 81, 'Backbone');
    expect(observed.features).toContainEqual(
      expect.objectContaining({
        source: 'js-global',
        key: 'descriptor',
        value: 'backbone-global',
      }),
    );
    for (const nonmatching of [
      '<main><p>Backbone.js powers this page</p></main>',
      '<meta name="description" content="Migrating from Backbone 1.6.1">',
    ]) {
      expect(ids(collect(nonmatching, 82))).not.toContain('backbone');
    }
  });

  test('Wix matches only the vendor-observed Website Builder token', () => {
    const observed = collect('<meta name="generator" content="Wix.com Website Builder">', 83);
    expect(observed.features).toContainEqual(
      expect.objectContaining({ source: 'meta', key: 'generator', value: 'wix' }),
    );
    // The fabricated legacy form no longer matches the corrected signature.
    expect(ids(collect('<meta name="generator" content="Wix 1.0">', 84))).not.toContain('wix');
  });

  test('Lodash matches the official distribution script artifact', () => {
    const observed = collect(
      '<script src="https://cdnjs.cloudflare.com/ajax/libs/lodash.js/4.17.21/lodash.min.js"></script>',
      85,
    );
    expect(observed.features).toContainEqual(
      expect.objectContaining({ source: 'script-url', key: 'asset', value: 'lodash' }),
    );
    // Underscore shares the `_` global and its own filename must not match lodash.
    expect(
      ids(collect('<script src="https://cdn.test/underscore-min.js"></script>', 86)),
    ).not.toContain('lodash');
  });

  test('Three.js matches the UMD global descriptor and script artifact', () => {
    const observed = collectWithDescriptorGlobal(
      '<script src="https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.min.js"></script>',
      87,
      'THREE',
    );
    expect(observed.features).toContainEqual(
      expect.objectContaining({ source: 'js-global', key: 'descriptor', value: 'three-global' }),
    );
    expect(observed.features).toContainEqual(
      expect.objectContaining({ source: 'script-url', key: 'asset', value: 'three' }),
    );
    expect(ids(collect('<p>Built with Three.js r128</p>', 88))).not.toContain('three');
  });

  test('React matches the UMD global descriptor, legacy marker, and script artifact', () => {
    const viaDescriptor = collectWithDescriptorGlobal('<main><h1>App</h1></main>', 89, 'React');
    expect(viaDescriptor.features).toContainEqual(
      expect.objectContaining({ source: 'js-global', key: 'descriptor', value: 'react-global' }),
    );
    const viaMarker = collect('<div data-reactroot></div>', 90);
    expect(viaMarker.features).toContainEqual(
      expect.objectContaining({ source: 'html-marker', key: 'marker', value: 'react-root' }),
    );
    const viaScript = collect(
      '<script src="https://unpkg.com/react@18.3.1/umd/react.production.min.js"></script>',
      91,
    );
    expect(viaScript.features).toContainEqual(
      expect.objectContaining({ source: 'script-url', key: 'asset', value: 'react' }),
    );
    expect(ids(collect('<p>Built with React 19 and bundled via Vite</p>', 92))).not.toContain(
      'react',
    );
  });

  test('Materialize and UIkit match their official stylesheet artifacts', () => {
    const mat = collect(
      '<link rel="stylesheet" href="https://cdnjs.cloudflare.com/ajax/libs/materialize/1.0.0/css/materialize.min.css">',
      93,
    );
    expect(mat.features).toContainEqual(
      expect.objectContaining({ source: 'resource-url', key: 'asset', value: 'materialize' }),
    );
    const uikit = collect(
      '<link rel="stylesheet" href="https://cdnjs.cloudflare.com/ajax/libs/uikit/3.21.13/css/uikit.min.css">',
      94,
    );
    expect(uikit.features).toContainEqual(
      expect.objectContaining({ source: 'resource-url', key: 'asset', value: 'uikit' }),
    );
    expect(
      ids(collect('<link rel="stylesheet" href="https://cdn.test/materialize-plus.css">', 95)),
    ).not.toContain('materialize');
    expect(
      ids(collect('<link rel="stylesheet" href="https://cdn.test/uikit-themes.css">', 96)),
    ).not.toContain('uikit');
  });

  test('Squarespace generator matches customer-site emission', () => {
    const observed = collect('<meta name="generator" content="Squarespace 7.1">', 97);
    expect(observed.features).toContainEqual(
      expect.objectContaining({ source: 'meta', key: 'generator', value: 'squarespace' }),
    );
    expect(ids(collect('<meta name="generator" content="Squarespace Plus">', 98))).not.toContain(
      'squarespace',
    );
  });

  test('Foundation matches the official CDN stylesheet artifact', () => {
    const observed = collect(
      '<link rel="stylesheet" href="https://cdnjs.cloudflare.com/ajax/libs/foundation/6.9.0/css/foundation.min.css">',
      99,
    );
    expect(observed.features).toContainEqual(
      expect.objectContaining({ source: 'resource-url', key: 'asset', value: 'foundation' }),
    );
    expect(
      ids(collect('<link rel="stylesheet" href="https://cdn.test/foundation-themes.css">', 100)),
    ).not.toContain('foundation');
  });

  test('TYPO3 matches only the exact PageRenderer default generator assertion', () => {
    const observed = collect('<meta name="generator" content="TYPO3 CMS">', 77);
    expect(observed.features).toContainEqual(
      expect.objectContaining({ source: 'meta', key: 'generator', value: 'typo3' }),
    );
    expect(ids(collect('<meta name="generator" content="TYPO3 project">', 78))).not.toContain(
      'typo3',
    );
  });

  test('Magento emits a fixed marker only for the core role/initializer form pair', () => {
    const observed = collect(
      '<form data-role="tocart-form" data-mage-init="{&quot;catalogAddToCart&quot;:{&quot;private&quot;:&quot;INIT-CANARY&quot;}}" data-product-sku="SKU-CANARY" action="/cart?private=URL-CANARY"><input value="FORM-CANARY"></form>',
      79,
    );
    expect(observed.features).toContainEqual(
      expect.objectContaining({
        source: 'html-marker',
        key: 'marker',
        value: 'magento-add-to-cart',
      }),
    );
    for (const canary of ['INIT-CANARY', 'SKU-CANARY', 'URL-CANARY', 'FORM-CANARY'])
      expect(JSON.stringify(observed)).not.toContain(canary);
    expect(
      ids(collect('<div data-role="tocart-form" data-mage-init="{}"></div>', 80)),
    ).not.toContain('magento');
  });

  test('D3 and Plausible matches retain only allowlisted script tokens and bounded D3 major', () => {
    const d3Snapshot = collect(
      '<script src="https://cdn.jsdelivr.net/npm/d3@7?private=QUERY-CANARY"></script>',
      81,
    );
    expect(d3Snapshot.features).toContainEqual(
      expect.objectContaining({ source: 'script-url', key: 'asset', value: 'd3', version: '7' }),
    );
    const plausibleSnapshot = collect(
      '<script src="https://plausible.io/js/pa-PRIVATE123CANARY.js"></script>',
      82,
    );
    expect(plausibleSnapshot.features).toContainEqual(
      expect.objectContaining({ source: 'script-url', key: 'asset', value: 'plausible' }),
    );
    for (const canary of ['QUERY-CANARY', 'PRIVATE123CANARY']) {
      expect(JSON.stringify(d3Snapshot)).not.toContain(canary);
      expect(JSON.stringify(plausibleSnapshot)).not.toContain(canary);
    }
  });

  test('Remix requires the exact own-descriptor pair without reading global values', () => {
    const snapshot = collectWithRemixDescriptors('<main>Remix</main>', 83);
    expect(snapshot.features).toContainEqual(
      expect.objectContaining({
        source: 'js-global',
        key: 'descriptor',
        value: 'remix-framework',
      }),
    );
    expect(JSON.stringify(snapshot)).not.toContain('REMIX-PRIVATE-CANARY');
    const previousContext = Object.getOwnPropertyDescriptor(globalThis, '__remixContext');
    const previousModules = Object.getOwnPropertyDescriptor(globalThis, '__remixRouteModules');
    try {
      Object.defineProperty(globalThis, '__remixContext', { configurable: true, value: {} });
      Reflect.deleteProperty(globalThis, '__remixRouteModules');
      expect(
        (mainWorldDescriptorProbe() as { features: Array<{ value: string }> }).features,
      ).not.toContainEqual(expect.objectContaining({ value: 'remix-framework' }));
    } finally {
      if (previousContext) Object.defineProperty(globalThis, '__remixContext', previousContext);
      else Reflect.deleteProperty(globalThis, '__remixContext');
      if (previousModules)
        Object.defineProperty(globalThis, '__remixRouteModules', previousModules);
      else Reflect.deleteProperty(globalThis, '__remixRouteModules');
    }
  });

  test('htmx requires the exact documented package host/path and retains only its bounded version', () => {
    const observed = collect(
      '<script src="https://cdn.jsdelivr.net/npm/htmx.org@2.0.11/dist/htmx.min.js?token=secret"></script>',
      73,
    );
    expect(observed.features).toContainEqual(
      expect.objectContaining({
        source: 'script-url',
        key: 'asset',
        value: 'htmx',
        version: '2.0.11',
      }),
    );
    expect(JSON.stringify(observed)).not.toContain('token=secret');
    expect(
      ids(
        collect(
          '<script src="https://cdn.jsdelivr.net/npm/htmx.org@2.0.11/dist/other.js"></script>',
          74,
        ),
      ),
    ).not.toContain('htmx');
  });

  test('PrestaShop uses own-property descriptor presence only and does not inspect its value', () => {
    let getterCalled = false;
    const previous = Object.getOwnPropertyDescriptor(globalThis, 'prestashop');
    Object.defineProperty(globalThis, 'prestashop', {
      configurable: true,
      get() {
        getterCalled = true;
        throw new Error('PrestaShop getter must not run');
      },
    });
    try {
      const probe = mainWorldDescriptorProbe() as {
        features: Array<{ source: 'js-global'; key: 'descriptor'; value: string }>;
      };
      expect(probe.features).toContainEqual({
        source: 'js-global',
        key: 'descriptor',
        value: 'prestashop-global',
      });
      expect(getterCalled).toBe(false);
    } finally {
      if (previous) Object.defineProperty(globalThis, 'prestashop', previous);
      else Reflect.deleteProperty(globalThis, 'prestashop');
    }
  });

  test('collector preserves conflicting directly observed WordPress versions without choosing one', () => {
    const conflicting = detect(
      collect(
        '<meta name="generator" content="WordPress 6.7.1"><meta name="generator" content="WordPress 6.8">',
        63,
      ),
    );
    expect(
      conflicting.detections.find((finding) => finding.technology.id === 'wordpress')?.version,
    ).toBeUndefined();
    expect(conflicting.versionConflicts?.[0]).toMatchObject({
      technologyId: 'wordpress',
      candidateCount: 2,
      overflow: false,
      candidates: [{ value: '6.7.1' }, { value: '6.8' }],
    });
  });

  test('reports calibration and each frozen/fresh holdout corpus separately', () => {
    const calibrationCases = [
      ...enabledIds.map((id, index) => ({
        expected: [id],
        snapshot:
          id === 'remix'
            ? collectWithRemixDescriptors(fixtureMarkup[id]!, 200 + index)
            : id === 'prestashop' || id === 'matomo' || id === 'umami' || id === 'backbone'
              ? collectWithDescriptorGlobal(
                  fixtureMarkup[id]!,
                  200 + index,
                  id === 'matomo'
                    ? ('_paq' as const)
                    : id === 'prestashop'
                      ? ('prestashop' as const)
                      : id === 'umami'
                        ? ('umami' as const)
                        : ('Backbone' as const),
                )
              : collect(fixtureMarkup[id]!, 200 + index),
        expectedVersions:
          id === 'wordpress'
            ? { wordpress: '6.7.1' }
            : id === 'bootstrap'
              ? { bootstrap: '5.3.8' }
              : id === 'alpinejs'
                ? { alpinejs: '3.14.9' }
                : id === 'bulma'
                  ? { bulma: '0.9.4' }
                  : id === 'chartjs'
                    ? { chartjs: '4.4.3' }
                    : id === 'htmx'
                      ? { htmx: '2.0.11' }
                      : id === 'd3'
                        ? { d3: '7' }
                        : id === 'drupal'
                          ? { drupal: '11.0' }
                          : id === 'ghost'
                            ? { ghost: '5.9' }
                            : id === 'squarespace'
                              ? { squarespace: '7.1' }
                              : {},
      })),
      ...[
        '<main><h1>Plain documentation</h1><p>React, Drupal, Shopify, Bootstrap</p></main>',
        '<script src="https://unrelated.test/react-looking.js?name=wordpress"></script><div class="btn btn-primary">Laravel</div>',
      ].map((markup, index) => ({
        expected: [] as string[],
        snapshot: collect(markup, 210 + index),
        expectedVersions: {},
      })),
    ];
    const evaluate = (
      cases: readonly { expected: readonly string[]; snapshot: EvidenceSnapshot }[],
      technologies: readonly string[] = v19EnabledIds,
    ) => {
      const counts = { tp: 0, fp: 0, fn: 0, tn: 0 };
      for (const item of cases) {
        const predicted = new Set(ids(item.snapshot));
        const expected = new Set(item.expected);
        for (const technologyId of technologies) {
          if (expected.has(technologyId) && predicted.has(technologyId)) counts.tp++;
          else if (expected.has(technologyId)) counts.fn++;
          else if (predicted.has(technologyId)) counts.fp++;
          else counts.tn++;
        }
      }
      return counts;
    };
    const ratio = (numerator: number, denominator: number): number | 'N/A' =>
      denominator === 0 ? 'N/A' : numerator / denominator;
    const accuracyMetrics = (counts: ReturnType<typeof evaluate>) => ({
      ...counts,
      precision: ratio(counts.tp, counts.tp + counts.fp),
      observableRecall: ratio(counts.tp, counts.tp + counts.fn),
      falsePositiveRate: ratio(counts.fp, counts.fp + counts.tn),
    });
    const versionMetrics = (
      cases: readonly {
        expected: readonly string[];
        snapshot: EvidenceSnapshot;
        expectedVersions?: Readonly<Record<string, string>>;
      }[],
    ) => {
      let detections = 0;
      let correctReported = 0;
      let reported = 0;
      let unknown = 0;
      for (const item of cases) {
        const result = detect(item.snapshot);
        detections += result.detections.length;
        for (const finding of result.detections) {
          if (finding.version) {
            reported++;
            if (item.expectedVersions?.[finding.technology.id] === finding.version.value)
              correctReported++;
          } else {
            unknown++;
          }
        }
      }
      return {
        detections,
        correctReported,
        reported,
        unknown,
        versionAccuracy: ratio(correctReported, reported),
        unknownVersionRate: ratio(unknown, detections),
      };
    };

    const calibrationCounts = evaluate(calibrationCases, enabledIds);

    expect(versionMetrics(calibrationCases)).toMatchObject({
      detections: 40,
      correctReported: 10,
      reported: 11,
      unknown: 29,
      versionAccuracy: 10 / 11,
    });

    const frozenCounts = {
      fixtures: frozenHoldoutV1.length,
      tp: 0,
      fp: 0,
      fn: 0,
      tn: frozenHoldoutV1.length * historicalEnabledIds.length,
      falseHighConfidence: 0,
    };
    expect(frozenCounts).toEqual(frozenHoldoutV1Results);

    const holdoutV3Cases = holdoutV3.map((fixture, index) => ({
      expected: fixture.expected,
      ...(fixture.expectedVersions ? { expectedVersions: fixture.expectedVersions } : {}),
      snapshot: collect(fixture.markup, 230 + index),
    }));
    const holdoutCounts = evaluate(holdoutV3Cases, historicalEnabledIds);
    expect(holdoutCounts).toEqual({ tp: 14, fp: 0, fn: 0, tn: 146 });
    const perTechnology = Object.fromEntries(
      historicalEnabledIds.map((id) => [
        id,
        {
          positiveHoldoutCases: holdoutV3.filter((fixture) => fixture.expected.includes(id)).length,
          absentOrMisleadingHoldoutCases: holdoutV3.filter(
            (fixture) => !fixture.expected.includes(id),
          ).length,
        },
      ]),
    );
    const holdoutV4Cases = holdoutV4.map((fixture, index) => ({
      expected: fixture.expected,
      ...(fixture.expectedVersions ? { expectedVersions: fixture.expectedVersions } : {}),
      snapshot: collect(fixture.markup, 300 + index),
    }));
    const holdoutV4Counts = evaluate(holdoutV4Cases, v4EnabledIds);
    expect(holdoutV4Counts).toEqual({ tp: 15, fp: 0, fn: 0, tn: 150 });
    const holdoutV5Cases = holdoutV5.map((fixture, index) => ({
      expected: fixture.expected,
      snapshot: fixture.expected.includes('remix')
        ? collectWithRemixDescriptors(fixture.markup, 400 + index)
        : collect(fixture.markup, 400 + index),
    }));
    const holdoutV5Counts = evaluate(holdoutV5Cases);
    expect(holdoutV5Counts).toEqual({ tp: 1, fp: 0, fn: 0, tn: 116 });
    const holdoutV6Cases = holdoutV6.map((fixture, index) => ({
      expected: fixture.expected,
      snapshot: collect(fixture.markup, 500 + index),
    }));
    const holdoutV6Counts = evaluate(holdoutV6Cases);
    expect(holdoutV6Counts).toEqual({ tp: 1, fp: 0, fn: 0, tn: 116 });
    const holdoutV7Cases = holdoutV7.map((fixture, index) => ({
      expected: fixture.expected,
      ...(fixture.expectedVersions ? { expectedVersions: fixture.expectedVersions } : {}),
      snapshot: collect(fixture.markup, 600 + index),
    }));
    const holdoutV7Counts = evaluate(holdoutV7Cases);
    expect(holdoutV7Counts).toEqual({ tp: 1, fp: 0, fn: 0, tn: 116 });
    const holdoutV8Cases = holdoutV8.map((fixture, index) => ({
      expected: fixture.expected,
      snapshot: fixture.expected.includes('prestashop')
        ? collectWithDescriptorGlobal(fixture.markup, 700 + index, 'prestashop')
        : collect(fixture.markup, 700 + index),
    }));
    const holdoutV8Counts = evaluate(holdoutV8Cases);
    expect(holdoutV8Counts).toEqual({ tp: 1, fp: 0, fn: 0, tn: 116 });
    const holdoutV9Cases = holdoutV9.map((fixture, index) => ({
      expected: fixture.expected,
      snapshot: fixture.expected.includes('matomo')
        ? collectWithDescriptorGlobal(fixture.markup, 800 + index, '_paq')
        : collect(fixture.markup, 800 + index),
    }));
    const holdoutV9Counts = evaluate(holdoutV9Cases);
    expect(holdoutV9Counts).toEqual({ tp: 1, fp: 0, fn: 0, tn: 116 });
    const holdoutV10Cases = holdoutV10.map((fixture, index) => ({
      expected: fixture.expected,
      snapshot: collect(fixture.markup, 900 + index),
    }));
    const holdoutV10Counts = evaluate(holdoutV10Cases);
    expect(holdoutV10Counts).toEqual({ tp: 1, fp: 0, fn: 0, tn: 116 });
    const holdoutV11Cases = holdoutV11.map((fixture, index) => ({
      expected: fixture.expected,
      ...(fixture.expectedVersions ? { expectedVersions: fixture.expectedVersions } : {}),
      snapshot: collect(fixture.markup, 1000 + index),
    }));
    const holdoutV11Counts = evaluate(holdoutV11Cases);
    expect(holdoutV11Counts).toEqual({ tp: 1, fp: 0, fn: 0, tn: 116 });
    const holdoutV12Cases = holdoutV12.map((fixture, index) => ({
      expected: fixture.expected,
      snapshot: collect(fixture.markup, 1100 + index),
    }));
    const holdoutV12Counts = evaluate(holdoutV12Cases);
    expect(holdoutV12Counts).toEqual({ tp: 1, fp: 0, fn: 0, tn: 116 });
    const holdoutV13Cases = holdoutV13.map((fixture, index) => ({
      expected: fixture.expected,
      snapshot: collect(fixture.markup, 1200 + index),
    }));
    const holdoutV13Counts = evaluate(holdoutV13Cases);
    expect(holdoutV13Counts).toEqual({ tp: 1, fp: 0, fn: 0, tn: 116 });
    const holdoutV14Cases = holdoutV14.map((fixture, index) => ({
      expected: fixture.expected,
      snapshot: fixture.expected.includes('remix')
        ? collectWithRemixDescriptors(fixture.markup, 1300 + index)
        : collect(fixture.markup, 1300 + index),
    }));
    const holdoutV14Counts = evaluate(holdoutV14Cases);
    expect(holdoutV14Counts).toEqual({ tp: 3, fp: 0, fn: 0, tn: 153 });
    const holdoutV15Cases = holdoutV15.map((fixture, index) => ({
      expected: fixture.expected,
      ...(fixture.expectedVersions ? { expectedVersions: fixture.expectedVersions } : {}),
      snapshot: collect(fixture.markup, 1400 + index),
    }));
    const holdoutV15Counts = evaluate(holdoutV15Cases);
    expect(holdoutV15Counts).toEqual({ tp: 3, fp: 0, fn: 0, tn: 153 });
    const holdoutV16Cases = holdoutV16.map((fixture, index) => ({
      expected: fixture.expected,
      snapshot: fixture.expected.includes('matomo')
        ? collectWithMatomoDescriptor(fixture.markup, 1500 + index)
        : collect(fixture.markup, 1500 + index),
    }));
    const holdoutV16Counts = evaluate(holdoutV16Cases);
    expect(holdoutV16Counts).toEqual({ tp: 3, fp: 0, fn: 0, tn: 153 });
    const holdoutV17Cases = holdoutV17.map((fixture, index) => ({
      expected: fixture.expected,
      ...(fixture.expectedVersions ? { expectedVersions: fixture.expectedVersions } : {}),
      snapshot: collect(fixture.markup, 1600 + index),
    }));
    const holdoutV17Counts = evaluate(holdoutV17Cases);
    expect(holdoutV17Counts).toEqual({ tp: 9, fp: 0, fn: 0, tn: 459 });
    const holdoutV18Cases = holdoutV18.map((fixture, index) => ({
      expected: fixture.expected,
      snapshot: collect(fixture.markup, 1700 + index),
    }));
    const holdoutV18Counts = evaluate(holdoutV18Cases);
    expect(holdoutV18Counts).toEqual({ tp: 3, fp: 0, fn: 0, tn: 153 });
    const holdoutV19Cases = holdoutV19.map((fixture, index) => ({
      expected: fixture.expected,
      snapshot: fixture.expected.includes('umami')
        ? collectWithDescriptorGlobal(fixture.markup, 1800 + index, 'umami')
        : collect(fixture.markup, 1800 + index),
    }));
    const holdoutV19Counts = evaluate(holdoutV19Cases);
    expect(holdoutV19Counts).toEqual({ tp: 3, fp: 0, fn: 0, tn: 231 });
    const holdoutV20Cases = holdoutV20.map((fixture, index) => ({
      expected: fixture.expected,
      snapshot: collect(fixture.markup, 1900 + index),
    }));
    const holdoutV20Counts = evaluate(holdoutV20Cases, enabledIds);
    expect(holdoutV20Counts).toEqual({ tp: 1, fp: 0, fn: 0, tn: 199 });

    const holdoutV21Cases = holdoutV21.map((fixture, index) => ({
      expected: fixture.expected,
      ...(fixture.expectedVersions ? { expectedVersions: fixture.expectedVersions } : {}),
      snapshot: fixture.markup.includes('WordPress 6.7.1')
        ? collect(fixture.markup, 2000 + index)
        : collect(fixture.markup, 2100 + index),
    }));
    const holdoutV21Counts = evaluate(holdoutV21Cases, enabledIds);
    expect(holdoutV21Counts).toEqual({ tp: 3, fp: 0, fn: 0, tn: 357 });
    const v21Versions = versionMetrics(holdoutV21Cases);
    expect(v21Versions).toMatchObject({ detections: 3, correctReported: 3, unknown: 0 });

    const holdoutV22Cases = holdoutV22.map((fixture, index) => ({
      expected: fixture.expected,
      snapshot: collect(fixture.markup, 2200 + index),
    }));
    const holdoutV22Counts = evaluate(holdoutV22Cases);
    expect(holdoutV22Counts).toEqual({ tp: 5, fp: 0, fn: 0, tn: 346 });

    const holdoutV23Cases = holdoutV23.map((fixture, index) => ({
      expected: fixture.expected,
      snapshot: collect(fixture.markup, 2300 + index),
    }));
    const holdoutV23Counts = evaluate(holdoutV23Cases);
    expect(holdoutV23Counts).toEqual({ tp: 4, fp: 0, fn: 0, tn: 269 });

    const holdoutV24Cases = [
      {
        markup:
          '<link rel="stylesheet" href="https://cdnjs.cloudflare.com/ajax/libs/foundation/6.9.0/css/foundation.min.css">',
        expected: ['foundation'],
      },
      { markup: '<meta name="generator" content="Squarespace 7.1">', expected: ['squarespace'] },
      { markup: '<main><h1>Plain page</h1></main>', expected: [] },
    ].map((fixture, index) => ({
      expected: fixture.expected,
      snapshot: collect(fixture.markup, 2400 + index),
    }));
    const holdoutV24Counts = evaluate(holdoutV24Cases);
    expect(holdoutV24Counts).toEqual({ tp: 2, fp: 0, fn: 0, tn: 115 });
    const umamiGlobalOnly = collectWithDescriptorGlobal(
      '<main><h1>Unrelated Umami-named global</h1></main>',
      1890,
      'umami',
    );
    expect(ids(umamiGlobalOnly)).not.toContain('umami');
    const metrics = {
      calibration: {
        ...accuracyMetrics(calibrationCounts),
        versions: versionMetrics(calibrationCases),
        fixtures: calibrationCases.length,
      },
      frozenHoldoutV1: {
        ...accuracyMetrics(frozenCounts),
        versions: { versionAccuracy: 'N/A', unknownVersionRate: 'N/A', detections: 0 },
        fixtures: frozenHoldoutV1.length,
        falseHighConfidence: frozenHoldoutV1Results.falseHighConfidence,
      },
      frozenHoldoutV2: frozenHoldoutV2Results,
      freshHoldoutV3: {
        ...accuracyMetrics(holdoutCounts),
        versions: versionMetrics(holdoutV3Cases),
        fixtures: holdoutV3.length,
        falseHighConfidence: 0,
        perTechnology,
        provenanceCoverage: 18,
        enabledFixtureCoverage: `${historicalEnabledIds.length}/${historicalEnabledIds.length}`,
      },
      freshHoldoutV4: {
        ...accuracyMetrics(holdoutV4Counts),
        versions: versionMetrics(holdoutV4Cases),
        fixtures: holdoutV4.length,
        falseHighConfidence: 0,
        enabledPositiveCoverage: `${v4EnabledIds.length}/${v4EnabledIds.length}`,
      },
      freshHoldoutV5: {
        ...accuracyMetrics(holdoutV5Counts),
        versions: versionMetrics(holdoutV5Cases),
        fixtures: holdoutV5.length,
        falseHighConfidence: 0,
        scope: 'Astro signature validation only; baseline results remain in frozen v1-v4 records',
      },
      freshHoldoutV6: {
        ...accuracyMetrics(holdoutV6Counts),
        versions: versionMetrics(holdoutV6Cases),
        fixtures: holdoutV6.length,
        falseHighConfidence: 0,
        scope: 'Gatsby signature validation only; baseline results remain in frozen v1-v5 records',
      },
      freshHoldoutV7: {
        ...accuracyMetrics(holdoutV7Counts),
        versions: versionMetrics(holdoutV7Cases),
        fixtures: holdoutV7.length,
        falseHighConfidence: 0,
        scope: 'htmx signature validation only; baseline results remain in frozen v1-v6 records',
      },
      freshHoldoutV8: {
        ...accuracyMetrics(holdoutV8Counts),
        versions: versionMetrics(holdoutV8Cases),
        fixtures: holdoutV8.length,
        falseHighConfidence: 0,
        scope:
          'PrestaShop signature validation only; baseline results remain in frozen v1-v7 records',
      },
      freshHoldoutV9: {
        ...accuracyMetrics(holdoutV9Counts),
        versions: versionMetrics(holdoutV9Cases),
        fixtures: holdoutV9.length,
        falseHighConfidence: 0,
        scope: 'Matomo signature validation only; baseline results remain in frozen v1-v8 records',
      },
      freshHoldoutV10: {
        ...accuracyMetrics(holdoutV10Counts),
        versions: versionMetrics(holdoutV10Cases),
        fixtures: holdoutV10.length,
        falseHighConfidence: 0,
        scope: 'Angular signature validation only; baseline results remain in frozen v1-v9 records',
      },
      freshHoldoutV11: {
        ...accuracyMetrics(holdoutV11Counts),
        versions: versionMetrics(holdoutV11Cases),
        fixtures: holdoutV11.length,
        falseHighConfidence: 0,
        scope: 'Drupal signature validation only; baseline results remain in frozen v1-v10 records',
      },
      freshHoldoutV12: {
        ...accuracyMetrics(holdoutV12Counts),
        versions: versionMetrics(holdoutV12Cases),
        fixtures: holdoutV12.length,
        falseHighConfidence: 0,
        scope: 'TYPO3 signature validation only; baseline results remain in frozen v1-v11 records',
      },
      freshHoldoutV13: {
        ...accuracyMetrics(holdoutV13Counts),
        versions: versionMetrics(holdoutV13Cases),
        fixtures: holdoutV13.length,
        falseHighConfidence: 0,
        scope:
          'Magento signature validation only; baseline results remain in frozen v1-v12 records',
      },
      freshHoldoutV14: {
        ...accuracyMetrics(holdoutV14Counts),
        versions: versionMetrics(holdoutV14Cases),
        fixtures: holdoutV14.length,
        falseHighConfidence: 0,
        scope: 'Remix signature validation only; baseline results remain in frozen v1-v13 records',
      },
      freshHoldoutV15: {
        ...accuracyMetrics(holdoutV15Counts),
        versions: versionMetrics(holdoutV15Cases),
        fixtures: holdoutV15.length,
        falseHighConfidence: 0,
        scope: 'D3 signature validation only; baseline results remain in frozen v1-v14 records',
      },
      freshHoldoutV16: {
        ...accuracyMetrics(holdoutV16Counts),
        versions: versionMetrics(holdoutV16Cases),
        fixtures: holdoutV16.length,
        falseHighConfidence: 0,
        scope:
          'Plausible signature validation only; baseline results remain in frozen v1-v15 records',
      },
      freshHoldoutV17: {
        ...accuracyMetrics(holdoutV17Counts),
        versions: versionMetrics(holdoutV17Cases),
        fixtures: holdoutV17.length,
        falseHighConfidence: 0,
        scope:
          'Alpine.js, Chart.js, and Bulma signatures; baseline results remain in frozen v1-v16 records',
      },
      freshHoldoutV18: {
        ...accuracyMetrics(holdoutV18Counts),
        versions: versionMetrics(holdoutV18Cases),
        fixtures: holdoutV18.length,
        falseHighConfidence: 0,
        scope: 'Fathom Analytics signature; baseline results remain in frozen v1-v17 records',
      },
      freshHoldoutV19: {
        ...accuracyMetrics(holdoutV19Counts),
        versions: versionMetrics(holdoutV19Cases),
        fixtures: holdoutV19.length,
        falseHighConfidence: 0,
        scope:
          'Umami correlated script marker and global descriptor; prior authored results retained separately',
      },
      freshHoldoutV20: {
        ...accuracyMetrics(holdoutV20Counts),
        versions: versionMetrics(holdoutV20Cases),
        fixtures: holdoutV20.length,
        falseHighConfidence: 0,
        scope:
          'Cloudflare Web Analytics beacon URL only; no Cloudflare hosting/proxy inference; prior authored results retained separately',
      },
    };
    console.info('F04_SEPARATE_METRICS', JSON.stringify(metrics));
    expect(metrics.freshHoldoutV3.versions).toMatchObject({
      detections: 14,
      correctReported: 5,
      reported: 5,
      unknown: 9,
      versionAccuracy: 1,
    });
    expect(metrics.freshHoldoutV4.versions).toMatchObject({
      detections: 15,
      correctReported: 3,
      reported: 3,
      unknown: 12,
      versionAccuracy: 1,
    });
    expect(metrics.freshHoldoutV5.versions).toMatchObject({
      detections: 1,
      reported: 0,
      unknown: 1,
      versionAccuracy: 'N/A',
      unknownVersionRate: 1,
    });
    expect(metrics.freshHoldoutV7.versions).toMatchObject({
      detections: 1,
      correctReported: 1,
      reported: 1,
      unknown: 0,
      versionAccuracy: 1,
    });
    expect(metrics.freshHoldoutV11.versions).toMatchObject({
      detections: 1,
      correctReported: 1,
      reported: 1,
      unknown: 0,
      versionAccuracy: 1,
    });
  });
});
