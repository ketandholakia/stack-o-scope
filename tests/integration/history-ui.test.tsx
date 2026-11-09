// @vitest-environment happy-dom
import 'fake-indexeddb/auto';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, expect, test } from 'vitest';
import { PROTOCOL_VERSION, ResponseSchema, SettingsSchema } from '@stack-o-scope/shared';
import { detectionEngine } from '@stack-o-scope/detection-engine';
import { productionRuleRegistry } from '@stack-o-scope/detection-rules';
import { DexieScanRepository, HistoryDatabase } from '@stack-o-scope/storage';
import { collectPageEvidence } from '../../adapters/browser/page-collector.js';
import { handleHistoryRequest, type HistoryRpcDeps } from '../../adapters/browser/history-rpc.js';
import { HistoryView } from '../../src/ui/history-ui.js';

const capturedAt = '2026-11-09T12:00:00.000Z';
(globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT =
  true;
const mounts: Array<() => void> = [];
/** Lets async state updates (IndexedDB + RPC promises) settle inside act(). */
const flush = () =>
  act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 25));
  });
afterEach(async () => {
  await act(async () => {
    for (const cleanup of mounts.splice(0)) cleanup();
  });
});

function makeReport(scanId: string, origin: string) {
  const source = document.implementation.createHTMLDocument('source');
  source.head.innerHTML = '<meta name="generator" content="WordPress 6.5.2">';
  source.body.innerHTML = '<div id="wpadminbar">PRIVATE_PAGE_TEXT</div>';
  const payload = collectPageEvidence(source, `${origin}/private?secret=CANARY`);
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
      durationMs: 1,
    },
  );
}

/** Wires HistoryView's chrome.runtime.sendMessage calls to the real shared RPC handler. */
function installRpcBridge(deps: HistoryRpcDeps) {
  (globalThis as { chrome?: unknown }).chrome = {
    runtime: {
      sendMessage: async (message: unknown) => {
        const requestId =
          typeof message === 'object' && message !== null && 'requestId' in message
            ? String((message as { requestId: unknown }).requestId)
            : 'req-test';
        let result: unknown;
        let ok = true;
        let code: string | undefined;
        try {
          result = await handleHistoryRequest(
            message as Parameters<typeof handleHistoryRequest>[0],
            deps,
          );
        } catch {
          ok = false;
          code = 'STORAGE_UNAVAILABLE';
        }
        const parsed = ResponseSchema.safeParse({
          protocolVersion: PROTOCOL_VERSION,
          requestId,
          ok,
          ...(ok ? { result } : { code }),
        });
        return parsed.success ? parsed.data : undefined;
      },
    },
  };
}

test('saved reports round-trip from IndexedDB through the history UI', async () => {
  const db = new DexieScanRepository(new HistoryDatabase('history-ui-test'));
  let stored: unknown;
  installRpcBridge({
    repository: db,
    loadSettings: async () => stored,
    persistSettings: async (settings) => {
      stored = SettingsSchema.parse(settings);
    },
  });
  await db.save(makeReport('scan-roundtrip-1', 'https://fixture.test'));
  await db.save(makeReport('scan-roundtrip-2', 'https://other.test'));

  const mount = document.createElement('div');
  document.body.append(mount);
  const root = createRoot(mount);
  mounts.push(() => {
    root.unmount();
    mount.remove();
  });
  await act(async () => {
    root.render(<HistoryView />);
  });
  await flush();

  // Grouped by hostname, newest scan first, with technology summaries from stored rows.
  expect(mount.textContent).toContain('fixture.test');
  expect(mount.textContent).toContain('other.test');
  expect(mount.textContent).toContain('WordPress 6.5.2');

  // Search filters by hostname.
  const search = mount.querySelector<HTMLInputElement>('input[type=search]')!;
  await act(async () => {
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
    setter?.call(search, 'other.test');
    search.dispatchEvent(new Event('input', { bubbles: true }));
  });
  expect(mount.textContent).toContain('other.test');
  expect(mount.textContent).not.toContain('fixture.test');

  // Opening a saved scan renders it through the shared Report component (round-trip gate):
  // engine conclusions trace to stored matched evidence, and canaries never surface.
  await act(async () => {
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
    setter?.call(search, '');
    search.dispatchEvent(new Event('input', { bubbles: true }));
  });
  await act(async () => {
    mount.querySelector<HTMLButtonElement>('button.history-open')?.click();
  });
  expect(mount.textContent).toContain('Saved snapshot from');
  expect(mount.textContent).toContain('Matched evidence');
  expect(mount.textContent).not.toMatch(/PRIVATE_PAGE_TEXT|secret=CANARY|\/private/);

  // Back to the list; deletion happens from the list rows.
  await act(async () => {
    [...mount.querySelectorAll('button')]
      .find((button) => /Back to history/i.test(button.textContent ?? ''))
      ?.click();
  });
  const deleteButtons = [...mount.querySelectorAll('button')].filter((button) =>
    /Delete/i.test(button.textContent ?? ''),
  );
  expect(deleteButtons.length).toBe(2);
  await act(async () => {
    deleteButtons[0]!.click();
  });
  await flush();
  // The deleted group disappears and exactly one stored scan remains.
  expect(mount.textContent).not.toContain('fixture.test');
  expect(mount.textContent).toContain('other.test');
  expect(await db.list({ limit: 50 })).toHaveLength(1);
  await db.resetAll();
});
