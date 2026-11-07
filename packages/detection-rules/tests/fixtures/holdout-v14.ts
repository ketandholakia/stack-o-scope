import type { HoldoutCase } from './holdout-v2.js';

/** Remix 2 bootstrap pair; the test adapter supplies only source-emitted global descriptors. */
export const holdoutV14: readonly HoldoutCase[] = [
  {
    name: 'Remix 2 context and route-module bootstrap pair',
    markup: '<main><h1>Regional guide</h1></main>',
    expected: ['remix'],
    kind: 'positive',
  },
  {
    name: 'ordinary server-rendered page without Remix globals',
    markup: '<main><h1>Regional guide</h1></main>',
    expected: [],
    kind: 'absent',
  },
  {
    name: 'Remix word in page copy without bootstrap globals',
    markup: '<main><p>We compare Remix and other web frameworks.</p></main>',
    expected: [],
    kind: 'misleading',
  },
  {
    name: 'Remix bootstrap pair alongside Vue root marker',
    markup: '<main><div data-v-app><h1>Mixed stack</h1></div></main>',
    expected: ['remix', 'vue'],
    kind: 'mixed',
  },
] as const satisfies readonly HoldoutCase[];
