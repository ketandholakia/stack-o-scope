import React from 'react';
import {
  PROTOCOL_VERSION,
  ResponseSchema,
  type Response,
  type ScanReport,
  type Settings,
  type SettingsPatch,
} from '@stack-o-scope/shared';
import { Report } from './scan-ui.js';

export type HistoryResult = Extract<Response, { ok: true }>['result'];
/** Request payloads without the envelope fields requestHistory adds. */
type HistoryRequestBody =
  | { type: 'history.list'; hostname?: string; technologyId?: string; limit: number }
  | { type: 'history.get'; scanId: string }
  | { type: 'history.delete'; scanId: string }
  | { type: 'history.clear' }
  | { type: 'history.resetAll' }
  | { type: 'settings.get' }
  | { type: 'settings.update'; patch: SettingsPatch };

export async function requestHistory(data: HistoryRequestBody): Promise<HistoryResult> {
  const requestId = `req-${crypto.randomUUID()}`;
  const response = ResponseSchema.safeParse(
    await chrome.runtime.sendMessage({ protocolVersion: PROTOCOL_VERSION, requestId, ...data }),
  );
  if (!response.success || response.data.requestId !== requestId)
    throw new Error('Invalid history response.');
  if (!response.data.ok)
    throw new Error(
      response.data.code === 'STORAGE_UNAVAILABLE'
        ? 'Saved history is unavailable right now. Your current scan results are unaffected.'
        : 'The history request failed.',
    );
  return response.data.result;
}

function time(value: string) {
  return new Date(value).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
}

function detectionSummary(report: ScanReport): string {
  if (report.detections.length === 0) return 'No technologies recognized';
  return report.detections
    .map((detection) =>
      detection.version
        ? `${detection.technology.name} ${detection.version.value}`
        : detection.technology.name,
    )
    .join(' · ');
}

function settingsErrorMessage(): string {
  return 'History settings are unavailable right now.';
}

/**
 * Durable, opt-in scan history. Reports come from IndexedDB through typed RPC and are
 * rendered by the same Report component as live scans; nothing here fabricates data.
 */
export function HistoryView() {
  const [reports, setReports] = React.useState<ScanReport[] | null>(null);
  const [settings, setSettings] = React.useState<Settings | null>(null);
  const [error, setError] = React.useState('');
  const [openScanId, setOpenScanId] = React.useState<string | null>(null);
  const [query, setQuery] = React.useState('');
  const [confirming, setConfirming] = React.useState<'clear' | 'reset' | null>(null);
  const [busy, setBusy] = React.useState(false);

  const refresh = React.useCallback(async () => {
    try {
      const [list, current] = await Promise.all([
        requestHistory({ type: 'history.list', limit: 50 }),
        requestHistory({ type: 'settings.get' }),
      ]);
      setReports(list.state === 'history' ? list.reports : []);
      setSettings(current.state === 'settings' ? current.settings : null);
      setError('');
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'History is unavailable.');
    }
  }, []);

  React.useEffect(() => {
    void refresh();
  }, [refresh]);

  const mutate = async (data: HistoryRequestBody) => {
    setBusy(true);
    try {
      const result = await requestHistory(data);
      if (result.state === 'settings') setSettings(result.settings);
      if (result.state === 'deleted') setOpenScanId(null);
      if (result.state === 'cleared') {
        setConfirming(null);
        setOpenScanId(null);
      }
      const list = await requestHistory({ type: 'history.list', limit: 50 });
      if (list.state === 'history') setReports(list.reports);
      setError('');
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'The history action failed.');
    } finally {
      setBusy(false);
    }
  };

  const updateSettings = (patch: SettingsPatch) => {
    void mutate({ type: 'settings.update', patch });
  };

  const openReport = reports?.find((report) => report.snapshot.scanId === openScanId);
  if (openReport)
    return (
      <section aria-label="Saved scan report" className="history-detail">
        <button type="button" onClick={() => setOpenScanId(null)} disabled={busy}>
          ← Back to history
        </button>
        <p className="muted">Saved snapshot from {time(openReport.snapshot.capturedAt)}</p>
        <Report report={openReport} />
      </section>
    );

  const trimmed = query.trim().toLocaleLowerCase();
  const visible = (reports ?? []).filter(
    (report) =>
      trimmed === '' ||
      report.snapshot.origin.toLocaleLowerCase().includes(trimmed) ||
      report.detections.some((detection) =>
        detection.technology.name.toLocaleLowerCase().includes(trimmed),
      ),
  );
  const grouped = new Map<string, ScanReport[]>();
  for (const report of visible) {
    const hostname = new URL(report.snapshot.origin).hostname;
    const bucket = grouped.get(hostname);
    if (bucket) bucket.push(report);
    else grouped.set(hostname, [report]);
  }

  return (
    <section aria-label="Saved scan history" className="history">
      <h2>History</h2>
      {error && (
        <p role="alert" className="notice">
          {error}
        </p>
      )}
      <details className="history-settings">
        <summary>History settings</summary>
        {settings ? (
          <>
            <label className="setting-row">
              <input
                type="checkbox"
                checked={settings.historyEnabled}
                onChange={(event) => updateSettings({ historyEnabled: event.target.checked })}
              />
              Save scan reports on this device
            </label>
            <label className="setting-row">
              Keep at most{' '}
              <input
                type="number"
                min={1}
                max={365}
                value={settings.retentionDays}
                onChange={(event) => {
                  const days = Number(event.target.value);
                  if (Number.isInteger(days) && days >= 1 && days <= 365)
                    updateSettings({ retentionDays: days });
                }}
              />{' '}
              days and{' '}
              <input
                type="number"
                min={1}
                max={500}
                value={settings.maxScans}
                onChange={(event) => {
                  const scans = Number(event.target.value);
                  if (Number.isInteger(scans) && scans >= 1 && scans <= 500)
                    updateSettings({ maxScans: scans });
                }}
              />{' '}
              scans
            </label>
            <p className="micro">
              Old records are removed at the next history activity, not at an exact wall-clock time.
              History is off by default; incognito tabs are never saved.
            </p>
          </>
        ) : (
          <p className="notice">{settingsErrorMessage()}</p>
        )}
      </details>
      {reports === null ? (
        <p className="empty-note">Loading saved scans…</p>
      ) : reports.length === 0 ? (
        <p className="empty-note">
          No saved scans. History is off by default; enable it above and scan a page to build
          history.
        </p>
      ) : (
        <>
          <label className="filters">
            Search history
            <input
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search site or technology"
            />
          </label>
          <p className="filter-count" role="status">
            {visible.length} of {reports.length} saved scans shown
          </p>
          <div className="history-list">
            {[...grouped.entries()].map(([hostname, scans]) => (
              <article className="history-group" key={hostname}>
                <h3>{hostname}</h3>
                {scans.map((report) => (
                  <div className="history-row" key={report.snapshot.scanId}>
                    <button
                      type="button"
                      className="history-open"
                      onClick={() => setOpenScanId(report.snapshot.scanId)}
                    >
                      <strong>{detectionSummary(report)}</strong>
                      <span className="muted">{time(report.snapshot.capturedAt)}</span>
                      <span className="muted">{report.status}</span>
                    </button>
                    <button
                      type="button"
                      aria-label={`Delete saved scan for ${hostname}`}
                      disabled={busy}
                      onClick={() =>
                        void mutate({ type: 'history.delete', scanId: report.snapshot.scanId })
                      }
                    >
                      Delete
                    </button>
                  </div>
                ))}
              </article>
            ))}
          </div>
          {confirming === null ? (
            <div className="history-actions">
              <button type="button" disabled={busy} onClick={() => setConfirming('clear')}>
                Clear history
              </button>
              <button type="button" disabled={busy} onClick={() => setConfirming('reset')}>
                Reset all data
              </button>
            </div>
          ) : (
            <div className="history-actions" role="alert">
              <p className="notice">
                {confirming === 'clear'
                  ? 'Delete all saved scans? Settings are kept.'
                  : 'Delete every stored record, including settings? This cannot be undone.'}
              </p>
              <button
                type="button"
                className="danger"
                disabled={busy}
                onClick={() =>
                  void mutate(
                    confirming === 'clear'
                      ? { type: 'history.clear' }
                      : { type: 'history.resetAll' },
                  )
                }
              >
                {confirming === 'clear' ? 'Yes, clear history' : 'Yes, reset everything'}
              </button>
              <button type="button" disabled={busy} onClick={() => setConfirming(null)}>
                Cancel
              </button>
            </div>
          )}
        </>
      )}
    </section>
  );
}
