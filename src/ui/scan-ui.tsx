import React from 'react';
import { PROTOCOL_VERSION, ResponseSchema } from '@stack-o-scope/shared';
import type { Response, ScanReport, ScanErrorCode } from '@stack-o-scope/shared';
import { HistoryView } from './history-ui.js';
import { RulesView } from './rules-ui.js';
import { CompareView } from './compare-ui.js';
import { downloadReport } from '../export/download.js';
import type { ExportFormat } from '../export/exporters.js';

export type ScanResult = Extract<Response, { ok: true }>['result'];

const failures: Record<ScanErrorCode, string> = {
  UNSUPPORTED_URL: 'Only ordinary HTTP(S) pages can be scanned.',
  RESTRICTED_PAGE: 'This browser page does not permit extension collection.',
  ACCESS_REQUIRED:
    'Access needed. Invoke the extension on the page, then start a scan from the popup.',
  NAVIGATED: 'The page changed. The previous result was discarded; scan again.',
  COLLECTOR_TIMEOUT: 'Collection timed out. No complete result was saved.',
  INTERRUPTED: 'The extension worker stopped. Start a new scan if needed.',
  VALIDATION_FAILED: 'Collected evidence failed safety validation and was discarded.',
  STORAGE_UNAVAILABLE: 'Session storage is unavailable. The result may not survive a restart.',
  INTERNAL_ERROR: 'The scan failed. No page details were included in this error.',
};

export async function requestScan(
  data:
    | { type: 'scan.start' }
    | { type: 'scan.get'; scanId: string }
    | { type: 'report.latest'; tabId: number },
): Promise<ScanResult> {
  const requestId = `req-${crypto.randomUUID()}`;
  const response = ResponseSchema.safeParse(
    await chrome.runtime.sendMessage({ protocolVersion: PROTOCOL_VERSION, requestId, ...data }),
  );
  if (!response.success || response.data.requestId !== requestId)
    throw new Error('Invalid scan response.');
  if (!response.data.ok) throw new Error(failures[response.data.code]);
  return response.data.result;
}

export function useActiveTab() {
  const [tab, setTab] = React.useState<{ id: number; windowId: number } | null>(null);
  React.useEffect(() => {
    let live = true;
    const refresh = async () => {
      try {
        const [active] = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
        if (live)
          setTab(
            active?.id === undefined || active.windowId === undefined
              ? null
              : { id: active.id, windowId: active.windowId },
          );
      } catch {
        if (live) setTab(null);
      }
    };
    void refresh();
    chrome.tabs.onActivated.addListener(refresh);
    chrome.windows.onFocusChanged.addListener(refresh);
    return () => {
      live = false;
      chrome.tabs.onActivated.removeListener(refresh);
      chrome.windows.onFocusChanged.removeListener(refresh);
    };
  }, []);
  return tab;
}

function useTheme() {
  const [theme, setTheme] = React.useState(() => {
    try {
      const saved = localStorage.getItem('stack-o-scope-theme');
      return saved === 'light' || saved === 'dark' ? saved : 'system';
    } catch {
      return 'system';
    }
  });
  React.useEffect(() => {
    document.documentElement.dataset.theme = theme;
    try {
      localStorage.setItem('stack-o-scope-theme', theme);
    } catch {
      /* theme remains usable without persistence */
    }
  }, [theme]);
  return [theme, setTheme] as const;
}

function hostname(origin: string) {
  try {
    return new URL(origin).hostname;
  } catch {
    return 'Unknown site';
  }
}
function time(value: string) {
  return new Date(value).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
}
function shortId(value: string) {
  return value.slice(0, 12);
}

const sourceNames: Record<string, string> = {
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

const familyNames: Record<string, string> = {
  assets: 'Assets',
  markup: 'Markup',
  meta: 'Metadata',
  'js-global': 'JS globals',
  'cookie-name': 'Cookies',
  header: 'Headers',
};

const diagnosticExplanations: Record<string, string> = {
  SOURCE_FAILED: 'A collection source failed, so its signals were unavailable.',
  SOURCE_TRUNCATED: 'A collection source hit its size or time budget and stopped early.',
  VERSION_CONFLICT: 'Matching evidence reports disagreeing versions; none was established.',
  TECHNOLOGY_CONFLICT:
    'Signals match conflicting technologies; neither is presented as established.',
  INSUFFICIENT_EVIDENCE:
    'Some matched signals stayed too weak to report; they remain diagnostic only.',
  EXCLUSION_UNAVAILABLE:
    'An exclusion condition could not be evaluated because its source was unavailable.',
};

const EXPORT_FORMAT_LABELS: ReadonlyArray<readonly [ExportFormat, string]> = [
  ['json', 'Export JSON'],
  ['csv', 'Export CSV'],
  ['markdown', 'Export Markdown'],
];

function ExportControls({ report }: { report: ScanReport }) {
  const [status, setStatus] = React.useState('');
  const download = (format: ExportFormat) => {
    try {
      const { fileName, byteLength } = downloadReport(report, format);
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
    <section className="export-controls" aria-label="Export this report">
      <p className="micro">
        Exports this scan's sanitized report only — matched evidence, never raw page data.
      </p>
      <div className="export-buttons">
        {EXPORT_FORMAT_LABELS.map(([format, label]) => (
          <button key={format} type="button" onClick={() => download(format)}>
            {label}
          </button>
        ))}
      </div>
      {status && (
        <p className="export-status" role="status">
          {status}
        </p>
      )}
    </section>
  );
}

export function Report({ report }: { report: ScanReport }) {
  const [query, setQuery] = React.useState('');
  const [category, setCategory] = React.useState('all');
  const categories = [
    ...new Set(report.detections.map((detection) => detection.technology.category)),
  ].sort();
  const visible = report.detections.filter(
    (detection) =>
      (category === 'all' || detection.technology.category === category) &&
      detection.technology.name.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase()),
  );
  const features = new Map(report.snapshot.features.map((feature) => [feature.id, feature]));
  return (
    <>
      <section className="coverage" aria-label="Report coverage">
        <div>
          <span className="micro">
            OBSERVATION /{' '}
            {report.status === 'partial' ? 'PARTIAL · INCOMPLETE SOURCES' : 'COMPLETE'}
          </span>
          <strong>
            {report.detections.length}
            <small> recognized</small>
          </strong>
          <span className="muted">
            {hostname(report.snapshot.origin)} · {time(report.snapshot.capturedAt)}
          </span>
        </div>
        <span className="scan-id">RUN {shortId(report.snapshot.scanId)}</span>
      </section>
      <p className="caution">
        Limited catalog coverage · 50 technologies is a release target, not current coverage.
        Unrecognized technologies may be present; no findings does not mean no technology.
      </p>
      <ExportControls report={report} />
      {report.status === 'partial' && (
        <p className="notice">
          Partial collection: some sources failed or were truncated. Findings reflect only available
          evidence.
        </p>
      )}
      <section aria-label="Source availability" className="sources">
        <h2>Source availability</h2>
        <div className="source-list">
          {Object.entries(report.snapshot.sources).map(([source, status]) => (
            <span className={`source source-${status}`} key={source}>
              {sourceNames[source] ?? source} <b>{status}</b>
            </span>
          ))}
        </div>
      </section>
      {report.diagnostics.length > 0 && (
        <section className="diagnostics">
          <h2>Diagnostics</h2>
          <p>{report.diagnostics.map((item) => diagnosticExplanations[item] ?? item).join(' ')}</p>
        </section>
      )}
      {report.technologyConflicts?.map((conflict, index) => (
        <p className="notice" key={index}>
          Technology conflict:{' '}
          {conflict.technologyIds
            .map(
              (id) => report.detections.find((d) => d.technology.id === id)?.technology.name ?? id,
            )
            .join(' / ')}
          . These signals cannot establish which applies.
        </p>
      ))}
      <section className="findings" aria-label="Recognized technologies">
        <div className="section-heading">
          <h2>Recognized signals</h2>
          <span>{report.detections.length} total</span>
        </div>
        {report.detections.length > 0 && (
          <div className="filters">
            <label>
              Search technologies
              <input
                type="search"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Search names"
              />
            </label>
            <label>
              Category
              <select value={category} onChange={(event) => setCategory(event.target.value)}>
                <option value="all">All categories</option>
                {categories.map((name) => (
                  <option key={name} value={name}>
                    {name}
                  </option>
                ))}
              </select>
            </label>
          </div>
        )}
        <p className="filter-count" role="status">
          {visible.length} of {report.detections.length} recognized results shown
        </p>
        {report.detections.length === 0 ? (
          <p className="empty-note">
            No technologies recognized from the available signals. This is not proof of absence.
          </p>
        ) : visible.length === 0 ? (
          <p className="empty-note">No recognized results match these filters.</p>
        ) : (
          <div className="result-list">
            {visible.map((finding) => {
              const conflict = report.versionConflicts?.find(
                (entry) => entry.technologyId === finding.technology.id,
              );
              return (
                <article className="result" key={finding.technology.id}>
                  <div className="result-top">
                    <span className="category">{finding.technology.category}</span>
                    <span className={`badge badge-${finding.status}`}>{finding.status}</span>
                  </div>
                  <h3>{finding.technology.name}</h3>
                  <div className="result-meta">
                    <span>
                      {finding.version
                        ? `Version ${finding.version.value}`
                        : conflict
                          ? 'Version disputed'
                          : 'Version unknown'}
                    </span>
                    <span>
                      {finding.confidenceLevel} confidence · {finding.confidence}/100
                    </span>
                  </div>
                  {finding.explanation && finding.explanation.families.length > 0 && (
                    <p className="micro">
                      Signal families:{' '}
                      {finding.explanation.families
                        .map(
                          (entry) =>
                            `${familyNames[entry.family] ?? entry.family} ${entry.weight} (${entry.strength})`,
                        )
                        .join(' · ')}
                    </p>
                  )}
                  {conflict && (
                    <p className="notice">
                      Version conflict:{' '}
                      {conflict.candidates.map((candidate) => candidate.value).join(' / ')}
                      {conflict.overflow ? ` · ${conflict.candidateCount} candidates total` : ''}.
                      No single version established.
                    </p>
                  )}
                  <details>
                    <summary>Matched evidence · {finding.evidenceIds.length}</summary>
                    <ul className="evidence">
                      {finding.evidenceIds.map((id) => {
                        const feature = features.get(id);
                        return feature ? (
                          <li key={id}>
                            <span>
                              {sourceNames[feature.source] ?? feature.source} · {feature.key}
                            </span>
                            <strong>{feature.value}</strong>
                            {feature.version && <span>Version signal {feature.version}</span>}
                          </li>
                        ) : null;
                      })}
                    </ul>
                    <p className="micro">
                      Rule revisions:{' '}
                      {finding.ruleIds
                        .map(
                          (id) =>
                            `${id} r${report.ruleRevisions.find((rule) => rule.id === id)?.revision ?? '?'}`,
                        )
                        .join(' · ')}
                    </p>
                    {finding.explanation?.caps.includes('SINGLE_SPECIFIC_FAMILY_CAP_84') && (
                      <p className="micro">
                        Capped at 84 — the matched signals come from a single evidence family, so
                        one strong signal cannot produce high confidence.
                      </p>
                    )}
                    {finding.explanation?.caps.includes('CONFLICT_CAP_59') && (
                      <p className="micro">
                        Capped at 59 — a technology conflict; these signals cannot establish which
                        technology applies.
                      </p>
                    )}
                  </details>
                </article>
              );
            })}
          </div>
        )}
      </section>
    </>
  );
}

export function ScanView({ mode }: { mode: 'popup' | 'panel' }) {
  const tab = useActiveTab();
  const [theme, setTheme] = useTheme();
  const [result, setResult] = React.useState<ScanResult | null>(null);
  const [error, setError] = React.useState('');
  const [panelError, setPanelError] = React.useState('');
  const [busy, setBusy] = React.useState(false);
  // The side panel hosts the read-only history and rule-management views; the popup stays
  // scan-focused.
  const [panelView, setPanelView] = React.useState<'scan' | 'history' | 'rules' | 'compare'>(
    'scan',
  );
  const pendingScan = React.useRef<string | null>(null);
  const requestGeneration = React.useRef(0);
  const inFlight = React.useRef<number | null>(null);
  const tabId = tab?.id;
  React.useLayoutEffect(() => {
    pendingScan.current = null;
    requestGeneration.current++;
    inFlight.current = null;
    setResult(null);
    setError('');
    if (tabId === undefined) {
      setError('No active tab is available.');
      return;
    }
    let live = true;
    const refresh = async () => {
      if (inFlight.current !== null) return;
      const generation = requestGeneration.current;
      inFlight.current = generation;
      try {
        const scanId = mode === 'popup' ? pendingScan.current : null;
        const latest = await requestScan(
          scanId ? { type: 'scan.get', scanId } : { type: 'report.latest', tabId },
        );
        if (live && generation === requestGeneration.current && scanId === pendingScan.current) {
          if (scanId && !['accepted', 'queued', 'running'].includes(latest.state))
            pendingScan.current = null;
          setResult((previous) =>
            previous?.state === 'completed' &&
            latest.state === 'completed' &&
            previous.scanId === latest.scanId &&
            previous.report.status === latest.report.status
              ? previous
              : latest,
          );
          setError('');
        }
      } catch (reason) {
        if (live && generation === requestGeneration.current) {
          pendingScan.current = null;
          setResult(null);
          setError(reason instanceof Error ? reason.message : 'Scan status unavailable.');
        }
      } finally {
        if (inFlight.current === generation) inFlight.current = null;
      }
    };
    void refresh();
    const interval = window.setInterval(() => void refresh(), mode === 'panel' ? 1200 : 700);
    return () => {
      live = false;
      clearInterval(interval);
    };
  }, [tabId, mode]);
  const start = async () => {
    if (tabId === undefined) return;
    const generation = ++requestGeneration.current;
    pendingScan.current = null;
    inFlight.current = generation;
    setBusy(true);
    setError('');
    setResult(null);
    try {
      const started = await requestScan({ type: 'scan.start' });
      const [active] = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
      if (active?.id === tabId && generation === requestGeneration.current) {
        if (
          started.state === 'accepted' ||
          started.state === 'queued' ||
          started.state === 'running'
        )
          pendingScan.current = started.scanId;
        setResult(started);
      }
    } catch (reason) {
      if (generation === requestGeneration.current)
        setError(reason instanceof Error ? reason.message : 'Could not start scan.');
    } finally {
      if (inFlight.current === generation) inFlight.current = null;
      setBusy(false);
    }
  };
  const openPanel = () => {
    setPanelError('');
    if (tab?.windowId === undefined) {
      setPanelError('No active window is available.');
      return;
    }
    // Call directly in the gesture, before awaiting or querying anything.
    try {
      void chrome.sidePanel
        .open({ windowId: tab.windowId })
        .catch(() =>
          setPanelError('Could not open the side panel. Check browser support and try again.'),
        );
    } catch {
      setPanelError('Could not open the side panel. Check browser support and try again.');
    }
  };
  const snapshot =
    result?.state === 'completed'
      ? result.report.snapshot
      : result?.state === 'collected'
        ? result.collection.snapshot
        : null;
  return (
    <main className={`shell ${mode}-shell`}>
      <header className="app-header">
        <div className="brand">
          <span className="brand-mark" aria-hidden="true">
            ◈
          </span>
          <div>
            <span className="micro">FIELD NOTES / WEB SIGNALS</span>
            <h1>Stack-o-scope</h1>
          </div>
        </div>
        <span className="header-status">
          {result?.state === 'completed'
            ? result.report.status === 'partial'
              ? 'PARTIAL REPORT'
              : 'REPORT READY'
            : result?.state === 'collected'
              ? 'EVIDENCE ONLY'
              : (result?.state.toUpperCase() ?? (error ? 'UNAVAILABLE' : 'CHECKING'))}
        </span>
      </header>
      {mode === 'panel' && (
        <nav className="view-toggle" aria-label="Panel views">
          <button
            type="button"
            className={panelView === 'scan' ? 'active' : undefined}
            aria-current={panelView === 'scan' ? 'page' : undefined}
            onClick={() => setPanelView('scan')}
          >
            Scan
          </button>
          <button
            type="button"
            className={panelView === 'history' ? 'active' : undefined}
            aria-current={panelView === 'history' ? 'page' : undefined}
            onClick={() => setPanelView('history')}
          >
            History
          </button>
          <button
            type="button"
            className={panelView === 'rules' ? 'active' : undefined}
            aria-current={panelView === 'rules' ? 'page' : undefined}
            onClick={() => setPanelView('rules')}
          >
            Rules
          </button>
          <button
            type="button"
            className={panelView === 'compare' ? 'active' : undefined}
            aria-current={panelView === 'compare' ? 'page' : undefined}
            onClick={() => setPanelView('compare')}
          >
            Compare
          </button>
        </nav>
      )}
      {mode === 'panel' && panelView === 'history' ? (
        <HistoryView />
      ) : mode === 'panel' && panelView === 'rules' ? (
        <RulesView />
      ) : mode === 'panel' && panelView === 'compare' ? (
        <CompareView />
      ) : (
        <>
          <div className="toolbar">
            <label className="theme-label">
              Appearance{' '}
              <select
                value={theme}
                onChange={(event) => setTheme(event.target.value as 'system' | 'light' | 'dark')}
              >
                <option value="system">System</option>
                <option value="light">Light</option>
                <option value="dark">Dark</option>
              </select>
            </label>
          </div>
          {mode === 'popup' ? (
            <div className="actions">
              <button
                className="primary"
                type="button"
                onClick={() => void start()}
                disabled={busy || tabId === undefined}
              >
                {busy ? 'Starting scan…' : 'Scan this tab'}
              </button>
              <button type="button" onClick={openPanel}>
                Open side panel
              </button>
            </div>
          ) : (
            <p className="panel-hint">
              Read-only view. To scan a page, invoke the extension on that page and select “Scan
              this tab” in the popup.
            </p>
          )}
          {panelError && (
            <p role="alert" className="notice">
              {panelError}
            </p>
          )}
          <p className="sr-only" role="status" aria-live="polite">
            {error
              ? 'Scan status unavailable.'
              : result?.state === 'completed'
                ? `${result.report.status === 'partial' ? 'Partial' : 'Complete'} report: ${result.report.detections.length} recognized results.`
                : result?.state === 'collected'
                  ? 'Evidence collected; no detection report.'
                  : result
                    ? `Scan ${result.state}.`
                    : 'Checking active tab.'}
          </p>
          {error && (
            <p role="alert" className="notice">
              {error}
            </p>
          )}
          <div className="state-area">
            {error ? null : !result ? (
              <p className="empty-note">Checking the active tab for a scan…</p>
            ) : result.state === 'completed' ? (
              <>
                {'storageWarning' in result && result.storageWarning === true && (
                  <p className="notice">
                    Session storage unavailable; this report may not survive a worker restart.
                  </p>
                )}
                <Report key={result.scanId} report={result.report} />
              </>
            ) : (
              <section className="state-card">
                <span className="micro">
                  {result.state.toUpperCase()}
                  {'scanId' in result ? ` / RUN ${shortId(result.scanId)}` : ''}
                </span>
                <h2>
                  {result.state === 'empty'
                    ? 'No scan for this tab'
                    : result.state === 'collected'
                      ? 'Evidence collected, not findings'
                      : result.state === 'superseded'
                        ? 'Scan replaced'
                        : result.state === 'interrupted'
                          ? 'Scan interrupted'
                          : result.state === 'failed'
                            ? 'Scan failed'
                            : 'Scan in progress'}
                </h2>
                <p>
                  {result.state === 'empty'
                    ? 'No report is available for this tab. This does not imply that the page uses no technology.'
                    : result.state === 'collected'
                      ? `${result.collection.snapshot.features.length} recognized features collected. Detection matching has not produced a report; these are not findings.`
                      : result.state === 'failed' || result.state === 'interrupted'
                        ? failures[result.code]
                        : result.state === 'superseded'
                          ? 'A newer scan replaced this one. Check the current tab for its latest status.'
                          : 'Collecting and matching observable signals. This may take a moment.'}
                </p>
                {snapshot && (
                  <p className="muted">
                    {hostname(snapshot.origin)} · {time(snapshot.capturedAt)}
                  </p>
                )}
                {result.state === 'collected' && result.storageWarning && (
                  <p className="notice">
                    Session storage unavailable; evidence may not survive a worker restart.
                  </p>
                )}
              </section>
            )}
          </div>
          <footer>
            Observations are limited to supported, safely collected signals. HTTP headers are
            unavailable.
          </footer>
        </>
      )}
    </main>
  );
}
