import type { HoldoutCase } from './holdout-v2.js';

/**
 * Ghost qualification (F04 batch, 2026-11-10). Core renderer evidence:
 * TryGhost/Ghost `ghost/core/frontend/helpers/ghost_head.js` renders
 * `<meta name="generator" content="Ghost ' + safeVersion + '">`. The token is the exact
 * product word plus a bounded numeric version; prerelease suffixes and any other text do
 * not match. Ghost mentions in text or unrelated attributes are not evidence.
 */
export const holdoutV21: readonly HoldoutCase[] = [
  {
    name: 'Ghost core ghost_head generator with numeric version',
    markup: '<meta name="generator" content="Ghost 5.87">',
    expected: ['ghost'],
    expectedVersions: { ghost: '5.87' },
    kind: 'positive',
  },
  {
    name: 'Ghost generator mixed with WordPress on the same page',
    markup:
      '<meta name="generator" content="Ghost 5.87"><meta name="generator" content="WordPress 6.7.1">',
    expected: ['ghost', 'wordpress'],
    expectedVersions: { ghost: '5.87', wordpress: '6.7.1' },
    kind: 'mixed',
  },
  {
    name: 'ordinary page without any generator meta',
    markup: '<main><h1>Journal</h1><p>Weekly notes about publishing.</p></main>',
    expected: [],
    kind: 'absent',
  },
  {
    name: 'Ghost mentioned in page text only',
    markup: '<p>Built with Vue, Angular, React, Next.js and Nuxt. Powered by Ghost hosting.</p>',
    expected: [],
    kind: 'absent',
  },
  {
    name: 'Ghost mentioned in a description meta, not the generator',
    markup: '<meta name="description" content="A blog running on Ghost 5.87 with custom themes">',
    expected: [],
    kind: 'absent',
  },
  {
    name: 'prerelease version is rejected by the bounded version grammar',
    markup: '<meta name="generator" content="Ghost 6.0.0-beta.1">',
    expected: [],
    kind: 'absent',
  },
  {
    name: 'generator content with a non-numeric suffix does not match',
    markup: '<meta name="generator" content="Ghost CMS">',
    expected: [],
    kind: 'misleading',
  },
  {
    name: 'theme-slug lookalike value does not match',
    markup: '<meta name="generator" content="my-ghost-theme">',
    expected: [],
    kind: 'misleading',
  },
  {
    name: 'non-generator meta name with Ghost content does not match',
    markup: '<meta name="application-name" content="Ghost 5.87">',
    expected: [],
    kind: 'misleading',
  },
] as const satisfies readonly HoldoutCase[];
