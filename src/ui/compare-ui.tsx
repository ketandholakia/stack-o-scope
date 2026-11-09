import React from 'react';
import type { ScanReport } from '@stack-o-scope/shared';
import { compareReports, type ComparisonResult } from '../compare/compare.js';
import {
  buildComparisonJson,
  buildComparisonMarkdown,
  comparisonFileName,
} from '../compare/compare-export.js';
import { downloadText } from '../export/download-text.js';
import { requestHistory } from './history-ui.js';

function time(value: string) {
  return new Date(value).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
}

function optionLabel(report: ScanReport): string {
  try {
    return `${new URL(report.snapshot.origin).hostname} · ${time(report.snapshot.capturedAt)} · ${report.snapshot.scanId.slice(0, 12)}`;
  } catch {
    return `${report.snapshot.scanId.slice(0, 12)} · ${time(report.snapshot.capturedAt)}`;
  }
}

const VERSION_LABELS: Record<string, string> = {
  unchanged: 'version unchanged',
  changed: 'version changed',
  unknown: 'version unknown on one or both sides',
};

/**
 * Historical comparison (F10): pure client-side comparison of two selected saved scans.
 * Missing findings are never labeled confirmed removals; unknown versions stay unknown.
 */
export function CompareView() {
  const [reports, setReports] = React.useState<ScanReport[] | null>(null);
  const [baseId, setBaseId] = React.useState('');
  const [targetId, setTargetId] = React.useState('');
  const [comparison, setComparison] = React.useState<ComparisonResult | null>(null);
  const [error, setError] = React.useState('');
  const [status, setStatus] = React.useState('');

  React.useEffect(() => {
    void (async () => {
      try {
        const list = await requestHistory({ type: 'history.list', limit: 50 });
        if (list.state === 'history') setReports(list.reports);
      } catch (reason) {
        setError(reason instanceof Error ? reason.message : 'History is unavailable.');
      }
    })();
  }, []);

  const base = reports?.find((report) => report.snapshot.scanId === baseId);
  const target = reports?.find((report) => report.snapshot.scanId === targetId);

  const run = () => {
    if (!base || !target || baseId === targetId) return;
    setStatus('');
    setComparison(compareReports(base, target));
  };

  const exportComparison = (format: 'json' | 'markdown') => {
    if (!comparison) return;
    try {
      const text =
        format === 'json' ? buildComparisonJson(comparison) : buildComparisonMarkdown(comparison);
      const fileName = comparisonFileName(comparison, format);
      const byteLength = downloadText(
        text,
        fileName,
        format === 'json' ? 'application/json' : 'text/markdown',
      );
      setStatus(`Downloaded ${fileName} · ${byteLength} bytes`);
    } catch (reason) {
      setStatus(
        reason instanceof Error
          ? `Export failed: ${reason.message}`
          : 'Export failed for an unknown reason.',
      );
    }
  };

  return (
    <section aria-label="Compare saved scans" className="compare">
      <h2>Compare</h2>
      <p className="micro">
        Compares two saved scans by stable technology ID. A missing finding is not proof of absence
        and is never labeled a confirmed removal; versions missing on either side stay unknown.
      </p>
      {error && (
        <p role="alert" className="notice">
          {error}
        </p>
      )}
      {reports !== null && reports.length < 2 ? (
        <p className="empty-note">
          Comparison needs at least two saved scans. Enable history, scan pages, then return here.
        </p>
      ) : reports === null ? (
        <p className="empty-note">Loading saved scans…</p>
      ) : (
        <>
          <div className="compare-selects">
            <label>
              Base scan
              <select value={baseId} onChange={(event) => setBaseId(event.target.value)}>
                <option value="">Select a scan…</option>
                {reports.map((report) => (
                  <option key={report.snapshot.scanId} value={report.snapshot.scanId}>
                    {optionLabel(report)}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Target scan
              <select value={targetId} onChange={(event) => setTargetId(event.target.value)}>
                <option value="">Select a scan…</option>
                {reports.map((report) => (
                  <option key={report.snapshot.scanId} value={report.snapshot.scanId}>
                    {optionLabel(report)}
                  </option>
                ))}
              </select>
            </label>
          </div>
          {base && target && (
            <p className="micro" role="status">
              Comparing {base.snapshot.scanId.slice(0, 12)} ({base.status}) with{' '}
              {target.snapshot.scanId.slice(0, 12)} ({target.status}).
            </p>
          )}
          <div className="rules-actions">
            <button type="button" disabled={!base || !target || baseId === targetId} onClick={run}>
              Compare
            </button>
          </div>
          {comparison && (
            <>
              <div className="rules-actions">
                <button type="button" onClick={() => exportComparison('json')}>
                  Export JSON
                </button>
                <button type="button" onClick={() => exportComparison('markdown')}>
                  Export Markdown
                </button>
              </div>
              {status && (
                <p className="export-status" role="status">
                  {status}
                </p>
              )}
              <div className="compare-coverage">
                <h3>Coverage</h3>
                <p className="micro">
                  {comparison.coverage.sameOrigins ? 'Same origin.' : 'Different origins.'}{' '}
                  {comparison.coverage.coverageDiffers
                    ? 'Collection coverage differs; differences may reflect coverage, not the page.'
                    : 'Collection coverage matches.'}
                </p>
                {comparison.base.catalogVersion !== comparison.target.catalogVersion && (
                  <p className="notice">
                    Catalog revisions differ ({comparison.base.catalogVersion} vs{' '}
                    {comparison.target.catalogVersion}).
                  </p>
                )}
              </div>
              <div className="compare-section">
                <h3>Common technologies ({comparison.common.length})</h3>
                {comparison.common.length === 0 ? (
                  <p className="empty-note">No technologies found in both scans.</p>
                ) : (
                  <ul className="compare-list">
                    {comparison.common.map((entry) => (
                      <li key={entry.technologyId}>
                        <strong>{entry.name}</strong>{' '}
                        <span className="muted">
                          {VERSION_LABELS[entry.versionState]}
                          {entry.versionState === 'changed' &&
                            `: ${entry.versionBase} → ${entry.versionTarget}`}
                          {entry.categoryChanged &&
                            ` · category changed ${entry.categoryBase} → ${entry.categoryTarget}`}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
              <div className="compare-section">
                <h3>Only in the base scan ({comparison.onlyInBase.length})</h3>
                {comparison.onlyInBase.length === 0 ? (
                  <p className="empty-note">None.</p>
                ) : (
                  <ul className="compare-list">
                    {comparison.onlyInBase.map((entry) => (
                      <li key={entry.technologyId}>
                        <strong>{entry.name}</strong>{' '}
                        <span className="muted">
                          {entry.version ? `version ${entry.version}` : 'version unknown'} — not
                          observed in the target scan
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
              <div className="compare-section">
                <h3>Only in the target scan ({comparison.onlyInTarget.length})</h3>
                {comparison.onlyInTarget.length === 0 ? (
                  <p className="empty-note">None.</p>
                ) : (
                  <ul className="compare-list">
                    {comparison.onlyInTarget.map((entry) => (
                      <li key={entry.technologyId}>
                        <strong>{entry.name}</strong>{' '}
                        <span className="muted">
                          {entry.version ? `version ${entry.version}` : 'version unknown'} — not
                          observed in the base scan
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </>
          )}
        </>
      )}
    </section>
  );
}
