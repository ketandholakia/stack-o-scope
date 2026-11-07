import type { HoldoutCase } from './holdout-v2.js';

/** Fresh htmx-only holdout for the documented versioned jsDelivr include. */
export const holdoutV7: readonly HoldoutCase[] = [
  {
    name: 'htmx documented versioned jsDelivr script include',
    markup:
      '<!doctype html><html><head><title>Neighborhood bulletin</title><script src="https://cdn.jsdelivr.net/npm/htmx.org@2.0.11/dist/htmx.min.js?cache=private#fragment"></script></head><body><main><h1>Bulletin</h1></main></body></html>',
    expected: ['htmx'],
    kind: 'positive',
    expectedVersions: { htmx: '2.0.11' },
  },
  {
    name: 'local htmx-named script without canonical package evidence',
    markup:
      '<!doctype html><html><head><title>Example documentation</title></head><body><main><script src="https://assets.example.test/vendor/htmx.min.js"></script></main></body></html>',
    expected: [],
    kind: 'misleading',
  },
  {
    name: 'htmx named only in page copy',
    markup:
      '<!doctype html><html><head><title>Request patterns</title></head><body><main><p>This guide compares htmx with several other tools.</p></main></body></html>',
    expected: [],
    kind: 'absent',
  },
] as const satisfies readonly HoldoutCase[];
