import { afterEach, describe, expect, test, vi } from 'vitest';
import { detectionEngine } from '@stack-o-scope/detection-engine';
import { ScanSessionSchema } from '@stack-o-scope/shared';
import { productionRuleRegistry } from '@stack-o-scope/detection-rules';
import {
  ScanCoordinator,
  type ScanPlatform,
  type ScanTarget,
  type SessionStorage,
} from './scan-coordinator.js';

const now = '2026-11-04T12:00:00.000Z';
const payload = {
  sources: {
    dom: 'available',
    'js-global': 'available',
    'script-url': 'available',
    meta: 'available',
    'html-marker': 'available',
    header: 'unavailable',
    'cookie-name': 'available',
    'resource-url': 'available',
    css: 'available',
  },
  features: [{ source: 'meta', key: 'generator', value: 'wordpress', version: '6.5' }],
};

class MemoryStorage implements SessionStorage {
  readonly values = new Map<string, unknown>();
  failReads = false;
  failWrites = false;
  async get(key: string) {
    if (this.failReads) throw new Error('session storage read failed');
    return this.values.get(key);
  }
  async set(value: Record<string, unknown>) {
    if (this.failWrites) throw new Error('session storage quota failed');
    for (const [key, stored] of Object.entries(value)) this.values.set(key, stored);
  }
}

function createPlatform(overrides: Partial<ScanPlatform> = {}) {
  let id = 0;
  const target: ScanTarget = {
    tabId: 7,
    url: 'https://example.test/private/path?query=secret',
    documentId: 'doc-1',
  };
  const platform: ScanPlatform = {
    inspect: async () => target,
    collect: async () => payload,
    stillCurrent: async () => true,
    now: () => now,
    id: () => `scan-${++id}`,
    ...overrides,
  };
  return { platform, target };
}

async function waitForTerminal(coordinator: ScanCoordinator, scanId: string) {
  for (let attempt = 0; attempt < 50; attempt++) {
    const result = await coordinator.get(scanId);
    if (!['accepted', 'queued', 'running'].includes(result.state)) return result;
    await new Promise((resolve) => setTimeout(resolve, 0));
  }
  throw new Error('scan did not reach a terminal state');
}

describe('scan orchestration', () => {
  afterEach(() => vi.useRealTimers());
  const detect: ScanPlatform['detect'] = (collection) =>
    detectionEngine.detect(collection.snapshot, productionRuleRegistry.rules, {
      detectedAt: collection.snapshot.capturedAt,
      catalogVersion: productionRuleRegistry.catalogVersion,
      durationMs: collection.durationMs,
    });

  test.each(['supersession', 'navigation'] as const)(
    'discards completed report on %s and persists the next report',
    async (transition) => {
      const storage = new MemoryStorage();
      const { platform, target } = createPlatform({ detect });
      const coordinator = new ScanCoordinator(platform, storage);
      const first = await coordinator.start(target.tabId);
      expect((await waitForTerminal(coordinator, first.scanId)).state).toBe('completed');
      if (transition === 'navigation') await coordinator.navigationChanged(target.tabId);
      const second = await coordinator.start(target.tabId);
      expect(await waitForTerminal(coordinator, second.scanId)).toMatchObject({
        state: 'completed',
        storageWarning: false,
      });
      const session = ScanSessionSchema.parse(storage.values.get('scan-session-v1'));
      expect(session.jobs[0]).toMatchObject({ scanId: second.scanId, state: 'completed' });
      const invalidated = session.jobs.find((job) => job.scanId === first.scanId)!;
      expect(invalidated.state).toBe(transition === 'navigation' ? 'failed' : 'superseded');
      expect(invalidated).not.toHaveProperty('report');
      expect(invalidated).not.toHaveProperty('collection');
      const restarted = new ScanCoordinator(platform, storage);
      expect(await restarted.get(second.scanId)).toMatchObject({
        state: 'completed',
        storageWarning: false,
      });
    },
  );

  test.each(['supersession', 'navigation'] as const)(
    'keeps ownership after the final identity check during %s',
    async (transition) => {
      let release!: (value: boolean) => void;
      let reached!: () => void;
      const paused = new Promise<void>((resolve) => {
        reached = resolve;
      });
      let checks = 0;
      const { platform, target } = createPlatform({
        detect,
        stillCurrent: async () => {
          if (++checks !== 2) return true;
          reached();
          return new Promise<boolean>((resolve) => {
            release = resolve;
          });
        },
      });
      const storage = new MemoryStorage();
      const coordinator = new ScanCoordinator(platform, storage);
      const first = await coordinator.start(target.tabId);
      await paused;
      if (transition === 'navigation') await coordinator.navigationChanged(target.tabId);
      else {
        const second = await coordinator.start(target.tabId);
        await waitForTerminal(coordinator, second.scanId);
      }
      release(true);
      await new Promise((resolve) => setTimeout(resolve, 0));
      expect(await coordinator.get(first.scanId)).toMatchObject({
        state: transition === 'navigation' ? 'failed' : 'superseded',
      });
      const session = ScanSessionSchema.parse(storage.values.get('scan-session-v1'));
      expect(session.jobs.find((job) => job.scanId === first.scanId)).not.toHaveProperty('report');
    },
  );
  test('runs normalized production evidence through registry, report and session without private URLs', async () => {
    const storage = new MemoryStorage();
    let current = true;
    const { platform, target } = createPlatform({
      stillCurrentReport: async () => current,
      detect: (collection) =>
        detectionEngine.detect(collection.snapshot, productionRuleRegistry.rules, {
          detectedAt: collection.snapshot.capturedAt,
          catalogVersion: productionRuleRegistry.catalogVersion,
          durationMs: collection.durationMs,
        }),
    });
    const coordinator = new ScanCoordinator(platform, storage);
    const accepted = await coordinator.start(target.tabId);
    const result = await waitForTerminal(coordinator, accepted.scanId);
    expect(result).toMatchObject({
      state: 'completed',
      storageWarning: false,
      report: { detections: [{ technology: { id: 'wordpress' }, version: { value: '6.5' } }] },
    });
    expect(await coordinator.latest(target.tabId)).toEqual(result);
    expect(JSON.stringify([...storage.values.values()])).not.toMatch(/private\/path|query=secret/);
    current = false;
    expect(await coordinator.latest(target.tabId)).toMatchObject({
      state: 'failed',
      code: 'NAVIGATED',
    });
    expect(JSON.stringify([...storage.values.values()])).not.toContain('"report"');
  });

  test('retains a genuine partial report only in memory on unavailable storage', async () => {
    const storage = new MemoryStorage();
    storage.failWrites = true;
    const { platform, target } = createPlatform({
      collect: async () => ({ ...payload, sources: { ...payload.sources, css: 'truncated' } }),
      detect: (collection) =>
        detectionEngine.detect(collection.snapshot, productionRuleRegistry.rules, {
          detectedAt: collection.snapshot.capturedAt,
          catalogVersion: productionRuleRegistry.catalogVersion,
          durationMs: collection.durationMs,
        }),
    });
    const coordinator = new ScanCoordinator(platform, storage);
    const accepted = await coordinator.start(target.tabId);
    expect(await waitForTerminal(coordinator, accepted.scanId)).toMatchObject({
      state: 'completed',
      storageWarning: true,
      report: { status: 'partial' },
    });
    const partial = await coordinator.get(accepted.scanId);
    if (partial.state === 'completed')
      expect(partial.report.diagnostics).toContain('SOURCE_TRUNCATED');
    expect((await coordinator.latest(target.tabId)).state).toBe('completed');
  });
  test('acknowledges with a run ID and persists only sanitized origin plus bounded features', async () => {
    const storage = new MemoryStorage();
    const { platform, target } = createPlatform();
    const coordinator = new ScanCoordinator(platform, storage);
    const accepted = await coordinator.start(target.tabId);
    expect(accepted).toMatchObject({ state: 'accepted', scanId: 'scan-1' });
    const result = await waitForTerminal(coordinator, accepted.scanId);
    expect(result.state).toBe('collected');
    if (result.state !== 'collected') return;
    expect(result.collection.snapshot.origin).toBe('https://example.test');
    expect(result.collection.snapshot.features[0]).toMatchObject({
      value: 'wordpress',
      version: '6.5',
    });
    const serialized = JSON.stringify([...storage.values.values()]);
    for (const secret of ['/private/path', 'query=secret', 'https://example.test/private']) {
      expect(serialized).not.toContain(secret);
    }
  });

  test('rejects stale document results after navigation', async () => {
    let release!: (value: unknown) => void;
    const collection = new Promise<unknown>((resolve) => {
      release = resolve;
    });
    const { platform, target } = createPlatform({
      collect: async () => collection,
      stillCurrent: async () => false,
    });
    const coordinator = new ScanCoordinator(platform, new MemoryStorage());
    const accepted = await coordinator.start(target.tabId);
    await coordinator.navigationChanged(target.tabId);
    release(payload);
    const result = await waitForTerminal(coordinator, accepted.scanId);
    expect(result).toMatchObject({ state: 'failed', code: 'NAVIGATED' });
  });

  test('supersedes an older run per tab and never publishes its late result', async () => {
    let releaseFirst!: (value: unknown) => void;
    let calls = 0;
    const { platform, target } = createPlatform({
      collect: async () => {
        calls++;
        if (calls === 1)
          return new Promise((resolve) => {
            releaseFirst = resolve;
          });
        return payload;
      },
    });
    const coordinator = new ScanCoordinator(platform, new MemoryStorage());
    const first = await coordinator.start(target.tabId);
    const second = await coordinator.start(target.tabId);
    releaseFirst(payload);
    expect(await waitForTerminal(coordinator, first.scanId)).toMatchObject({ state: 'superseded' });
    expect((await waitForTerminal(coordinator, second.scanId)).state).toBe('collected');
  });

  test('recovers queued work as interrupted after worker restart', async () => {
    const storage = new MemoryStorage();
    const { platform, target } = createPlatform({
      inspect: async () => new Promise(() => undefined),
    });
    const coordinator = new ScanCoordinator(platform, storage);
    const accepted = await coordinator.start(target.tabId);
    const restarted = new ScanCoordinator(platform, storage);
    await restarted.recover();
    expect(await restarted.get(accepted.scanId)).toMatchObject({
      state: 'interrupted',
      code: 'INTERRUPTED',
    });
  });

  test('reports storage failure honestly while retaining current worker status', async () => {
    const storage = new MemoryStorage();
    storage.failWrites = true;
    const { platform, target } = createPlatform();
    const coordinator = new ScanCoordinator(platform, storage);
    const accepted = await coordinator.start(target.tabId);
    const result = await waitForTerminal(coordinator, accepted.scanId);
    expect(result).toMatchObject({ state: 'collected', storageWarning: true });
  });

  test('never invokes accessor properties on hostile collector envelopes', async () => {
    let getterCalled = false;
    const hostile: Record<string, unknown> = { sources: payload.sources };
    Object.defineProperty(hostile, 'features', {
      enumerable: true,
      get() {
        getterCalled = true;
        throw new Error('getter executed');
      },
    });
    const { platform, target } = createPlatform({ collect: async () => hostile });
    const coordinator = new ScanCoordinator(platform, new MemoryStorage());
    const accepted = await coordinator.start(target.tabId);
    expect(await waitForTerminal(coordinator, accepted.scanId)).toMatchObject({
      state: 'failed',
      code: 'VALIDATION_FAILED',
    });
    expect(getterCalled).toBe(false);
  });

  test('rejects oversize payloads before building normalized collection objects', async () => {
    const oversized = {
      sources: payload.sources,
      features: [{ source: 'meta', key: 'generator', value: 'x'.repeat(300_000) }],
    };
    const { platform, target } = createPlatform({ collect: async () => oversized });
    const coordinator = new ScanCoordinator(platform, new MemoryStorage());
    const accepted = await coordinator.start(target.tabId);
    expect(await waitForTerminal(coordinator, accepted.scanId)).toMatchObject({
      state: 'failed',
      code: 'VALIDATION_FAILED',
    });
  });

  test('keeps partial source status and reports unsupported/access-restricted pages without details', async () => {
    const partialPayload = {
      ...payload,
      sources: { ...payload.sources, css: 'truncated' },
    };
    const { platform, target } = createPlatform({ collect: async () => partialPayload });
    const coordinator = new ScanCoordinator(platform, new MemoryStorage());
    const partial = await coordinator.start(target.tabId);
    expect(await waitForTerminal(coordinator, partial.scanId)).toMatchObject({
      state: 'collected',
      collection: { status: 'partial' },
    });

    const restrictedPlatform = createPlatform({
      inspect: async () => {
        throw new Error('Cannot access contents of url chrome://settings');
      },
    });
    const restrictedCoordinator = new ScanCoordinator(
      restrictedPlatform.platform,
      new MemoryStorage(),
    );
    const restricted = await restrictedCoordinator.start(target.tabId);
    expect(await waitForTerminal(restrictedCoordinator, restricted.scanId)).toMatchObject({
      state: 'failed',
      code: 'RESTRICTED_PAGE',
    });

    const inaccessible = createPlatform({
      inspect: async () => {
        throw new Error('activeTab permission is required');
      },
    });
    const inaccessibleCoordinator = new ScanCoordinator(inaccessible.platform, new MemoryStorage());
    const access = await inaccessibleCoordinator.start(target.tabId);
    expect(await waitForTerminal(inaccessibleCoordinator, access.scanId)).toMatchObject({
      state: 'failed',
      code: 'ACCESS_REQUIRED',
    });
  });

  test('times out a hung collector with a safe terminal code', async () => {
    vi.useFakeTimers();
    const { platform, target } = createPlatform({
      collect: async () => new Promise(() => undefined),
    });
    const coordinator = new ScanCoordinator(platform, new MemoryStorage());
    const accepted = await coordinator.start(target.tabId);
    await vi.advanceTimersByTimeAsync(2500);
    expect(await coordinator.get(accepted.scanId)).toMatchObject({
      state: 'failed',
      code: 'COLLECTOR_TIMEOUT',
    });
  });
});
