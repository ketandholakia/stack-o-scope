import type { ComparisonResult } from './compare.js';
import { escapeMarkdownText, MAX_EXPORT_BYTES, ExportTooLargeError } from '../export/exporters.js';

export type ComparisonExportFormat = 'json' | 'markdown';

function bounded(format: ComparisonExportFormat, text: string): string {
  const bytes = new TextEncoder().encode(text).byteLength;
  if (bytes > MAX_EXPORT_BYTES) throw new ExportTooLargeError(format, bytes);
  return text;
}

export function buildComparisonJson(comparison: ComparisonResult): string {
  return bounded('json', `${JSON.stringify(comparison, null, 2)}\n`);
}

const SOURCE_LABELS: Record<string, string> = {
  dom: 'DOM',
  'js-global': 'JS globals',
  'script-url': 'Scripts',
  meta: 'Metadata',
  'html-marker': 'HTML markers',
  header: 'Headers',
  'cookie-name': 'Cookie names',
  'resource-url': 'Resources',
  css: 'CSS',
};

function sideBlock(title: string, side: ComparisonResult['base']): string[] {
  return [
    `### ${escapeMarkdownText(title)}`,
    '',
    `- Run: ${escapeMarkdownText(side.scanId)}`,
    `- Origin: ${escapeMarkdownText(side.origin)}`,
    `- Captured (UTC): ${escapeMarkdownText(side.capturedAt)}`,
    `- Collection status: ${escapeMarkdownText(side.status)}`,
    `- Catalog: ${escapeMarkdownText(side.catalogVersion)} · Scoring: v${side.scoringVersion}`,
    `- Sources: ${Object.entries(side.sources)
      .map(
        ([source, status]) =>
          `${escapeMarkdownText(SOURCE_LABELS[source] ?? source)} ${escapeMarkdownText(status)}`,
      )
      .join(', ')}`,
    `- Matched rule revisions: ${side.ruleRevisions.map((revision) => `${escapeMarkdownText(revision.id)} r${revision.revision}`).join(', ') || 'none'}`,
    '',
  ];
}

function versionText(entry: ComparisonResult['common'][number]): string {
  if (entry.versionState === 'changed')
    return `version changed ${escapeMarkdownText(entry.versionBase ?? 'unknown')} → ${escapeMarkdownText(entry.versionTarget ?? 'unknown')}`;
  if (entry.versionState === 'unchanged')
    return `version ${escapeMarkdownText(entry.versionBase ?? '')} (unchanged)`;
  return 'version unknown on one or both sides';
}

/** Fixed-structure Markdown; every data value is escaped and never a link destination. */
export function buildComparisonMarkdown(comparison: ComparisonResult): string {
  const lines: string[] = [
    '# Stack-O-Scope comparison',
    '',
    ...sideBlock('Base scan', comparison.base),
    ...sideBlock('Target scan', comparison.target),
    '## Coverage',
    '',
    `- Same origin: ${comparison.coverage.sameOrigins ? 'yes' : 'no'}`,
    ...comparison.coverage.notes.map((note) => `- ${escapeMarkdownText(note)}`),
    '',
  ];
  lines.push(`## Common technologies (${comparison.common.length})`, '');
  if (comparison.common.length === 0) lines.push('_No technologies were found in both scans._', '');
  for (const entry of comparison.common) {
    const categoryNote = entry.categoryChanged
      ? ` — category changed ${escapeMarkdownText(entry.categoryBase)} → ${escapeMarkdownText(entry.categoryTarget)}`
      : '';
    lines.push(
      `- ${escapeMarkdownText(entry.name)} (${escapeMarkdownText(entry.technologyId)}): ${versionText(entry)}${categoryNote}`,
    );
  }
  lines.push('', `## Only in the base scan (${comparison.onlyInBase.length})`, '');
  if (comparison.onlyInBase.length === 0) lines.push('_None._', '');
  for (const entry of comparison.onlyInBase) {
    lines.push(
      `- ${escapeMarkdownText(entry.name)} (${escapeMarkdownText(entry.technologyId)})${entry.version ? `, version ${escapeMarkdownText(entry.version)}` : ', version unknown'} — not observed in the target scan`,
    );
  }
  lines.push('', `## Only in the target scan (${comparison.onlyInTarget.length})`, '');
  if (comparison.onlyInTarget.length === 0) lines.push('_None._', '');
  for (const entry of comparison.onlyInTarget) {
    lines.push(
      `- ${escapeMarkdownText(entry.name)} (${escapeMarkdownText(entry.technologyId)})${entry.version ? `, version ${escapeMarkdownText(entry.version)}` : ', version unknown'} — not observed in the base scan`,
    );
  }
  lines.push(
    '',
    '---',
    '',
    'Missing findings are not proof of absence and are never labeled confirmed removals.',
    '',
  );
  return bounded('markdown', lines.join('\n'));
}

const EXTENSIONS: Readonly<Record<ComparisonExportFormat, string>> = {
  json: 'json',
  markdown: 'md',
};

function sanitizedHostname(origin: string): string {
  try {
    const allowed = new URL(origin).hostname
      .toLowerCase()
      .replaceAll(/[^a-z0-9.-]/g, '')
      .replaceAll(/\.{2,}/g, '.')
      .replace(/^\.+/, '')
      .slice(0, 60);
    return allowed.length > 0 ? allowed : 'unknown-host';
  } catch {
    return 'unknown-host';
  }
}

/** Fixed product prefix, allowlisted hostnames, UTC stamp, known extension. */
export function comparisonFileName(
  comparison: ComparisonResult,
  format: ComparisonExportFormat,
  now: string = comparison.base.capturedAt,
): string {
  const extension = EXTENSIONS[format];
  if (!extension) throw new Error('Unknown comparison format');
  const hosts =
    comparison.base.origin === comparison.target.origin
      ? sanitizedHostname(comparison.base.origin)
      : `${sanitizedHostname(comparison.base.origin)}-vs-${sanitizedHostname(comparison.target.origin)}`;
  const parsedDate = new Date(now);
  const stamp = Number.isNaN(parsedDate.getTime())
    ? 'unknown-date'
    : (() => {
        const iso = parsedDate.toISOString();
        return `${iso.slice(0, 4)}${iso.slice(5, 7)}${iso.slice(8, 10)}T${iso.slice(11, 13)}${iso.slice(14, 16)}${iso.slice(17, 19)}Z`;
      })();
  return `stack-o-scope-comparison-${hosts}-${stamp}.${extension}`;
}
