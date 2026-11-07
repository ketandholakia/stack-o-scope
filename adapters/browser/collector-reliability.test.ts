import { Window } from 'happy-dom';
import { afterEach, describe, expect, test, vi } from 'vitest';
import { CollectorPayloadSchema } from '@stack-o-scope/shared';
import { isolatedCollector } from './injected-functions.js';
import { collectPageEvidence, type CollectorBudget } from './page-collector.js';

const traversalSources = [
  'dom',
  'html-marker',
  'meta',
  'script-url',
  'resource-url',
  'css',
] as const;
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe.each(['fixture', 'production'] as const)('%s collector reliability', (kind) => {
  function setup(budget: CollectorBudget = {}) {
    const window = new Window({ url: 'https://fixture.test/private?secret=yes' });
    vi.stubGlobal('document', window.document);
    vi.stubGlobal('location', window.location);
    vi.stubGlobal('NodeFilter', window.NodeFilter);
    // Deterministic elapsed time; large synthetic inputs must hit the intended cap.
    vi.spyOn(performance, 'now').mockReturnValue(0);
    vi.spyOn(window.performance, 'now').mockReturnValue(0);
    const collect = () =>
      CollectorPayloadSchema.parse(
        kind === 'production'
          ? isolatedCollector()
          : collectPageEvidence(
              window.document as unknown as Document,
              window.location.href,
              budget,
            ),
      );
    return { window, collect };
  }

  test('inspects html marker presence without retaining its value', async () => {
    const { window, collect } = setup();
    window.document.documentElement.setAttribute('data-v-app', 'ROOT_VALUE_CANARY');
    const result = collect();
    expect(result.features).toContainEqual({
      source: 'html-marker',
      key: 'marker',
      value: 'vue-root',
    });
    expect(JSON.stringify(result)).not.toContain('ROOT_VALUE_CANARY');
    expect(result.sources['html-marker']).toBe('available');
    await window.happyDOM.abort();
  });

  test.each(['script', 'stylesheet'] as const)(
    'resource cap on %s marks every unfinished DOM source',
    async (resource) => {
      const { window, collect } = setup();
      window.document.body.innerHTML =
        (resource === 'script'
          ? '<script src="/unknown.js"></script>'
          : '<link rel="stylesheet" href="/unknown.css">'
        ).repeat(501) +
        '<meta name="generator" content="WordPress"><div data-v-app></div><script src="/jquery.js"></script><link rel="stylesheet" href="/other.css">';
      window.document.cookie = 'wordpress_test_cookie=COOKIE_CANARY';
      const result = collect();
      for (const source of traversalSources) expect(result.sources[source]).toBe('truncated');
      expect(result.sources['cookie-name']).toBe('available');
      expect(result.sources.header).toBe('unavailable');
      expect(result.sources['js-global']).toBe('unavailable');
      expect(result.features).toEqual([
        { source: 'cookie-name', key: 'name', value: 'wordpress-test-cookie' },
      ]);
      await window.happyDOM.abort();
    },
  );

  test('feature exhaustion marks unfinished traversal but still collects independent cookie names', async () => {
    const { window, collect } = setup();
    window.document.body.innerHTML = Array.from(
      { length: 2001 },
      (_, i) => `<meta name="generator" content="WordPress ${i}">`,
    ).join('');
    const result = collect();
    expect(result.features).toHaveLength(2000);
    for (const source of traversalSources) expect(result.sources[source]).toBe('truncated');
    expect(result.sources['cookie-name']).toBe('available');
    await window.happyDOM.abort();
  });

  test('traversal exceptions mark dependent sources failed and preserve independent cookies', async () => {
    const { window, collect } = setup();
    vi.spyOn(window.document, 'createTreeWalker').mockImplementation(() => {
      throw new Error('walk failed');
    });
    const result = collect();
    for (const source of traversalSources) expect(result.sources[source]).toBe('failed');
    expect(result.sources['cookie-name']).toBe('available');
    await window.happyDOM.abort();
  });

  test.each(['nodes', 'time'] as const)('%s limit marks unfinished traversal', async (limit) => {
    const { window } = setup();
    window.document.documentElement.setAttribute('data-v-app', '');
    if (limit === 'nodes') window.document.body.innerHTML = '<div></div>'.repeat(10000);
    let clockCalls = 0;
    const clock = () => (++clockCalls === 1 ? 0 : 501);
    if (limit === 'time') {
      vi.spyOn(performance, 'now').mockImplementation(clock);
      vi.spyOn(window.performance, 'now').mockImplementation(clock);
    }
    const result = CollectorPayloadSchema.parse(
      kind === 'production'
        ? isolatedCollector()
        : collectPageEvidence(window.document as unknown as Document, window.location.href, {}),
    );
    for (const source of traversalSources) expect(result.sources[source]).toBe('truncated');
    expect(result.sources['cookie-name']).toBe('available');
    expect(result.features.some((feature) => feature.value === 'vue-root')).toBe(limit === 'nodes');
    await window.happyDOM.abort();
  });
});

test.each([{ maxFeatures: 0 }, { maxBytes: 0 }, { maxNodes: 0 }])(
  'fixture root obeys budget %j and marks unfinished sources',
  (budget) => {
    const window = new Window({ url: 'https://fixture.test' });
    window.document.documentElement.setAttribute('data-v-app', '');
    const result = collectPageEvidence(
      window.document as unknown as Document,
      window.location.href,
      budget,
    );
    expect(result.features).toEqual([]);
    for (const source of traversalSources) expect(result.sources[source]).toBe('truncated');
    window.happyDOM.abort();
  },
);

test('fixture counts html itself against the node budget', () => {
  const window = new Window({ url: 'https://fixture.test' });
  window.document.documentElement.setAttribute('data-v-app', '');
  window.document.head.setAttribute('data-reactroot', '');
  const result = collectPageEvidence(window.document as unknown as Document, window.location.href, {
    maxNodes: 1,
  });
  expect(result.features).toEqual([{ source: 'html-marker', key: 'marker', value: 'vue-root' }]);
  expect(result.sources['html-marker']).toBe('truncated');
  window.happyDOM.abort();
});
