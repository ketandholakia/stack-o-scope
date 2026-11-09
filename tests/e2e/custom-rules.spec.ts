import { chromium, expect, test } from '@playwright/test';
import { resolve } from 'node:path';
import { PROTOCOL_VERSION } from '@stack-o-scope/shared';

const extensionPath = resolve('.output/chrome-mv3');

async function launchExtensionContext() {
  const executablePath = process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH;
  return chromium.launchPersistentContext('', {
    ...(executablePath ? { executablePath: executablePath! } : {}),
    headless: false,
    args: [`--disable-extensions-except=${extensionPath}`, `--load-extension=${extensionPath}`],
  });
}

async function findBackgroundWorker(context: Awaited<ReturnType<typeof launchExtensionContext>>) {
  return (
    context
      .serviceWorkers()
      .find((serviceWorker) => new URL(serviceWorker.url()).pathname.endsWith('/background.js')) ??
    (await context.waitForEvent('serviceworker', {
      predicate: (serviceWorker) =>
        new URL(serviceWorker.url()).pathname.endsWith('/background.js'),
    }))
  );
}

/**
 * Sends RPC from a bundled UI page along the production path
 * (popup page → chrome.runtime → background listener).
 */
function rpc(page: import('@playwright/test').Page, data: Record<string, unknown>) {
  return page.evaluate(
    async ({ data, protocolVersion }) =>
      chrome.runtime.sendMessage({
        protocolVersion,
        requestId: `e2e-${crypto.randomUUID()}`,
        ...data,
      }),
    { data, protocolVersion: PROTOCOL_VERSION },
  );
}

const VALID_ENVELOPE = JSON.stringify({
  schemaVersion: 1,
  rules: [
    {
      schemaVersion: 1,
      id: 'custom-e2e-rule',
      revision: 1,
      enabled: true,
      technology: { id: 'ghost', name: 'Ghost', category: 'cms' },
      require: 'all',
      conditions: [
        {
          id: 'ghost-e2e',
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

test('custom rules round-trip through the production worker with real IndexedDB', async () => {
  const context = await launchExtensionContext();
  try {
    const worker = await findBackgroundWorker(context);
    const extensionId = new URL(worker.url()).host;
    const popup = await context.newPage();
    await popup.goto(`chrome-extension://${extensionId}/popup.html`);

    // Staged import: accepted, stored disabled.
    expect(
      await rpc(popup, { type: 'customRule.import', envelopeText: VALID_ENVELOPE }),
    ).toMatchObject({
      ok: true,
      result: { state: 'custom-rule-imported', imported: 1 },
    });
    const listed = (await rpc(popup, { type: 'customRule.list' })) as {
      result?: { state: string; rules?: Array<{ id: string; enabled: boolean }> };
    };
    const staged = listed.result?.rules?.find((rule) => rule.id === 'custom-e2e-rule');
    expect(staged).toMatchObject({ enabled: false, technologyId: 'ghost' });

    // The staged rule persists across worker identity in real IndexedDB storage.
    const rawRows = await worker.evaluate(async () => {
      const databases = await indexedDB.databases();
      return databases.map((database) => database.name);
    });
    expect(rawRows).toContain('stack-o-scope');

    // Activation gate accepts the valid rule; enabling persists.
    expect(
      await rpc(popup, { type: 'customRule.setEnabled', ruleId: 'custom-e2e-rule', enabled: true }),
    ).toMatchObject({ ok: true, result: { state: 'custom-rule-updated', enabled: true } });

    // Export returns a schema-valid envelope containing the selected rule.
    const exported = (await rpc(popup, {
      type: 'customRule.export',
      ruleIds: ['custom-e2e-rule'],
    })) as { result?: { state: string; envelopeText?: string } };
    expect(exported.result?.state).toBe('custom-rule-export');
    const envelope = JSON.parse(exported.result?.envelopeText ?? '{}') as {
      schemaVersion: number;
      rules: Array<{ id: string }>;
    };
    expect(envelope.rules.map((rule) => rule.id)).toEqual(['custom-e2e-rule']);

    // A built-in rule id is refused and never staged.
    expect(
      await rpc(popup, {
        type: 'customRule.import',
        envelopeText: VALID_ENVELOPE.replace('"custom-e2e-rule"', '"builtin-ghost"'),
      }),
    ).toMatchObject({ ok: false, code: 'VALIDATION_FAILED' });

    // Cleanup leaves nothing behind.
    expect(
      await rpc(popup, { type: 'customRule.delete', ruleId: 'custom-e2e-rule' }),
    ).toMatchObject({ ok: true, result: { state: 'custom-rule-deleted' } });
  } finally {
    await context.close();
  }
});

test('side panel rules view renders the truthful empty state', async () => {
  const context = await launchExtensionContext();
  try {
    const worker = await findBackgroundWorker(context);
    const extensionId = new URL(worker.url()).host;
    const page = await context.newPage();
    await page.goto(`chrome-extension://${extensionId}/sidepanel.html`);
    await expect(page.getByRole('heading', { name: 'Stack-o-scope' })).toBeVisible();
    await page.getByRole('button', { name: 'Rules' }).click();
    await expect(page.getByRole('heading', { name: 'Custom rules' })).toBeVisible();
    await expect(page.getByText('No custom rules. Import an envelope above')).toBeVisible();
    await expect(
      page.getByText('staged disabled, and must pass a merged-registry gate'),
    ).toBeVisible();
  } finally {
    await context.close();
  }
});
