import type { HoldoutCase } from './holdout-v2.js';

/** D3's documented jsDelivr browser bundle forms and negative controls. */
export const holdoutV15: readonly HoldoutCase[] = [
  {
    name: 'D3 7 browser ES module CDN include',
    markup: '<script type="module" src="https://cdn.jsdelivr.net/npm/d3@7/+esm"></script>',
    expected: ['d3'],
    kind: 'positive',
    expectedVersions: { d3: '7' },
  },
  {
    name: 'plain page without D3 include',
    markup: '<main><h1>Chart notes</h1></main>',
    expected: [],
    kind: 'absent',
  },
  {
    name: 'D3-looking basename on untrusted host',
    markup: '<script src="https://unrelated.example/d3@7/+esm"></script>',
    expected: [],
    kind: 'misleading',
  },
  {
    name: 'D3 browser bundle mixed with Bootstrap stylesheet',
    markup:
      '<script src="https://cdn.jsdelivr.net/npm/d3@7/dist/d3.min.js"></script><link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/bootstrap@5.3.8/dist/css/bootstrap.min.css">',
    expected: ['d3', 'bootstrap'],
    kind: 'mixed',
    expectedVersions: { d3: '7', bootstrap: '5.3.8' },
  },
] as const satisfies readonly HoldoutCase[];
