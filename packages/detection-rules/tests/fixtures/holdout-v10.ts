import type { HoldoutCase } from './holdout-v2.js';

/** Fresh Angular-only holdout for Angular core's ng-version root attribute. */
export const holdoutV10: readonly HoldoutCase[] = [
  {
    name: 'Angular root element carries its ng-version marker',
    markup:
      '<!doctype html><html><head><title>City services</title></head><body><app-root ng-version="20.0.0"><main><h1>City services</h1></main></app-root></body></html>',
    expected: ['angular'],
    kind: 'positive',
  },
  {
    name: 'plain custom application root without Angular marker',
    markup:
      '<!doctype html><html><head><title>City services</title></head><body><app-root><main><h1>City services</h1></main></app-root></body></html>',
    expected: [],
    kind: 'absent',
  },
  {
    name: 'AngularJS directive and copy are not the Angular ng-version marker',
    markup:
      '<!doctype html><html><head><title>AngularJS support notes</title></head><body><main ng-app="legacy"><p>This site compares Angular and AngularJS.</p></main></body></html>',
    expected: [],
    kind: 'misleading',
  },
] as const satisfies readonly HoldoutCase[];
