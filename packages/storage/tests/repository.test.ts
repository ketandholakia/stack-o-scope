import 'fake-indexeddb/auto';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import type { DetectionExplanation, DetectionRule, ScanReport } from '@stack-o-scope/shared';
import { HistoryDatabase } from '../src/db.js';
import { DexieScanRepository } from '../src/repository.js';

const T0 = '2026-11-09T12:00:00.000Z';

function makeReport(
  overrides: {
    scanId?: string;
    origin?: string;
    capturedAt?: string;
    technologyId?: string;
    version?: string;
    status?: 'complete' | 'partial';
  } = {},
): ScanReport {
  const scanId = overrides.scanId ?? 'scan-1';
  const capturedAt = overrides.capturedAt ?? T0;
  const technologyId = overrides.technologyId ?? 'wordpress';
  const version = overrides.version;
  return {
    schemaVersion: 1,
    catalogVersion: 'test-catalog-v1',
    scoringVersion: 1,
    ruleRevisions: [{ id: 'rule-a', revision: 1 }],
    snapshot: {
      schemaVersion: 1,
      scanId,
      origin: overrides.origin ?? 'https://example.test',
      capturedAt,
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
        {
          id: 'feature-1',
          source: 'meta',
          key: 'generator',
          value: technologyId,
          observedAt: capturedAt,
          ...(version ? { version } : {}),
        },
      ],
    },
    durationMs: 12,
    status: overrides.status ?? 'complete',
    detections: [
      {
        technology: { id: technologyId, name: 'Fixture Tech', category: 'cms' },
        confidence: 60,
        confidenceLevel: 'medium',
        status: 'observed',
        detectedAt: capturedAt,
        ruleIds: ['rule-a'],
        evidenceIds: ['feature-1'],
        ...(version ? { version: { value: version, evidenceIds: ['feature-1'] } } : {}),
      },
    ],
    diagnostics: [],
  };
}

async function rowCount(
  db: HistoryDatabase,
  table: 'scans' | 'detections' | 'evidence' | 'customRules' | 'technologies',
) {
  return db[table].count();
}

describe('DexieScanRepository', () => {
  let db: HistoryDatabase;
  let repository: DexieScanRepository;

  beforeEach(() => {
    db = new HistoryDatabase(`test-history-${Math.random().toString(36).slice(2)}`);
    repository = new DexieScanRepository(db);
  });

  afterEach(async () => {
    vi.restoreAllMocks();
    await db.delete();
  });

  test('save and get round-trip a report without loss', async () => {
    const report = makeReport({ version: '6.5' });
    await repository.save(report);
    expect(await repository.get('scan-1')).toEqual(report);
    expect(await repository.get('missing')).toBeUndefined();
  });

  test('a report carrying explanation data round-trips unchanged', async () => {
    const base = makeReport({ version: '6.5' });
    const explanation: DetectionExplanation = {
      families: [
        {
          family: 'meta',
          weight: 60,
          ruleId: 'rule-a',
          conditionId: 'cond-a',
          strength: 'specific',
        },
      ],
      caps: ['SINGLE_SPECIFIC_FAMILY_CAP_84'],
    };
    const report = {
      ...base,
      detections: base.detections.map((detection) => ({ ...detection, explanation })),
    };
    await repository.save(report);
    expect(await repository.get('scan-1')).toEqual(report);
  });

  test('saving the same report twice is idempotent', async () => {
    const report = makeReport({ version: '6.5' });
    await repository.save(report);
    await repository.save(report);
    expect(await rowCount(db, 'scans')).toBe(1);
    expect(await rowCount(db, 'detections')).toBe(1);
    expect(await rowCount(db, 'evidence')).toBe(1);
    expect(await repository.get('scan-1')).toEqual(report);
  });

  test('list orders newest first and filters by hostname, technology, before and limit', async () => {
    await repository.save(makeReport({ scanId: 'scan-a', capturedAt: '2026-11-01T00:00:00.000Z' }));
    await repository.save(
      makeReport({
        scanId: 'scan-b',
        origin: 'https://other.test',
        capturedAt: '2026-11-05T00:00:00.000Z',
        technologyId: 'vue',
      }),
    );
    await repository.save(makeReport({ scanId: 'scan-c', capturedAt: '2026-11-09T00:00:00.000Z' }));

    const all = await repository.list({ limit: 10 });
    expect(all.map((report) => report.snapshot.scanId)).toEqual(['scan-c', 'scan-b', 'scan-a']);
    expect(
      (await repository.list({ hostname: 'other.test', limit: 10 })).map((r) => r.snapshot.scanId),
    ).toEqual(['scan-b']);
    expect(
      (await repository.list({ technologyId: 'wordpress', limit: 10 })).map(
        (r) => r.snapshot.scanId,
      ),
    ).toEqual(['scan-c', 'scan-a']);
    expect(
      (await repository.list({ before: '2026-11-05T00:00:00.000Z', limit: 10 })).map(
        (r) => r.snapshot.scanId,
      ),
    ).toEqual(['scan-a']);
    expect((await repository.list({ limit: 2 })).map((r) => r.snapshot.scanId)).toEqual([
      'scan-c',
      'scan-b',
    ]);
  });

  test('delete cascades scan-owned rows but keeps the technology cache', async () => {
    await repository.save(makeReport({ version: '6.5' }));
    await repository.delete('scan-1');
    expect(await rowCount(db, 'scans')).toBe(0);
    expect(await rowCount(db, 'detections')).toBe(0);
    expect(await rowCount(db, 'evidence')).toBe(0);
    expect(await db.technologies.get('wordpress')).toBeDefined();
    expect(await repository.get('scan-1')).toBeUndefined();
  });

  test('clearHistory keeps custom rules; resetAll clears every store', async () => {
    await repository.save(makeReport());
    await db.customRules.put({
      id: 'rule-custom',
      technologyId: 'wordpress',
      enabled: false,
      updatedAt: T0,
      rule: {
        schemaVersion: 1,
        id: 'rule-custom',
        revision: 1,
        enabled: false,
        technology: { id: 'wordpress', name: 'WordPress', category: 'cms' },
        require: 'all',
        conditions: [
          {
            id: 'custom-cond',
            source: 'meta',
            key: 'generator',
            operator: 'equals',
            value: 'wordpress',
            caseSensitive: false,
            strength: 'specific',
            weight: 60,
          },
        ],
        exclude: [],
        conflictsWith: [],
      },
    });

    await repository.clearHistory();
    expect(await rowCount(db, 'scans')).toBe(0);
    expect(await rowCount(db, 'customRules')).toBe(1);

    await repository.save(makeReport());
    await repository.resetAll();
    for (const table of [
      'scans',
      'technologies',
      'detections',
      'evidence',
      'customRules',
    ] as const) {
      expect(await rowCount(db, table)).toBe(0);
    }
  });

  test('prune removes expired scans then enforces the scan cap', async () => {
    await repository.save(
      makeReport({ scanId: 'scan-old', capturedAt: '2026-10-01T00:00:00.000Z' }),
    );
    await repository.save(
      makeReport({ scanId: 'scan-mid', capturedAt: '2026-11-01T00:00:00.000Z' }),
    );
    await repository.save(
      makeReport({ scanId: 'scan-new', capturedAt: '2026-11-09T00:00:00.000Z' }),
    );

    // 30-day retention from 2026-11-09 removes scan-old (39 days old) but not scan-mid.
    expect(await repository.prune({ retentionDays: 30, maxScans: 3 }, T0)).toBe(1);
    expect(await repository.get('scan-old')).toBeUndefined();
    expect(await repository.get('scan-mid')).toBeDefined();

    expect(await repository.prune({ retentionDays: 365, maxScans: 1 }, T0)).toBe(1);
    expect(await repository.get('scan-new')).toBeDefined();
    expect(await repository.get('scan-mid')).toBeUndefined();
    expect(await repository.prune({ retentionDays: 365, maxScans: 1 }, T0)).toBe(0);
  });

  test('records survive opening a fresh database instance (restart persistence)', async () => {
    const report = makeReport({ version: '6.5' });
    await repository.save(report);
    db.close();
    const reopened = new DexieScanRepository(new HistoryDatabase(db.name));
    expect(await reopened.get('scan-1')).toEqual(report);
    await reopened.delete('scan-1');
  });

  test('a failed migration rejects without deleting existing data', async () => {
    const report = makeReport({ version: '6.5' });
    await repository.save(report);
    db.close();

    class BrokenUpgrade extends HistoryDatabase {
      constructor(name: string) {
        super(name);
        this.version(2)
          .stores({})
          .upgrade(() => {
            throw new Error('migration boom');
          });
      }
    }
    const broken = new BrokenUpgrade(db.name);
    await expect(broken.open()).rejects.toThrow('migration boom');

    // The v1 database is still intact and openable; nothing was deleted to recover.
    const reopened = new DexieScanRepository(new HistoryDatabase(db.name));
    expect(await reopened.get('scan-1')).toEqual(report);
    await reopened.delete('scan-1');
  });

  test('quota failures propagate from save', async () => {
    const quota = new DOMException('quota exceeded', 'QuotaExceededError');
    vi.spyOn(db.evidence, 'put').mockRejectedValue(quota);
    // Dexie rethrows quota errors under its own QuotaExceededError class, keeping the
    // original as `inner`; the caller still sees a quota-shaped failure.
    await expect(repository.save(makeReport())).rejects.toMatchObject({
      name: 'QuotaExceededError',
      inner: quota,
    });
  });

  test('a scan whose evidence rows are missing reassembles to undefined', async () => {
    await repository.save(makeReport());
    await db.evidence.clear();
    expect(await repository.get('scan-1')).toBeUndefined();
    // list() skips unreconstructable scans instead of failing the whole query.
    expect(await repository.list({ limit: 10 })).toEqual([]);
  });
});

test('custom-rule CRUD round-trips through the repository', async () => {
  const db = new HistoryDatabase(`crud-${Math.random().toString(36).slice(2)}`);
  const repository = new DexieScanRepository(db);
  try {
    const rule: DetectionRule = {
      schemaVersion: 1,
      id: 'custom-rule-x',
      revision: 1,
      enabled: false,
      technology: { id: 'ghost', name: 'Ghost', category: 'cms' },
      require: 'all',
      conditions: [
        {
          id: 'ghost-cond',
          source: 'meta',
          key: 'generator',
          operator: 'equals',
          value: 'ghost',
          caseSensitive: false,
          strength: 'specific',
          weight: 60,
        },
      ],
      exclude: [],
      conflictsWith: [],
    };
    const row = { id: 'custom-rule-x', technologyId: 'ghost', enabled: false, updatedAt: T0, rule };
    await repository.putCustomRule(row);
    expect(await repository.getCustomRule('custom-rule-x')).toEqual(row);
    const listed = await repository.listCustomRules();
    expect(listed.map((entry) => entry.id)).toContain('custom-rule-x');
    await repository.putCustomRule({
      ...row,
      enabled: true,
      updatedAt: '2026-11-10T00:00:00.000Z',
    });
    expect((await repository.getCustomRule('custom-rule-x'))?.enabled).toBe(true);
    await repository.deleteCustomRule('custom-rule-x');
    expect(await repository.getCustomRule('custom-rule-x')).toBeUndefined();
  } finally {
    await db.delete();
  }
});
