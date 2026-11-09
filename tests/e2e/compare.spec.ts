import { chromium, expect, test } from '@playwright/test';
import { resolve } from 'node:path';

const extensionPath = resolve('.output/chrome-mv3');

test('side panel compare view renders the truthful empty state', async () => {
  const executablePath = process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH;
  const context = await chromium.launchPersistentContext('', {
    ...(executablePath ? { executablePath: executablePath! } : {}),
    headless: false,
    args: [`--disable-extensions-except=${extensionPath}`, `--load-extension=${extensionPath}`],
  });
  try {
    const worker =
      context
        .serviceWorkers()
        .find((serviceWorker) =>
          new URL(serviceWorker.url()).pathname.endsWith('/background.js'),
        ) ?? (await context.waitForEvent('serviceworker'));
    const extensionId = new URL(worker.url()).host;
    const page = await context.newPage();
    await page.goto(`chrome-extension://${extensionId}/sidepanel.html`);
    await expect(page.getByRole('heading', { name: 'Stack-o-scope' })).toBeVisible();
    await page.getByRole('button', { name: 'Compare' }).click();
    await expect(page.getByRole('heading', { name: 'Compare' })).toBeVisible();
    // No saved scans exist (history is off and no granted scan ran), so the view must
    // state the requirement instead of fabricating a comparison.
    await expect(page.getByText('Comparison needs at least two saved scans')).toBeVisible();
    await expect(page.getByText('never labeled a confirmed removal')).toBeVisible();
  } finally {
    await context.close();
  }
});
