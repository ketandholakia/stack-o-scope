import type { HoldoutCase } from './holdout-v2.js';

/** Plausible's account-specific official script path, tested without retaining its ID. */
export const holdoutV16: readonly HoldoutCase[] = [
  {
    name: 'Plausible official account-specific script include',
    markup: '<script async src="https://plausible.io/js/pa-A1b2C3d4.js"></script>',
    expected: ['plausible'],
    kind: 'positive',
  },
  {
    name: 'page without Plausible script reference',
    markup: '<main><h1>Site metrics</h1></main>',
    expected: [],
    kind: 'absent',
  },
  {
    name: 'Plausible-looking path on unrelated host',
    markup: '<script src="https://unrelated.example/js/pa-A1b2C3d4.js"></script>',
    expected: [],
    kind: 'misleading',
  },
  {
    name: 'Plausible official include alongside Matomo descriptor fixture',
    markup: '<script src="https://plausible.io/js/pa-A1b2C3d4.js"></script><main>Analytics</main>',
    expected: ['plausible', 'matomo'],
    kind: 'mixed',
  },
] as const satisfies readonly HoldoutCase[];
