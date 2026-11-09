import { describe, expect, test } from 'vitest';
import type { ScanReport, ScanRepository, Settings } from '@stack-o-scope/shared';
import { DEFAULT_SETTINGS } from '@stack-o-scope/shared';
import { createHistoryArchiver } from './history-archiver.js';

const NOW = '2026-11-09T12:00:00.000Z';

function makeReport(scanId = 'scan-1'): ScanReport {
  return {
    schemaVersion: 1,
    catalogVersion: 'test-catalog-v1',
    scoringVersion: 1,
    ruleRevisions: [{ id: 'rule-a', revision: 1 }],
    snapshot: {
      schemaVersion: 1,
      scanId,
      origin: 'https://example.test',
      capturedAt: NOW,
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
      features: [
        { id: 'feature-1', source: 'meta', key: 'generator', value: 'wordpress', observedAt: NOW },
      ],
    },
    durationMs: 10,
    status: 'complete',
    detections: [
      {
        technology: { id: 'wordpress', name: 'WordPress', category: 'cms' },
        confidence: 60,
        confidenceLevel: 'medium',
        status: 'observed',
        detectedAt: NOW,
        ruleIds: ['rule-a'],
        evidenceIds: ['feature-1'],
      },
    ],
    diagnostics: [],
  };
}

function makeDeps(overrides: Partial<Parameters<typeof createHistoryArchiver>[0]> = {}) {
  const calls: {
    saves: number;
    prunes: number;
    prunePolicies: Array<{ retentionDays: number; maxScans: number; now: string }>;
  } = { saves: 0, prunes: 0, prunePolicies: [] };
  const deps = {
    repository: {
      save: async () => {
        calls.saves++;
      },
      prune: async (policy: { retentionDays: number; maxScans: number }, now: string) => {
        calls.prunes++;
        calls.prunePolicies.push({ ...policy, now });
        return 0;
      },
    } as unknown as ScanRepository,
    loadSettings: async (): Promise<unknown> => DEFAULT_SETTINGS,
    isTabIncognito: async () => false,
    now: () => NOW,
    ...overrides,
  };
  return { deps, calls };
}

describe('history archiver', () => {
  test('history disabled by default persists nothing', async () => {
    const { deps, calls } = makeDeps();
    await createHistoryArchiver(deps)(makeReport(), 7);
    expect(calls.saves).toBe(0);
    expect(calls.prunes).toBe(0);
  });

  test('invalid settings fall back to defaults (history off)', async () => {
    const { deps, calls } = makeDeps({ loadSettings: async () => ({ historyEnabled: 'yes' }) });
    await createHistoryArchiver(deps)(makeReport(), 7);
    expect(calls.saves).toBe(0);
  });

  test('an enabled setting saves and prunes with the configured policy', async () => {
    const { deps, calls } = makeDeps({
      loadSettings: async () =>
        ({
          ...DEFAULT_SETTINGS,
          historyEnabled: true,
          retentionDays: 14,
          maxScans: 100,
        }) as Settings,
    });
    await createHistoryArchiver(deps)(makeReport(), 7);
    expect(calls.saves).toBe(1);
    expect(calls.prunes).toBe(1);
    expect(calls.prunePolicies).toEqual([{ retentionDays: 14, maxScans: 100, now: NOW }]);
  });

  test('incognito tabs never write normal history', async () => {
    const { deps, calls } = makeDeps({
      loadSettings: async () => ({ ...DEFAULT_SETTINGS, historyEnabled: true }) as Settings,
      isTabIncognito: async () => true,
    });
    await createHistoryArchiver(deps)(makeReport(), 7);
    expect(calls.saves).toBe(0);
  });

  test('repository failures propagate to the caller', async () => {
    const { deps } = makeDeps({
      loadSettings: async () => ({ ...DEFAULT_SETTINGS, historyEnabled: true }) as Settings,
      repository: {
        save: async () => {
          throw new Error('quota');
        },
        prune: async () => 0,
      } as unknown as ScanRepository,
    });
    await expect(createHistoryArchiver(deps)(makeReport(), 7)).rejects.toThrow('quota');
  });
});
