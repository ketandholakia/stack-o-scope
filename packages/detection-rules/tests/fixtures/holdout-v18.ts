import type { HoldoutCase } from './holdout-v2.js';

/** Fathom's exact official embed URL; site identifier is deliberately never emitted. */
export const holdoutV18: readonly HoldoutCase[] = [
  {
    name: 'Fathom official script URL and private site identifier',
    markup:
      '<script defer src="https://cdn.usefathom.com/script.js" data-site="FATHOM-PRIVATE-CANARY"></script>',
    expected: ['fathom'],
    kind: 'positive',
  },
  {
    name: 'page without Fathom embed',
    markup: '<main><h1>Usage analytics</h1></main>',
    expected: [],
    kind: 'absent',
  },
  {
    name: 'Fathom-looking script path on unrelated host',
    markup: '<script src="https://assets.example/script.js"></script>',
    expected: [],
    kind: 'misleading',
  },
  {
    name: 'Fathom script mixed with Plausible script',
    markup:
      '<script src="https://cdn.usefathom.com/script.js" data-site="FATHOM-PRIVATE-CANARY"></script><script src="https://plausible.io/js/pa-A1b2C3d4.js"></script>',
    expected: ['fathom', 'plausible'],
    kind: 'mixed',
  },
] as const satisfies readonly HoldoutCase[];
