import type { ScanReport } from '@stack-o-scope/shared';
import {
  buildCsvExport,
  buildJsonExport,
  buildMarkdownExport,
  exportFileName,
  type ExportFormat,
} from './exporters.js';
import { downloadText } from './download-text.js';

const MIME_TYPES: Readonly<Record<ExportFormat, string>> = {
  json: 'application/json',
  csv: 'text/csv',
  markdown: 'text/markdown',
};

const BUILDERS: Readonly<Record<ExportFormat, (report: ScanReport) => string>> = {
  json: buildJsonExport,
  csv: buildCsvExport,
  markdown: buildMarkdownExport,
};

/**
 * Local-only download via Blob/object URL and an anchor click — no downloads permission
 * (forbidden in v0.1). The object URL is always revoked; the anchor is removed.
 */
export function downloadReport(
  report: ScanReport,
  format: ExportFormat,
): { fileName: string; byteLength: number } {
  const text = BUILDERS[format](report);
  const fileName = exportFileName(report, format);
  const byteLength = downloadText(text, fileName, MIME_TYPES[format]);
  return { fileName, byteLength };
}
