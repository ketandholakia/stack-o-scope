import type { ScanReport } from '@stack-o-scope/shared';

/** Defensive export bound beyond the schema's own limits (500 detections × ≤2000 features). */
export const MAX_EXPORT_BYTES = 4 * 1024 * 1024;

export type ExportFormat = 'json' | 'csv' | 'markdown';

export class ExportTooLargeError extends Error {
  constructor(format: ExportFormat, bytes: number) {
    super(`Export exceeded ${MAX_EXPORT_BYTES} bytes (${bytes})`);
    this.name = 'ExportTooLargeError';
    this.format = format;
  }
  readonly format: ExportFormat;
}

function bounded(format: ExportFormat, text: string): string {
  const bytes = new TextEncoder().encode(text).byteLength;
  if (bytes > MAX_EXPORT_BYTES) throw new ExportTooLargeError(format, bytes);
  return text;
}

/** JSON is the validated report envelope itself; the engine already orders it canonically. */
export function buildJsonExport(report: ScanReport): string {
  return bounded('json', `${JSON.stringify(report, null, 2)}\n`);
}

/**
 * CSV escaping per docs/SECURITY.md: quote every field, double embedded quotes, and
 * neutralize spreadsheet formula/control prefixes (`=`, `+`, `-`, `@`, tab, CR, LF,
 * including leading-whitespace variants) with a `'` prefix.
 */
export function escapeCsvCell(value: string): string {
  const neutralized = /^\s*(?:[=+\-@\t\r\n])/.test(value) ? `'${value}` : value;
  return `"${neutralized.replaceAll('"', '""')}"`;
}

const CSV_COLUMNS = [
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
] as const;

/** One row per matched evidence citation; header-only for empty reports. CRLF per RFC 4180. */
export function buildCsvExport(report: ScanReport): string {
  const lines: string[] = [CSV_COLUMNS.map((column) => escapeCsvCell(column)).join(',')];
  const features = new Map(report.snapshot.features.map((feature) => [feature.id, feature]));
  for (const detection of report.detections) {
    for (const evidenceId of detection.evidenceIds) {
      const feature = features.get(evidenceId);
      if (!feature) continue;
      const cells = [
        report.snapshot.scanId,
        report.snapshot.origin,
        report.snapshot.capturedAt,
        String(report.durationMs),
        report.status,
        report.catalogVersion,
        String(report.scoringVersion),
        detection.technology.id,
        detection.technology.name,
        detection.technology.category,
        detection.status,
        String(detection.confidence),
        detection.confidenceLevel,
        detection.version?.value ?? '',
        feature.id,
        feature.source,
        feature.key,
        feature.value,
        feature.version ?? '',
        detection.ruleIds.join(' '),
      ];
      lines.push(cells.map(escapeCsvCell).join(','));
    }
  }
  return bounded('csv', `${lines.join('\r\n')}\r\n`);
}

/** Backslash-escapes the characters that would change Markdown structure. */
export function escapeMarkdownText(value: string): string {
  return (
    value
      .replaceAll('&', '&amp;')
      .replaceAll('<', '&lt;')
      .replaceAll('>', '&gt;')
      // Mid-line dashes stay readable (scan IDs, versions); data values are never rendered
      // at line start, so a leading dash cannot create a list item.
      .replaceAll(/([\\`*_[\]#>|~])/g, '\\$1')
  );
}

function formatCaps(report: ScanReport): string[] {
  const sentences: string[] = [];
  if (report.diagnostics.includes('SOURCE_FAILED'))
    sentences.push('A collection source failed; its signals were unavailable.');
  if (report.diagnostics.includes('SOURCE_TRUNCATED'))
    sentences.push('A collection source was truncated at its budget.');
  if (report.diagnostics.includes('INSUFFICIENT_EVIDENCE'))
    sentences.push('Some weak signals stayed diagnostic-only and are not reported.');
  if (report.diagnostics.includes('EXCLUSION_UNAVAILABLE'))
    sentences.push('An exclusion could not be evaluated because its source was unavailable.');
  if (report.diagnostics.includes('VERSION_CONFLICT'))
    sentences.push('Disagreeing versions were found; no single version was established.');
  if (report.diagnostics.includes('TECHNOLOGY_CONFLICT'))
    sentences.push('Conflicting technologies were found; neither is established.');
  return sentences;
}

/**
 * Fixed-structure Markdown. Data values are escaped and never used as link destinations;
 * unreported observations are not included (matched evidence only, per docs/DATA_MODEL.md).
 */
export function buildMarkdownExport(report: ScanReport): string {
  const { snapshot } = report;
  const lines: string[] = [
    '# Stack-O-Scope scan report',
    '',
    `- Run: ${escapeMarkdownText(snapshot.scanId)}`,
    `- Origin: ${escapeMarkdownText(snapshot.origin)}`,
    `- Captured (UTC): ${escapeMarkdownText(snapshot.capturedAt)}`,
    `- Collection status: ${escapeMarkdownText(report.status)} (${report.durationMs} ms)`,
    `- Catalog: ${escapeMarkdownText(report.catalogVersion)} · Scoring: v${report.scoringVersion}`,
    '',
    `Recognized technologies: ${report.detections.length}. This report contains matched, sanitized evidence only; it never proves an implementation and never includes raw page data.`,
    '',
  ];
  if (formatCaps(report).length > 0) {
    lines.push('## Collection notes', '');
    for (const sentence of formatCaps(report)) lines.push(`- ${escapeMarkdownText(sentence)}`);
    lines.push('');
  }
  if (report.detections.length === 0) {
    lines.push(
      '## Recognized technologies',
      '',
      'No technologies were recognized from the available signals. This is not proof of absence.',
      '',
    );
  }
  for (const detection of report.detections) {
    lines.push(
      `## ${escapeMarkdownText(detection.technology.name)}`,
      '',
      `- Category: ${escapeMarkdownText(detection.technology.category)}`,
      `- Status: ${escapeMarkdownText(detection.status)} · Confidence: ${detection.confidence}/100 (${detection.confidenceLevel})`,
      detection.version
        ? `- Version: ${escapeMarkdownText(detection.version.value)}`
        : '- Version: unknown',
    );
    if (detection.explanation && detection.explanation.families.length > 0) {
      lines.push(
        `- Signal families: ${detection.explanation.families
          .map((entry) => `${escapeMarkdownText(entry.family)} ${entry.weight} (${entry.strength})`)
          .join(', ')}`,
      );
    }
    if (detection.explanation?.caps.includes('SINGLE_SPECIFIC_FAMILY_CAP_84'))
      lines.push('- Capped at 84: signals come from a single evidence family.');
    if (detection.explanation?.caps.includes('CONFLICT_CAP_59'))
      lines.push('- Capped at 59: a technology conflict; neither technology is established.');
    lines.push('', '### Matched evidence', '');
    for (const evidenceId of detection.evidenceIds) {
      const feature = snapshot.features.find((entry) => entry.id === evidenceId);
      if (!feature) continue;
      const versionSuffix = feature.version
        ? ` (version signal ${escapeMarkdownText(feature.version)})`
        : '';
      lines.push(
        `- ${escapeMarkdownText(feature.source)} · ${escapeMarkdownText(feature.key)}: ${escapeMarkdownText(feature.value)}${versionSuffix}`,
      );
    }
    lines.push('');
  }
  lines.push(
    '---',
    '',
    `Rule revisions: ${report.ruleRevisions.map((rule) => `${escapeMarkdownText(rule.id)} r${rule.revision}`).join(', ')}.`,
    '',
  );
  return bounded('markdown', lines.join('\n'));
}

const EXPORT_EXTENSIONS: Readonly<Record<ExportFormat, string>> = {
  json: 'json',
  csv: 'csv',
  markdown: 'md',
};

/**
 * Fixed product prefix + allowlisted hostname + UTC timestamp + known extension, per
 * docs/SECURITY.md: separators, device names and control characters never survive.
 */
export function exportFileName(
  report: ScanReport,
  format: ExportFormat,
  now: string = report.snapshot.capturedAt,
): string {
  const extension = EXPORT_EXTENSIONS[format];
  if (!extension) throw new Error('Unknown export format');
  const parsedDate = new Date(now);
  const stamp = Number.isNaN(parsedDate.getTime())
    ? 'unknown-date'
    : (() => {
        const iso = parsedDate.toISOString();
        return `${iso.slice(0, 4)}${iso.slice(5, 7)}${iso.slice(8, 10)}T${iso.slice(11, 13)}${iso.slice(14, 16)}${iso.slice(17, 19)}Z`;
      })();
  const hostname = sanitizedHostname(report.snapshot.origin);
  return `stack-o-scope-${hostname}-${stamp}.${extension}`;
}

function sanitizedHostname(origin: string): string {
  let hostname: string;
  try {
    hostname = new URL(origin).hostname;
  } catch {
    hostname = 'unknown-host';
  }
  const allowed = hostname
    .toLowerCase()
    .replaceAll(/[^a-z0-9.-]/g, '')
    .replaceAll(/\.{2,}/g, '.')
    .replace(/^\.+/, '')
    .slice(0, 80);
  return allowed.length > 0 ? allowed : 'unknown-host';
}
