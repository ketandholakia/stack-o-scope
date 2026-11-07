import type { HoldoutCase } from './holdout-v2.js';

/** Fresh Gatsby-only holdout based on Gatsby's default HTML target container. */
export const holdoutV6: readonly HoldoutCase[] = [
  {
    name: 'Gatsby public garden guide with default application container',
    markup:
      '<!doctype html><html><head><title>Garden guide</title></head><body><div id="___gatsby"><main><h1>Garden guide</h1></main></div></body></html>',
    expected: ['gatsby'],
    kind: 'positive',
  },
  {
    name: 'Gatsby-like ID is absent from unrelated community portal',
    markup:
      '<!doctype html><html><head><title>Community portal</title></head><body><main><h1>Community portal</h1></main></body></html>',
    expected: [],
    kind: 'absent',
  },
  {
    name: 'page copy discusses Gatsby without the app target container',
    markup:
      '<!doctype html><html><head><title>Static site comparison</title></head><body><main><p>Gatsby is one of several tools discussed here.</p><div id="gatsby">Example code</div></main></body></html>',
    expected: [],
    kind: 'misleading',
  },
] as const satisfies readonly HoldoutCase[];
