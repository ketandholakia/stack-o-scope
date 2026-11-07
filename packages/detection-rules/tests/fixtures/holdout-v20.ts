import type { HoldoutCase } from './holdout-v2.js';

/** Cloudflare's exact documented analytics beacon URL; no host/infrastructure inference. */
export const holdoutV20: readonly HoldoutCase[] = [
  {
    name: 'Cloudflare Web Analytics documented performance beacon',
    markup: '<script defer src="https://static.cloudflareinsights.com/beacon.min.js"></script>',
    expected: ['cloudflare-web-analytics'],
    kind: 'positive',
  },
  {
    name: 'ordinary page without an analytics beacon',
    markup: '<main><h1>Documentation</h1></main>',
    expected: [],
    kind: 'absent',
  },
  {
    name: 'lookalike beacon path on an unrelated host',
    markup: '<script src="https://analytics.example/beacon.min.js"></script>',
    expected: [],
    kind: 'misleading',
  },
  {
    name: 'Cloudflare host with a noncanonical beacon path',
    markup: '<script src="https://static.cloudflareinsights.com/beacon.min.js.evil"></script>',
    expected: [],
    kind: 'misleading',
  },
  {
    name: 'beacon-like path appears only in a stylesheet reference',
    markup: '<link rel="stylesheet" href="https://static.cloudflareinsights.com/beacon.min.js">',
    expected: [],
    kind: 'misleading',
  },
] as const satisfies readonly HoldoutCase[];
