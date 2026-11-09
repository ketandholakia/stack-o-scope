import React from 'react';
import { PROTOCOL_VERSION, ResponseSchema } from '@stack-o-scope/shared';
import type { Response } from '@stack-o-scope/shared';
import { downloadText } from '../export/download-text.js';

export type RulesResult = Extract<Response, { ok: true }>['result'];

/** Request payloads without the envelope fields requestRules adds. */
type RulesRequestBody =
  | { type: 'customRule.preview'; envelopeText: string }
  | { type: 'customRule.import'; envelopeText: string }
  | { type: 'customRule.list' }
  | { type: 'customRule.setEnabled'; ruleId: string; enabled: boolean }
  | { type: 'customRule.save'; ruleId: string; ruleText: string }
  | { type: 'customRule.delete'; ruleId: string }
  | { type: 'customRule.export'; ruleIds: string[] };

async function requestRules(data: RulesRequestBody): Promise<RulesResult> {
  const requestId = `req-${crypto.randomUUID()}`;
  const response = ResponseSchema.safeParse(
    await chrome.runtime.sendMessage({ protocolVersion: PROTOCOL_VERSION, requestId, ...data }),
  );
  if (!response.success || response.data.requestId !== requestId)
    throw new Error('Invalid rules response.');
  if (!response.data.ok)
    throw new Error(
      response.data.code === 'STORAGE_UNAVAILABLE'
        ? 'Custom-rule storage is unavailable right now.'
        : response.data.code === 'VALIDATION_FAILED'
          ? 'Refused: the input failed validation, collided with a built-in rule, or broke the activation gate. Imports never auto-activate and built-in rule IDs cannot be overwritten.'
          : 'The custom-rules request failed.',
    );
  return response.data.result;
}

const COLLISION_LABELS: Record<string, string> = {
  'builtin-rule-id': 'collides with a built-in rule ID',
  'technology-mismatch': 'reuses a built-in technology with different metadata',
  'duplicate-id': 'duplicates another rule in the same import',
};

function time(value: string) {
  return new Date(value).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
}

function downloadRuleFile(envelopeText: string) {
  const stamp = new Date().toISOString().replaceAll(/[^0-9TZ]/g, '');
  downloadText(envelopeText, `stack-o-scope-rules-${stamp}.json`, 'application/json');
}

/**
 * Custom-rule lifecycle (F09): bounded JSON import staged disabled, explicit activation
 * behind a merged-registry gate, JSON-text editing with revision bumps, export as data,
 * and deletion. Rules can only combine existing collector features; nothing executes.
 */
export function RulesView() {
  const [rules, setRules] = React.useState<
    Extract<RulesResult, { state: 'custom-rules' }>['rules'] | null
  >(null);
  const [error, setError] = React.useState('');
  const [status, setStatus] = React.useState('');
  const [envelopeText, setEnvelopeText] = React.useState('');
  const [preview, setPreview] = React.useState<Extract<
    RulesResult,
    { state: 'custom-rule-preview' }
  > | null>(null);
  const [editingId, setEditingId] = React.useState<string | null>(null);
  const [editingText, setEditingText] = React.useState('');
  const [confirmingDelete, setConfirmingDelete] = React.useState<string | null>(null);
  const [busy, setBusy] = React.useState(false);

  const refresh = React.useCallback(async () => {
    try {
      const list = await requestRules({ type: 'customRule.list' });
      if (list.state === 'custom-rules') setRules(list.rules);
      setError('');
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Custom rules are unavailable.');
    }
  }, []);

  React.useEffect(() => {
    void refresh();
  }, [refresh]);

  const mutate = async (data: RulesRequestBody) => {
    setBusy(true);
    try {
      const result = await requestRules(data);
      if (result.state === 'custom-rule-preview') setPreview(result);
      if (result.state === 'custom-rule-imported') {
        setStatus(`Imported ${result.imported} rule(s), staged disabled.`);
        setEnvelopeText('');
        setPreview(null);
      }
      if (result.state === 'custom-rule-updated') setStatus('Rule activation updated.');
      if (result.state === 'custom-rule-saved') {
        setStatus(`Saved revision ${result.revision}; staged disabled.`);
        setEditingId(null);
        setEditingText('');
      }
      if (result.state === 'custom-rule-deleted') {
        setStatus('Rule deleted.');
        setConfirmingDelete(null);
        if (editingId === result.ruleId) setEditingId(null);
      }
      if (result.state === 'custom-rule-export') {
        downloadRuleFile(result.envelopeText);
        setStatus('Rule export downloaded.');
      }
      const list = await requestRules({ type: 'customRule.list' });
      if (list.state === 'custom-rules') setRules(list.rules);
      setError('');
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'The custom-rules action failed.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <section aria-label="Custom rules" className="rules">
      <h2>Custom rules</h2>
      <p className="micro">
        Imports are JSON only, staged disabled, and must pass a merged-registry gate before
        activation. Rules combine existing collector features; nothing executes and built-in rule
        IDs can never be overwritten.
      </p>
      {error && (
        <p role="alert" className="notice">
          {error}
        </p>
      )}
      {status && (
        <p className="export-status" role="status">
          {status}
        </p>
      )}
      <details className="rules-import">
        <summary>Import rules (JSON envelope)</summary>
        <textarea
          aria-label="Import envelope JSON"
          rows={8}
          value={envelopeText}
          onChange={(event) => setEnvelopeText(event.target.value)}
          placeholder={'{\n  "schemaVersion": 1,\n  "rules": [ … ]\n}'}
        />
        <div className="rules-actions">
          <button
            type="button"
            disabled={busy || envelopeText.trim() === ''}
            onClick={() => void mutate({ type: 'customRule.preview', envelopeText })}
          >
            Preview
          </button>
          <button
            type="button"
            disabled={busy || envelopeText.trim() === ''}
            onClick={() => void mutate({ type: 'customRule.import', envelopeText })}
          >
            Import (staged disabled)
          </button>
        </div>
        {preview && (
          <div className="rules-preview">
            <p>
              Parsed {preview.rules.length} rule(s).
              {preview.collisions.length > 0
                ? ' Collisions prevent import:'
                : ' No collisions with built-in rules.'}
            </p>
            <ul>
              {preview.collisions.map((collision, index) => (
                <li key={`${collision.ruleId}-${index}`}>
                  <strong>{collision.ruleId}</strong> {COLLISION_LABELS[collision.kind]}
                </li>
              ))}
            </ul>
          </div>
        )}
      </details>
      {rules === null ? (
        <p className="empty-note">Loading custom rules…</p>
      ) : rules.length === 0 ? (
        <p className="empty-note">No custom rules. Import an envelope above to stage rules.</p>
      ) : (
        <div className="rules-list">
          {rules.map((rule) => (
            <article className="rules-row" key={rule.id}>
              <div className="rules-meta">
                <strong>{rule.name}</strong>
                <span className="muted">
                  {rule.id} · r{rule.revision} · {rule.sizeBytes} bytes · {time(rule.updatedAt)}
                </span>
              </div>
              <label className="setting-row">
                <input
                  type="checkbox"
                  checked={rule.enabled}
                  disabled={busy}
                  onChange={(event) =>
                    void mutate({
                      type: 'customRule.setEnabled',
                      ruleId: rule.id,
                      enabled: event.target.checked,
                    })
                  }
                />
                Enabled
              </label>
              <div className="rules-actions">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => {
                    void (async () => {
                      try {
                        const exported = await requestRules({
                          type: 'customRule.export',
                          ruleIds: [rule.id],
                        });
                        if (exported.state === 'custom-rule-export')
                          downloadRuleFile(exported.envelopeText);
                      } catch (reason) {
                        setError(reason instanceof Error ? reason.message : 'Export failed.');
                      }
                    })();
                  }}
                >
                  Export
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => {
                    setEditingId(rule.id);
                    setEditingText('');
                  }}
                >
                  Edit JSON
                </button>
                {confirmingDelete === rule.id ? (
                  <>
                    <button
                      type="button"
                      className="danger"
                      disabled={busy}
                      onClick={() => void mutate({ type: 'customRule.delete', ruleId: rule.id })}
                    >
                      Confirm delete
                    </button>
                    <button type="button" disabled={busy} onClick={() => setConfirmingDelete(null)}>
                      Cancel
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => setConfirmingDelete(rule.id)}
                  >
                    Delete
                  </button>
                )}
              </div>
              {editingId === rule.id && (
                <div className="rules-editor">
                  <textarea
                    aria-label={`Edit rule ${rule.id} as JSON`}
                    rows={10}
                    value={editingText}
                    onChange={(event) => setEditingText(event.target.value)}
                    placeholder="Paste the full rule JSON. Saving bumps the revision and re-stages the rule disabled."
                  />
                  <div className="rules-actions">
                    <button
                      type="button"
                      disabled={busy || editingText.trim() === ''}
                      onClick={() =>
                        void mutate({
                          type: 'customRule.save',
                          ruleId: rule.id,
                          ruleText: editingText,
                        })
                      }
                    >
                      Save (new revision)
                    </button>
                    <button type="button" disabled={busy} onClick={() => setEditingId(null)}>
                      Cancel
                    </button>
                  </div>
                </div>
              )}
            </article>
          ))}
        </div>
      )}
    </section>
  );
}
