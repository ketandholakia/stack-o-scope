import type { HoldoutCase } from './holdout-v2.js';

/** Fresh TYPO3-only holdout for PageRenderer's default generator meta tag. */
export const holdoutV12: readonly HoldoutCase[] = [
  {
    name: 'TYPO3 core PageRenderer default generator value',
    markup:
      '<!doctype html><html><head><meta name="generator" content="TYPO3 CMS"><title>Culture guide</title></head><body><main><h1>Culture guide</h1></main></body></html>',
    expected: ['typo3'],
    kind: 'positive',
  },
  {
    name: 'culture guide with no generator assertion',
    markup:
      '<!doctype html><html><head><title>Culture guide</title></head><body><main><h1>Culture guide</h1></main></body></html>',
    expected: [],
    kind: 'absent',
  },
  {
    name: 'TYPO3 named in copy but not as the exact core generator value',
    markup:
      '<!doctype html><html><head><meta name="generator" content="TYPO3 project"><title>CMS overview</title></head><body><main><p>TYPO3 CMS is discussed here.</p></main></body></html>',
    expected: [],
    kind: 'misleading',
  },
] as const satisfies readonly HoldoutCase[];
