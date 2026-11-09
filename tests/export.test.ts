// @vitest-environment happy-dom
import { expect, test } from 'vitest';
import { ScanReportSchema, type ScanReport } from '@stack-o-scope/shared';
import { detectionEngine } from '@stack-o-scope/detection-engine';
import { productionRuleRegistry } from '@stack-o-scope/detection-rules';
import { collectPageEvidence } from '../adapters/browser/page-collector.js';
import {
  MAX_EXPORT_BYTES,
  buildCsvExport,
  buildJsonExport,
  buildMarkdownExport,
  escapeCsvCell,
  exportFileName,
  ExportTooLargeError,
} from '../src/export/exporters.js';

const capturedAt = '2026-11-09T12:00:00.000Z';

function makeReport(scanId = 'scan-export-1', origin = 'https://example.test'): ScanReport {
  const source = document.implementation.createHTMLDocument('source');
  source.head.innerHTML = '<meta name="generator" content="WordPress 6.5.2">';
  source.body.innerHTML = '<div id="wpadminbar">PRIVATE_PAGE_TEXT</div>';
  const payload = collectPageEvidence(
    source as unknown as Document,
    `${origin}/private?secret=CANARY`,
  );
  return detectionEngine.detect(
    {
      schemaVersion: 1,
      scanId,
      origin,
      capturedAt,
      sources: payload.sources,
      features: payload.features.map((item, index) => ({
        ...item,
        id: `feature-${index}`,
        observedAt: capturedAt,
      })),
    },
    productionRuleRegistry.rules,
    {
      detectedAt: capturedAt,
      catalogVersion: productionRuleRegistry.catalogVersion,
      durationMs: 42,
    },
  );
}

test('JSON export round-trips through the report schema', () => {
  const report = makeReport();
  const parsed = ScanReportSchema.parse(JSON.parse(buildJsonExport(report)));
  expect(parsed).toEqual(report);
});

test('CSV export parses back into the exact citation rows', () => {
  const report = makeReport();
  const csv = buildCsvExport(report);
  const rows = parseCsv(csv);
  expect(rows[0]).toEqual([
    'scan_id',
    'origin',
    'captured_at_utc',
    'duration_ms',
    'status',
    'catalog_version',
    'scoring_version',
    'technology_id',
    'technology_name',
    'category',
    'detection_status',
    'confidence',
    'confidence_level',
    'version',
    'evidence_id',
    'evidence_source',
    'evidence_key',
    'evidence_value',
    'evidence_version',
    'rule_ids',
  ]);
  const citations = report.detections.reduce(
    (total, detection) => total + detection.evidenceIds.length,
    0,
  );
  expect(rows).toHaveLength(1 + citations);
  expect(csv.endsWith('\r\n')).toBe(true);
  // Quotes stay balanced on every record line: fields never leak across records.
  expect(csv.split('\r\n').every((line) => (line.match(/"/g)?.length ?? 0) % 2 === 0)).toBe(true);
});

/** Minimal RFC-4180-aware CSV parser for verifying actual exported bytes. */
function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let inQuotes = false;
  for (let index = 0; index < text.length; index++) {
    const char = text[index];
    if (inQuotes) {
      if (char === '"' && text[index + 1] === '"') {
        cell += '"';
        index++;
      } else if (char === '"') {
        inQuotes = false;
      } else {
        cell += char;
      }
    } else if (char === '"') {
      inQuotes = true;
    } else if (char === ',') {
      row.push(cell);
      cell = '';
    } else if (char === '\r' && text[index + 1] === '\n') {
      row.push(cell);
      rows.push(row);
      row = [];
      cell = '';
      index++;
    } else {
      cell += char;
    }
  }
  return rows;
}

test('CSV cells neutralize formula and control prefixes and double quotes', () => {
  for (const [input, expected] of [
    ['=HYPERLINK("http://evil.test")', '"\'=HYPERLINK(""http://evil.test"")"'],
    ['  =cmd', '"\'  =cmd"'],
    ['+1+1', '"\'+1+1"'],
    ['-2', '"\'-2"'],
    ['@SUM(A1)', '"\'@SUM(A1)"'],
    ['\tx', '"\'\tx"'],
    ['\rx', '"\'\rx"'],
    ['\nx', '"\'\nx"'],
    ['say "hi"', '"say ""hi"""'],
    ['plain', '"plain"'],
  ] as const) {
    expect(escapeCsvCell(input)).toBe(expected);
  }
});

test('CSV and Markdown exports never contain canaries, URL paths or query strings', () => {
  const report = makeReport();
  for (const bytes of [
    buildCsvExport(report),
    buildMarkdownExport(report),
    buildJsonExport(report),
  ]) {
    expect(bytes).not.toMatch(/PRIVATE_PAGE_TEXT|secret=CANARY|\/private/);
  }
});

test('Markdown export escapes structure, HTML and never builds links from data', () => {
  const base = makeReport();
  const hostile: ScanReport = {
    ...base,
    detections: [
      {
        ...base.detections[0]!,
        technology: {
          id: 'evil',
          name: '# Evil *techno_ [logy](http://evil.test) <script>',
          category: 'cms',
        },
        version: { value: '1.0', evidenceIds: base.detections[0]!.evidenceIds },
      },
    ],
  };
  const markdown = buildMarkdownExport(hostile);
  expect(markdown).toContain('\\# Evil \\*techno\\_ \\[logy\\](http://evil.test) &lt;script&gt;');
  // Data never becomes an active link destination: the sequence stays escaped as text.
  expect(markdown).not.toMatch(/[^\\]\]\(http:\/\/evil\.test\)/);
  // Heading structure is fixed: exactly one section for the single detection, and no
  // data value can introduce additional headings or list levels.
  expect(
    markdown
      .split('\n')
      .filter((line) => line.startsWith('## ') && !line.startsWith('## Collection notes')),
  ).toHaveLength(1);
});

test('export filenames are allowlisted, prefixed and timestamped in UTC', () => {
  const report = makeReport();
  expect(exportFileName(report, 'json')).toMatch(
    /^stack-o-scope-example\.test-\d{8}T\d{6}Z\.json$/,
  );
  expect(exportFileName(report, 'csv')).toMatch(/\.csv$/);
  expect(exportFileName(report, 'markdown')).toMatch(/\.md$/);

  const hostile: ScanReport = {
    ...report,
    snapshot: {
      ...report.snapshot,
      origin: 'https://EX\\ample..test/..//con?x=\u0007ä',
    },
  };
  const name = exportFileName(hostile, 'json');
  expect(name.startsWith('stack-o-scope-')).toBe(true);
  expect(name.endsWith('.json')).toBe(true);
  expect(name).toMatch(/^stack-o-scope-[a-z0-9.-]+-\d{8}T\d{6}Z\.json$/);
  // Control characters, separators and path fragments never survive (checked by code to
  // avoid a control-character regex literal).
  expect(name.includes(String.fromCharCode(7))).toBe(false);
  expect(name.includes(String.fromCharCode(92))).toBe(false);
  expect(name.includes(String.fromCharCode(47))).toBe(false);
  expect(name).not.toContain('..');
});

test('exports of empty reports stay readable (header-only CSV, empty-friendly JSON/MD)', () => {
  const report = makeReport();
  const empty: ScanReport = {
    ...report,
    detections: [],
    snapshot: { ...report.snapshot, features: [] },
  };
  expect(parseCsv(buildCsvExport(empty))).toHaveLength(1);
  const markdown = buildMarkdownExport(empty);
  expect(markdown).toContain('No technologies were recognized');
  expect(markdown).toContain('not proof of absence');
  expect(() => ScanReportSchema.parse(JSON.parse(buildJsonExport(empty)))).not.toThrow();
});

test('exports above the byte bound are refused for every format', () => {
  // Every builder emits the technology name, so one oversized name exercises all three.
  const oversized = {
    ...makeReport(),
    detections: [
      {
        ...makeReport().detections[0]!,
        technology: {
          id: 'huge',
          name: 'x'.repeat(MAX_EXPORT_BYTES + 1),
          category: 'cms',
        },
      },
    ],
  } as unknown as ScanReport;
  for (const build of [buildJsonExport, buildCsvExport, buildMarkdownExport]) {
    expect(() => build(oversized)).toThrow(ExportTooLargeError);
  }
});
