import type { HoldoutCase } from './holdout-v2.js';

/** The attribute is the signal; arbitrary site IDs and configurable URLs are not retained. */
export const holdoutV19: readonly HoldoutCase[] = [
  {
    name: 'Umami documented integration attribute with custom tracker host',
    markup:
      '<script defer src="https://analytics.example/script.js" data-website-id="UMAMI-PRIVATE-CANARY"></script>',
    expected: ['umami'],
    kind: 'positive',
  },
  {
    name: 'ordinary page without Umami integration',
    markup: '<main><h1>Traffic report</h1></main>',
    expected: [],
    kind: 'absent',
  },
  {
    name: 'generic script.js without product-specific attribute',
    markup: '<script src="https://analytics.example/script.js"></script>',
    expected: [],
    kind: 'misleading',
  },
  {
    name: 'unrelated script uses data-website-id without Umami global',
    markup:
      '<script src="https://cdn.example/unrelated.js" data-website-id="OTHER-PRIVATE-CANARY"></script>',
    expected: [],
    kind: 'misleading',
  },
  {
    name: 'non-script element uses data-website-id',
    markup: '<div data-website-id="OTHER-PRIVATE-CANARY"><span>Unrelated integration</span></div>',
    expected: [],
    kind: 'misleading',
  },
  {
    name: 'Umami attribute mixed with Fathom analytics',
    markup:
      '<script src="https://analytics.example/script.js" data-website-id="UMAMI-PRIVATE-CANARY"></script><script src="https://cdn.usefathom.com/script.js" data-site="FATHOM-PRIVATE-CANARY"></script>',
    expected: ['umami', 'fathom'],
    kind: 'mixed',
  },
] as const satisfies readonly HoldoutCase[];
