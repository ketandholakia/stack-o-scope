import type { HoldoutCase } from './holdout-v2.js';

/** Fresh Drupal-only holdout based on the Drupal 11 core generator attachment. */
export const holdoutV11: readonly HoldoutCase[] = [
  {
    name: 'Drupal 11 core generator meta on a public information page',
    markup:
      '<!doctype html><html><head><meta name="generator" content="Drupal 11 (https://www.drupal.org)"><title>Public information</title></head><body><main><h1>Public information</h1></main></body></html>',
    expected: ['drupal'],
    kind: 'positive',
    expectedVersions: { drupal: '11' },
  },
  {
    name: 'same public information page without a generator assertion',
    markup:
      '<!doctype html><html><head><title>Public information</title></head><body><main><h1>Public information</h1></main></body></html>',
    expected: [],
    kind: 'absent',
  },
  {
    name: 'Drupal named in page copy without the generator signature',
    markup:
      '<!doctype html><html><head><title>CMS comparison</title></head><body><main><p>Drupal is one platform discussed in this CMS comparison.</p></main></body></html>',
    expected: [],
    kind: 'misleading',
  },
] as const satisfies readonly HoldoutCase[];
