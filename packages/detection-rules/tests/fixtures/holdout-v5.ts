import type { HoldoutCase } from './holdout-v2.js';

/** Astro-only fresh holdout after adding its documented hydrated-island marker. */
export const holdoutV5: readonly HoldoutCase[] = [
  {
    name: 'Astro article with a hydrated interactive component island',
    markup:
      '<!doctype html><html><head><title>Field guide</title></head><body><main><h1>Field guide</h1><astro-island component-url="/_astro/Guide.abc123.js" renderer-url="/_astro/client.react.def456.js" client="visible"><button>Expand map</button></astro-island></main></body></html>',
    expected: ['astro'],
    kind: 'positive',
  },
  {
    name: 'Astro-looking custom element without framework component attributes',
    markup:
      '<!doctype html><html><head><title>Custom element guide</title></head><body><main><astro-island><p>Custom web component</p></astro-island></main></body></html>',
    expected: [],
    kind: 'misleading',
  },
  {
    name: 'Astro mentioned in copy without an island marker',
    markup:
      '<!doctype html><html><head><title>Frontend framework notes</title></head><body><main><p>Astro, React, and Vue are compared in this article.</p></main></body></html>',
    expected: [],
    kind: 'absent',
  },
] as const satisfies readonly HoldoutCase[];
