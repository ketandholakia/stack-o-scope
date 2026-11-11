// @vitest-environment happy-dom
import 'fake-indexeddb/auto';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, expect, test, vi } from 'vitest';
import { PROTOCOL_VERSION, ResponseSchema } from '@stack-o-scope/shared';
import { productionRuleRegistry } from '@stack-o-scope/detection-rules';
import { DexieScanRepository, HistoryDatabase } from '@stack-o-scope/storage';
import { handleCustomRuleRequest } from '../../adapters/browser/custom-rule-rpc.js';
import { RulesView } from '../../src/ui/rules-ui.js';

(globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT =
  true;
const mounts: Array<() => void> = [];
const flush = () =>
  act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 25));
  });

/** Waits until the rendered view shows the expected text, tolerating slow async RPC. */
const flushUntil = async (mount: HTMLElement, text: string) => {
  for (let attempt = 0; attempt < 40 && !mount.textContent?.includes(text); attempt++) {
    await flush();
  }
};
afterEach(async () => {
  await act(async () => {
    for (const cleanup of mounts.splice(0)) cleanup();
  });
  vi.restoreAllMocks();
});

const ENVELOPE = JSON.stringify({
  schemaVersion: 1,
  rules: [
    {
      schemaVersion: 1,
      id: 'custom-ghost-cms',
      revision: 1,
      enabled: true,
      technology: { id: 'ghost', name: 'Ghost', category: 'cms' },
      require: 'all',
      conditions: [
        {
          id: 'ghost-generator',
          source: 'meta',
          key: 'generator',
          operator: 'equals',
          value: 'ghost',
          caseSensitive: false,
          strength: 'specific',
          weight: 60,
        },
      ],
      exclude: [],
      conflictsWith: [],
    },
  ],
});

const COLLIDING_ENVELOPE = ENVELOPE.replace('"custom-ghost-cms"', '"builtin-ghost"');

function installRpcBridge() {
  const db = new DexieScanRepository(new HistoryDatabase('rules-ui-test'));
  (globalThis as { chrome?: unknown }).chrome = {
    runtime: {
      sendMessage: async (message: unknown) => {
        const requestId =
          typeof message === 'object' && message !== null && 'requestId' in message
            ? String((message as { requestId: unknown }).requestId)
            : 'req-test';
        try {
          const result = await handleCustomRuleRequest(
            message as Parameters<typeof handleCustomRuleRequest>[0],
            {
              repository: db,
              bundledRules: productionRuleRegistry.rules,
              now: () => '2026-11-09T12:00:00.000Z',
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
            code: 'VALIDATION_FAILED',
          }).data;
        }
      },
    },
  };
  return db;
}

test('custom rules round-trip: staged import, activation, revision bump, export, delete', async () => {
  const db = installRpcBridge();
  const created: string[] = [];
  const blobs: Blob[] = [];
  vi.spyOn(URL, 'createObjectURL').mockImplementation((blob: Blob) => {
    const url = `blob:mock-${created.length}`;
    blobs.push(blob);
    created.push(url);
    return url;
  });
  vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => undefined);
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function mockClick(
    this: HTMLAnchorElement,
  ) {
    this.dataset.clicked = '1';
  });

  const mount = document.createElement('div');
  document.body.append(mount);
  const root = createRoot(mount);
  mounts.push(() => {
    root.unmount();
    mount.remove();
  });
  await act(async () => {
    root.render(<RulesView />);
  });
  await flushUntil(mount, 'No custom rules');
  expect(mount.textContent).toContain('No custom rules');

  // Import: staged disabled, never auto-activated.
  const textarea = mount.querySelector<HTMLTextAreaElement>(
    'textarea[aria-label="Import envelope JSON"]',
  )!;
  await act(async () => {
    const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')?.set;
    setter?.call(textarea, ENVELOPE);
    textarea.dispatchEvent(new Event('input', { bubbles: true }));
  });
  await act(async () => {
    [...mount.querySelectorAll('button')]
      .find((button) => /Import \(staged disabled\)/.test(button.textContent ?? ''))
      ?.click();
  });
  await flush();
  expect(mount.textContent).toContain('Imported 1 rule(s), staged disabled.');
  const stored = await db.getCustomRule('custom-ghost-cms');
  expect(stored).toMatchObject({ enabled: false, technologyId: 'ghost' });

  // Activation through the merged-registry gate.
  const enableCheckbox = mount.querySelector<HTMLInputElement>('input[type=checkbox]')!;
  await act(async () => {
    enableCheckbox.click();
  });
  await flush();
  expect((await db.getCustomRule('custom-ghost-cms'))?.enabled).toBe(true);

  // Export as data via the object-URL path.
  await act(async () => {
    [...mount.querySelectorAll('button')]
      .find((button) => /^Export$/.test(button.textContent ?? ''))
      ?.click();
  });
  await flush();
  expect(created.length).toBeGreaterThan(0);
  const exported = JSON.parse(await blobs[0]!.text()) as { rules: Array<{ id: string }> };
  expect(exported.rules.map((rule) => rule.id)).toEqual(['custom-ghost-cms']);

  // Edit JSON: saving bumps the revision and re-stages the rule disabled.
  await act(async () => {
    [...mount.querySelectorAll('button')]
      .find((button) => /Edit JSON/.test(button.textContent ?? ''))
      ?.click();
  });
  await flush();
  const editBox = mount.querySelector<HTMLTextAreaElement>('textarea[aria-label^="Edit rule"]')!;
  await act(async () => {
    const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')?.set;
    setter?.call(
      editBox,
      JSON.stringify({ ...(await db.getCustomRule('custom-ghost-cms'))!.rule, revision: 9 }),
    );
    editBox.dispatchEvent(new Event('input', { bubbles: true }));
  });
  await act(async () => {
    [...mount.querySelectorAll('button')]
      .find((button) => /Save \(new revision\)/.test(button.textContent ?? ''))
      ?.click();
  });
  await flush();
  const edited = await db.getCustomRule('custom-ghost-cms');
  expect(edited).toMatchObject({ enabled: false });
  expect(edited?.rule.revision).toBe(2);

  // Deleting removes the row.
  await act(async () => {
    [...mount.querySelectorAll('button')]
      .find((button) => /^Delete$/.test(button.textContent ?? ''))
      ?.click();
  });
  await act(async () => {
    [...mount.querySelectorAll('button')]
      .find((button) => /Confirm delete/.test(button.textContent ?? ''))
      ?.click();
  });
  await flush();
  expect(await db.getCustomRule('custom-ghost-cms')).toBeUndefined();
});

test('a built-in rule id collision is refused and never staged', async () => {
  const db = installRpcBridge();
  const mount = document.createElement('div');
  document.body.append(mount);
  const root = createRoot(mount);
  mounts.push(() => {
    root.unmount();
    mount.remove();
  });
  await act(async () => {
    root.render(<RulesView />);
  });
  await flush();
  const textarea = mount.querySelector<HTMLTextAreaElement>(
    'textarea[aria-label="Import envelope JSON"]',
  )!;
  await act(async () => {
    const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')?.set;
    setter?.call(textarea, COLLIDING_ENVELOPE);
    textarea.dispatchEvent(new Event('input', { bubbles: true }));
  });
  await act(async () => {
    [...mount.querySelectorAll('button')]
      .find((button) => /Import \(staged disabled\)/.test(button.textContent ?? ''))
      ?.click();
  });
  await flush();
  expect(mount.textContent).toContain('Refused');
  expect(await db.getCustomRule('builtin-ghost')).toBeUndefined();
});
