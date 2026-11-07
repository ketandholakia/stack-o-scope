import eslint from '@eslint/js';
import globals from 'globals';
import tseslint from 'typescript-eslint';

export default tseslint.config(
  { ignores: ['.output/**', '.wxt/**', 'node_modules/**', 'pnpm-lock.yaml'] },
  eslint.configs.recommended,
  ...tseslint.configs.recommended,
  { languageOptions: { globals: globals.node } },
  {
    files: ['**/*.{ts,tsx}'],
    languageOptions: { globals: { ...globals.browser, ...globals.node } },
  },
  {
    files: ['packages/shared/src/**/*.ts', 'packages/detection-engine/src/**/*.ts'],
    rules: {
      'no-restricted-globals': [
        'error',
        'window',
        'document',
        'navigator',
        'location',
        'chrome',
        'browser',
        'localStorage',
        'sessionStorage',
        'indexedDB',
        'fetch',
        'XMLHttpRequest',
      ],
      'no-restricted-properties': [
        'error',
        {
          object: 'Date',
          property: 'now',
          message: 'Pass time explicitly across pure boundaries.',
        },
        { object: 'Math', property: 'random', message: 'Pass identifiers/randomness explicitly.' },
      ],
      'no-restricted-imports': [
        'error',
        {
          paths: [
            'react',
            'react-dom',
            'dexie',
            '@stack-o-scope/storage',
            '@stack-o-scope/detection-rules',
          ],
          patterns: [
            'chrome',
            'wxt',
            'react/*',
            '@stack-o-scope/storage/*',
            '@stack-o-scope/detection-rules/*',
          ],
        },
      ],
    },
  },
);
