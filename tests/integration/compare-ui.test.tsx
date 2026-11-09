// @vitest-environment happy-dom
import 'fake-indexeddb/auto';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, expect, test, vi } from 'vitest';
import { PROTOCOL_VERSION, ResponseSchema } from '@stack-o-scope/shared';
import { detectionEngine } from '@stack-o-scope/detection-engine';
import { productionRuleRegistry } from '@stack-o-scope/detection-rules';
import { DexieScanRepository, HistoryDatabase } from '@stack-o-scope/storage';
import { collectPageEvidence } from '../../adapters/browser/page-collector.js';
import { handleHistoryRequest } from '../../adapters/browser/history-rpc.js';
import { compareReports } from '../../src/compare/compare.js';
import { CompareView } from '../../src/ui/compare-ui.js';
import { buildComparisonMarkdown } from '../../src/compare/compare-export.js';

const capturedAt = '2026-11-09T12:00:00.000Z';
(globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT =
  true;
const mounts: Array<() => void> = [];
const flush = () =>
  act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 25));
  });
afterEach(async () => {
  await act(async () => {
    for (const cleanup of mounts.splice(0)) cleanup();
  });
  vi.restoreAllMocks();
});

function produceReport(scanId: string, generatorVersion: string, partial = false) {
  const source = document.implementation.createHTMLDocument('source');
  source.head.innerHTML = `<meta name="generator" content="WordPress ${generatorVersion}">`;
  source.body.innerHTML = '<div id="wpadminbar">PRIVATE_PAGE_TEXT</div>';
  const payload = collectPageEvidence(
    source as unknown as Document,
    'https://fixture.test/private?secret=CANARY',
  );
  return detectionEngine.detect(
    {
      schemaVersion: 1,
      scanId,
      origin: 'https://fixture.test',
      capturedAt,
      sources: partial ? { ...payload.sources, css: 'truncated' } : payload.sources,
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

function installRpcBridge(db: DexieScanRepository) {
  (globalThis as { chrome?: unknown }).chrome = {
    runtime: {
      sendMessage: async (message: unknown) => {
        const requestId =
          typeof message === 'object' && message !== null && 'requestId' in message
            ? String((message as { requestId: unknown }).requestId)
            : 'req-test';
        try {
          const result = await handleHistoryRequest(
            message as Parameters<typeof handleHistoryRequest>[0],
            {
              repository: db,
              loadSettings: async () => undefined,
              persistSettings: async () => undefined,
            },
          );
          return ResponseSchema.safeParse({
            protocolVersion: PROTOCOL_VERSION,
            requestId,
            ok: true,
            result,
          }).data;
        } catch {
          return ResponseSchema.safeParse({
            protocolVersion: PROTOCOL_VERSION,
            requestId,
            ok: false,
            code: 'STORAGE_UNAVAILABLE',
          }).data;
        }
      },
    },
  };
}

async function selectOption(select: HTMLSelectElement, value: string) {
  await act(async () => {
    const setter = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value')?.set;
    setter?.call(select, value);
    select.dispatchEvent(new Event('input', { bubbles: true }));
    select.dispatchEvent(new Event('change', { bubbles: true }));
  });
}

test('two saved scans compare in the UI with evidence surviving export', async () => {
  const db = new DexieScanRepository(new HistoryDatabase('compare-ui-test'));
  installRpcBridge(db);
  await db.save(produceReport('scan-old', '6.5.2'));
  await db.save(produceReport('scan-new', '6.7.1'));

  const created: string[] = [];
  const blobs: Blob[] = [];
  vi.spyOn(URL, 'createObjectURL').mockImplementation((blob: Blob) => {
    const url = `blob:mock-${created.length}`;
    blobs.push(blob);
    created.push(url);
    return url;
  });
  vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => undefined);
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined);

  const mount = document.createElement('div');
  document.body.append(mount);
  const root = createRoot(mount);
  mounts.push(() => {
    root.unmount();
    mount.remove();
  });
  await act(async () => {
    root.render(<CompareView />);
  });
  await flush();

  const selects = mount.querySelectorAll<HTMLSelectElement>('select');
  expect(selects).toHaveLength(2);
  await selectOption(selects[0]!, 'scan-old');
  await selectOption(selects[1]!, 'scan-new');
  await act(async () => {
    [...mount.querySelectorAll('button')]
      .find((button) => /^Compare$/.test(button.textContent ?? ''))
      ?.click();
  });

  // Version change is explicit; both run IDs appear; coverage note is honest.
  expect(mount.textContent).toContain('version changed');
  expect(mount.textContent).toContain('6.5.2 → 6.7.1');
  expect(mount.textContent).toContain('scan-old');
  expect(mount.textContent).toContain('scan-new');

  // Export: the Markdown bytes carry the comparison and evidence values, never canaries.
  await act(async () => {
    [...mount.querySelectorAll('button')]
      .find((button) => /Export Markdown/.test(button.textContent ?? ''))
      ?.click();
  });
  const markdown = await blobs[0]!.text();
  const baseReport = await db.get('scan-old');
  const targetReport = await db.get('scan-new');
  expect(markdown).toBe(buildComparisonMarkdown(compareReports(baseReport!, targetReport!)));
  expect(markdown).toContain('WordPress');
  expect(markdown).toContain('6.5.2');
  expect(markdown).toContain('6.7.1');
  expect(markdown).toContain('scan-old');
  expect(markdown).not.toMatch(/PRIVATE_PAGE_TEXT|secret=CANARY|\/private/);
  expect(created).toHaveLength(1);
});

test('fewer than two saved scans renders the truthful empty state', async () => {
  const db = new DexieScanRepository(new HistoryDatabase('compare-ui-empty'));
  installRpcBridge(db);
  const mount = document.createElement('div');
  document.body.append(mount);
  const root = createRoot(mount);
  mounts.push(() => {
    root.unmount();
    mount.remove();
  });
  await act(async () => {
    root.render(<CompareView />);
  });
  await flush();
  expect(mount.textContent).toContain('Comparison needs at least two saved scans');
});
