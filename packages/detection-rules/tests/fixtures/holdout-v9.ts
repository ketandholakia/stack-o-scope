import type { HoldoutCase } from './holdout-v2.js';

/** Fresh Matomo-only candidate holdout using the official _paq queue convention. */
export const holdoutV9: readonly HoldoutCase[] = [
  {
    name: 'Matomo guide with official tracker queue descriptor',
    markup:
      '<!doctype html><html><head><title>Research notes</title></head><body><main><h1>Research notes</h1></main></body></html>',
    expected: ['matomo'],
    kind: 'positive',
  },
  {
    name: 'analytics article without a Matomo queue global',
    markup:
      '<!doctype html><html><head><title>Measurement notes</title></head><body><main><p>Analytics options are compared.</p></main></body></html>',
    expected: [],
    kind: 'absent',
  },
  {
    name: 'Matomo named in content but no tracker queue descriptor',
    markup:
      '<!doctype html><html><head><title>Analytics platform review</title></head><body><main><p>Matomo is one of the tools reviewed.</p></main></body></html>',
    expected: [],
    kind: 'misleading',
  },
] as const satisfies readonly HoldoutCase[];
