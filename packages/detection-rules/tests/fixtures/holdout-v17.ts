import type { HoldoutCase } from './holdout-v2.js';

/** Three independently researched asset signatures; authored smoke cases, not independent corpus data. */
export const holdoutV17: readonly HoldoutCase[] = [
  {
    name: 'Alpine.js documented versioned jsDelivr browser build',
    markup:
      '<script defer src="https://cdn.jsdelivr.net/npm/alpinejs@3.14.9/dist/cdn.min.js"></script>',
    expected: ['alpinejs'],
    kind: 'positive',
    expectedVersions: { alpinejs: '3.14.9' },
  },
  {
    name: 'ordinary page without Alpine.js',
    markup: '<main><h1>Interactive page</h1></main>',
    expected: [],
    kind: 'absent',
  },
  {
    name: 'Alpine-looking CDN path on unrelated host',
    markup: '<script src="https://assets.example/alpinejs@3.14.9/dist/cdn.min.js"></script>',
    expected: [],
    kind: 'misleading',
  },
  {
    name: 'Alpine.js alongside Vue root marker',
    markup:
      '<script src="https://cdn.jsdelivr.net/npm/alpinejs@3.14.9/dist/cdn.min.js"></script><div data-v-app>Mixed stack</div>',
    expected: ['alpinejs', 'vue'],
    kind: 'mixed',
    expectedVersions: { alpinejs: '3.14.9' },
  },
  {
    name: 'Chart.js documented versioned UMD bundle',
    markup:
      '<script src="https://cdn.jsdelivr.net/npm/chart.js@4.4.3/dist/chart.umd.min.js"></script>',
    expected: ['chartjs'],
    kind: 'positive',
    expectedVersions: { chartjs: '4.4.3' },
  },
  {
    name: 'page without Chart.js',
    markup: '<main><h1>Data visualization</h1></main>',
    expected: [],
    kind: 'absent',
  },
  {
    name: 'Chart.js-looking filename on unrelated host',
    markup: '<script src="https://assets.example/chart.umd.min.js"></script>',
    expected: [],
    kind: 'misleading',
  },
  {
    name: 'Chart.js with Bootstrap stylesheet',
    markup:
      '<script src="https://cdn.jsdelivr.net/npm/chart.js@4.4.3/dist/chart.umd.min.js"></script><link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/bootstrap@5.3.8/dist/css/bootstrap.min.css">',
    expected: ['chartjs', 'bootstrap'],
    kind: 'mixed',
    expectedVersions: { chartjs: '4.4.3', bootstrap: '5.3.8' },
  },
  {
    name: 'Bulma documented versioned stylesheet',
    markup:
      '<link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/bulma@0.9.4/css/bulma.min.css">',
    expected: ['bulma'],
    kind: 'positive',
    expectedVersions: { bulma: '0.9.4' },
  },
  {
    name: 'page without Bulma stylesheet',
    markup: '<main><h1>CSS framework comparison</h1></main>',
    expected: [],
    kind: 'absent',
  },
  {
    name: 'Bulma-looking stylesheet path on unrelated host',
    markup: '<link rel="stylesheet" href="https://assets.example/bulma@0.9.4/css/bulma.min.css">',
    expected: [],
    kind: 'misleading',
  },
  {
    name: 'Bulma stylesheet mixed with Bootstrap stylesheet',
    markup:
      '<link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/bulma@0.9.4/css/bulma.min.css"><link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/bootstrap@5.3.8/dist/css/bootstrap.min.css">',
    expected: ['bulma', 'bootstrap'],
    kind: 'mixed',
    expectedVersions: { bulma: '0.9.4', bootstrap: '5.3.8' },
  },
] as const satisfies readonly HoldoutCase[];
