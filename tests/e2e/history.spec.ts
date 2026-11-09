import { chromium, expect, test } from '@playwright/test';
import { resolve } from 'node:path';
import { DEFAULT_SETTINGS, PROTOCOL_VERSION } from '@stack-o-scope/shared';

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

test('history and settings RPC round-trip through the production worker', async () => {
  const context = await launchExtensionContext();
  try {
    const worker = await findBackgroundWorker(context);
    const extensionId = new URL(worker.url()).host;
    const popup = await context.newPage();
    await popup.goto(`chrome-extension://${extensionId}/popup.html`);

    // Defaults: history off with the documented retention bounds.
    expect(await rpc(popup, { type: 'settings.get' })).toMatchObject({
      ok: true,
      result: { state: 'settings', settings: { ...DEFAULT_SETTINGS } },
    });

    // Off-by-default must not have opened the history database at all.
    const databaseNames = await worker.evaluate(async () =>
      (await indexedDB.databases()).map((database) => database.name),
    );
    expect(databaseNames).not.toContain('stack-o-scope');

    // Empty history is a truthful empty result (this does open the lazily-created DB).
    expect(await rpc(popup, { type: 'history.list', limit: 50 })).toMatchObject({
      ok: true,
      result: { state: 'history', reports: [] },
    });
    expect(await rpc(popup, { type: 'history.get', scanId: 'scan-e2e-missing' })).toMatchObject({
      ok: true,
      result: { state: 'empty' },
    });

    // Settings updates merge onto the stored settings and persist to chrome.storage.local.
    expect(
      await rpc(popup, {
        type: 'settings.update',
        patch: { historyEnabled: true, retentionDays: 7 },
      }),
    ).toMatchObject({
      ok: true,
      result: {
        state: 'settings',
        settings: { historyEnabled: true, retentionDays: 7, maxScans: 500 },
      },
    });
    expect(
      await worker.evaluate(
        async () => (await chrome.storage.local.get('settings-v1'))['settings-v1'],
      ),
    ).toMatchObject({ schemaVersion: 1, historyEnabled: true, retentionDays: 7, maxScans: 500 });

    // Deletion of an unknown scan id is a truthful no-op with a typed result.
    expect(await rpc(popup, { type: 'history.delete', scanId: 'scan-e2e-missing' })).toMatchObject({
      ok: true,
      result: { state: 'deleted', scanId: 'scan-e2e-missing' },
    });
    expect(await rpc(popup, { type: 'history.clear' })).toMatchObject({
      ok: true,
      result: { state: 'cleared', scope: 'history' },
    });
    expect(await rpc(popup, { type: 'history.resetAll' })).toMatchObject({
      ok: true,
      result: { state: 'cleared', scope: 'all' },
    });

    // Leave history off for other specs.
    expect(
      await rpc(popup, { type: 'settings.update', patch: { historyEnabled: false } }),
    ).toMatchObject({
      ok: true,
      result: { state: 'settings', settings: { historyEnabled: false } },
    });
  } finally {
    await context.close();
  }
});

test('side panel history view renders the truthful empty state', async () => {
  const context = await launchExtensionContext();
  try {
    const worker = await findBackgroundWorker(context);
    const extensionId = new URL(worker.url()).host;
    const page = await context.newPage();
    await page.goto(`chrome-extension://${extensionId}/sidepanel.html`);
    await expect(page.getByRole('heading', { name: 'Stack-o-scope' })).toBeVisible();
    await page.getByRole('button', { name: 'History' }).click();
    await expect(page.getByRole('heading', { name: 'History' })).toBeVisible();
    await expect(page.getByText('No saved scans. History is off by default')).toBeVisible();
    await expect(page.getByText('History settings')).toBeVisible();
  } finally {
    await context.close();
  }
});
