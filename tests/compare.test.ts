import { expect, test } from 'vitest';
import type { ScanReport } from '@stack-o-scope/shared';
import { ScanReportSchema } from '@stack-o-scope/shared';
import { compareReports, type ComparisonResult } from '../src/compare/compare.js';
import {
  buildComparisonJson,
  buildComparisonMarkdown,
  comparisonFileName,
} from '../src/compare/compare-export.js';

const capturedAt = '2026-11-09T12:00:00.000Z';
const SOURCES = {
  dom: 'available',
  'js-global': 'available',
  'script-url': 'available',
  meta: 'available',
  'html-marker': 'available',
  header: 'unavailable',
  'cookie-name': 'available',
  'resource-url': 'available',
  css: 'available',
} as const;

function detection(
  technologyId: string,
  overrides: {
    name?: string;
    category?: string;
    version?: string;
    status?: 'observed' | 'inferred' | 'conflicted';
  } = {},
): ScanReport['detections'][number] {
  return {
    technology: {
      id: technologyId,
      name: overrides.name ?? technologyId,
      category: (overrides.category ??
        'cms') as ScanReport['detections'][number]['technology']['category'],
    },
    confidence: 60,
    confidenceLevel: 'medium',
    status: overrides.status ?? 'observed',
    detectedAt: capturedAt,
    ruleIds: [`builtin-${technologyId}`],
    evidenceIds: [`feature-${technologyId}`],
    ...(overrides.version
      ? { version: { value: overrides.version, evidenceIds: [`feature-${technologyId}`] } }
      : {}),
  };
}

function makeReport(overrides: {
  scanId?: string;
  origin?: string;
  detections?: ScanReport['detections'];
  status?: 'complete' | 'partial';
  sources?: Partial<ScanReport['snapshot']['sources']>;
  catalogVersion?: string;
}): ScanReport {
  return {
    schemaVersion: 1,
    catalogVersion: overrides.catalogVersion ?? 'test-catalog-v1',
    scoringVersion: 1,
    ruleRevisions: [{ id: 'builtin-wordpress', revision: 1 }],
    snapshot: {
      schemaVersion: 1,
      scanId: overrides.scanId ?? 'scan-a',
      origin: overrides.origin ?? 'https://example.test',
      capturedAt,
      sources: { ...SOURCES, ...(overrides.sources ?? {}) },
      features: [],
    },
    durationMs: 10,
    status: overrides.status ?? 'complete',
    detections: overrides.detections ?? [detection('wordpress', { version: '6.5' })],
    diagnostics: [],
  };
}

test('identical scans compare as unchanged with no difference sections', () => {
  const report = makeReport({ scanId: 'scan-a' });
  const comparison = compareReports(report, report);
  expect(comparison.coverage).toMatchObject({ sameOrigins: true, coverageDiffers: false });
  expect(comparison.common).toHaveLength(1);
  expect(comparison.common[0]).toMatchObject({
    technologyId: 'wordpress',
    versionState: 'unchanged',
    categoryChanged: false,
  });
  expect(comparison.onlyInBase).toEqual([]);
  expect(comparison.onlyInTarget).toEqual([]);
  // Deterministic: identical inputs produce identical output.
  expect(compareReports(report, report)).toEqual(comparison);
});

test('versions are changed only when both sides have versions', () => {
  const base = makeReport({
    scanId: 'scan-a',
    detections: [detection('wordpress', { version: '6.5' })],
  });
  const changed = makeReport({
    scanId: 'scan-b',
    detections: [detection('wordpress', { version: '6.7.1' })],
  });
  const unknownTarget = makeReport({ scanId: 'scan-c', detections: [detection('wordpress')] });
  const unknownBase = makeReport({ scanId: 'scan-d', detections: [detection('wordpress')] });

  expect(compareReports(base, changed).common[0]).toMatchObject({
    versionState: 'changed',
    versionBase: '6.5',
    versionTarget: '6.7.1',
  });
  expect(compareReports(base, unknownTarget).common[0]).toMatchObject({
    versionState: 'unknown',
    versionBase: '6.5',
  });
  expect(compareReports(unknownBase, changed).common[0]).toMatchObject({
    versionState: 'unknown',
    versionTarget: '6.7.1',
  });
});

test('category changes are detected from the per-scan technology snapshots', () => {
  const base = makeReport({
    scanId: 'scan-a',
    detections: [detection('ghost', { category: 'cms' })],
  });
  const target = makeReport({
    scanId: 'scan-b',
    detections: [detection('ghost', { category: 'backend' })],
  });
  const comparison = compareReports(base, target);
  expect(comparison.common[0]).toMatchObject({
    technologyId: 'ghost',
    categoryChanged: true,
    categoryBase: 'cms',
    categoryTarget: 'backend',
  });
});

test('unequal coverage never labels a disappearance as a confirmed removal', () => {
  const full = makeReport({
    scanId: 'scan-full',
    detections: [detection('wordpress'), detection('ghost')],
  });
  const partial = makeReport({
    scanId: 'scan-partial',
    status: 'partial',
    sources: { css: 'truncated' },
    detections: [detection('wordpress')],
  });
  const comparison = compareReports(full, partial);
  expect(comparison.coverage.coverageDiffers).toBe(true);
  expect(comparison.coverage.notes.some((note) => note.includes('not proof of absence'))).toBe(
    true,
  );
  // The technology absent from the lower-coverage scan is listed factually.
  expect(comparison.onlyInBase.map((entry) => entry.technologyId)).toEqual(['ghost']);
  const markdown = buildComparisonMarkdown(comparison);
  expect(markdown).toContain('not observed in the target scan');
  expect(markdown).not.toMatch(/removed|no longer|disappeared/i);
});

test('different origins and catalog revisions are flagged in the metadata', () => {
  const base = makeReport({ scanId: 'scan-a', origin: 'https://a.test' });
  const target = makeReport({
    scanId: 'scan-b',
    origin: 'https://b.test',
    catalogVersion: 'test-catalog-v2',
  });
  const comparison = compareReports(base, target);
  expect(comparison.coverage.sameOrigins).toBe(false);
  expect(comparison.coverage.notes.some((note) => note.includes('Catalog revisions differ'))).toBe(
    true,
  );
});

test('comparison exports round-trip as JSON and render all sections as Markdown', () => {
  const comparison = compareReports(
    makeReport({ scanId: 'scan-a', detections: [detection('wordpress', { version: '6.5' })] }),
    makeReport({ scanId: 'scan-b', detections: [detection('wordpress', { version: '6.7.1' })] }),
  );
  const json = JSON.parse(buildComparisonJson(comparison)) as ComparisonResult;
  expect(json).toEqual(comparison);
  const markdown = buildComparisonMarkdown(comparison);
  expect(markdown).toContain('# Stack-O-Scope comparison');
  expect(markdown).toContain('version changed 6.5 → 6.7.1');
  expect(markdown).toContain('scan-a');
  expect(markdown).toContain('scan-b');
  expect(markdown).toContain('test-catalog-v1');
});

test('comparison filenames are allowlisted and collapse identical hosts', () => {
  const sameHost = compareReports(
    makeReport({ scanId: 'scan-a' }),
    makeReport({ scanId: 'scan-b' }),
  );
  expect(sameHost.coverage.sameOrigins).toBe(true);
  expect(comparisonFileName(sameHost, 'markdown')).toMatch(
    /^stack-o-scope-comparison-example\.test-\d{8}T\d{6}Z\.md$/,
  );
  const crossHost = compareReports(
    makeReport({ scanId: 'scan-a', origin: 'https://a.test' }),
    makeReport({ scanId: 'scan-b', origin: 'https://EX..b.test/x?\u0007' }),
  );
  const name = comparisonFileName(crossHost, 'json');
  expect(name).toMatch(/^stack-o-scope-comparison-a\.test-vs-[a-z0-9.-]+-\d{8}T\d{6}Z\.json$/);
  expect(name).not.toContain('..');
});

test('comparison results validate as plain JSON payloads', () => {
  const comparison = compareReports(makeReport({}), makeReport({ scanId: 'scan-b' }));
  // The JSON export must survive a round-trip through JSON without loss.
  const text = buildComparisonJson(comparison);
  expect(JSON.parse(text)).toEqual(comparison);
  expect(() => ScanReportSchema.parse(JSON.parse(text))).toThrow();
});
