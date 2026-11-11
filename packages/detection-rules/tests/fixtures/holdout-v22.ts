import type { HoldoutCase } from './holdout-v2.js';

/**
 * F04 batch 2026-11-11: Lodash (official dist artifact; the shared `_` global is not
 * probed because Underscore claims it), Three.js (UMD global + script artifact),
 * Webflow (vendor-site generator observation), Wix (corrected vendor-observed token),
 * and a disabled-candidate guard for Squarespace.
 */
export const holdoutV22: readonly HoldoutCase[] = [
  {
    name: 'Lodash official distribution script from cdnjs',
    markup:
      '<script src="https://cdnjs.cloudflare.com/ajax/libs/lodash.js/4.17.21/lodash.min.js"></script>',
    expected: ['lodash'],
    kind: 'positive',
  },
  {
    name: 'Underscore-style filename must not match lodash',
    markup: '<script src="https://cdn.test/underscore-min.js"></script>',
    expected: [],
    kind: 'misleading',
  },
  {
    name: 'Lodash mentioned in text without a script tag',
    markup: '<p>Utilities from Lodash, such as _.cloneDeep, are handy.</p>',
    expected: [],
    kind: 'absent',
  },
  {
    name: 'Three.js legacy UMD script from cdnjs',
    markup:
      '<script src="https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.min.js"></script>',
    expected: ['three'],
    kind: 'positive',
  },
  {
    name: 'Three.js mentioned in copy without script or global',
    markup: '<p>The scene graph in Three.js r128 supports instancing.</p>',
    expected: [],
    kind: 'absent',
  },
  {
    name: 'Webflow vendor-observed generator token',
    markup: '<meta name="generator" content="Webflow">',
    expected: ['webflow'],
    kind: 'positive',
  },
  {
    name: 'Wix vendor-observed Website Builder token',
    markup: '<meta name="generator" content="Wix.com Website Builder">',
    expected: ['wix'],
    kind: 'positive',
  },
  {
    name: 'fabricated legacy Wix form no longer matches the corrected signature',
    markup: '<meta name="generator" content="Wix 1.0">',
    expected: [],
    kind: 'misleading',
  },
  {
    name: 'Squarespace generator stays inert while its rule is disabled',
    markup: '<meta name="generator" content="Squarespace 7.1">',
    expected: [],
    kind: 'misleading',
  },
] as const satisfies readonly HoldoutCase[];
