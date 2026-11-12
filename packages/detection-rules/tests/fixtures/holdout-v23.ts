import type { HoldoutCase } from './holdout-v2.js';

/**
 * F04 batch 2026-11-11: Materialize and UIkit stylesheet-asset detection (Bulma
 * precedent). The known limitation is that production sites compile CSS into their
 * own stylesheet, so the original dist filenames are rarely preserved. Misleading
 * cases cover lookalike filenames and wrong element types.
 */
export const holdoutV23: readonly HoldoutCase[] = [
  {
    name: 'Materialize minified stylesheet from cdnjs',
    markup:
      '<link rel="stylesheet" href="https://cdnjs.cloudflare.com/ajax/libs/materialize/1.0.0/css/materialize.min.css">',
    expected: ['materialize'],
    kind: 'positive',
  },
  {
    name: 'UIkit minified stylesheet from cdnjs',
    markup:
      '<link rel="stylesheet" href="https://cdnjs.cloudflare.com/ajax/libs/uikit/3.21.13/css/uikit.min.css">',
    expected: ['uikit'],
    kind: 'positive',
  },
  {
    name: 'Materialize and UIkit mixed stack',
    markup:
      '<link rel="stylesheet" href="https://cdnjs.cloudflare.com/ajax/libs/materialize/1.0.0/css/materialize.min.css"><link rel="stylesheet" href="https://cdnjs.cloudflare.com/ajax/libs/uikit/3.21.13/css/uikit.min.css">',
    expected: ['materialize', 'uikit'],
    kind: 'mixed',
  },
  {
    name: 'lookalike filename must not match materialize',
    markup: '<link rel="stylesheet" href="https://cdn.test/materialize-plus.css">',
    expected: [],
    kind: 'misleading',
  },
  {
    name: 'lookalike filename must not match uikit',
    markup: '<link rel="stylesheet" href="https://cdn.test/uikit-themes.css">',
    expected: [],
    kind: 'misleading',
  },
  {
    name: 'Materialize mentioned in text without a stylesheet link',
    markup: '<p>Materialize is a CSS framework for material design.</p>',
    expected: [],
    kind: 'absent',
  },
  {
    name: 'UIkit mentioned in text without a stylesheet link',
    markup: '<p>UIkit provides a comprehensive collection of components.</p>',
    expected: [],
    kind: 'absent',
  },
] as const satisfies readonly HoldoutCase[];
