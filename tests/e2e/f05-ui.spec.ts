import { chromium, expect, test } from '@playwright/test';
import { resolve } from 'node:path';

const extensionPath = resolve('.output/chrome-mv3');

test('production popup and native panel expose a genuine no-report state through user clicks', async () => {
  const executablePath = process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH;
  const context = await chromium.launchPersistentContext('', {
    ...(executablePath ? { executablePath } : {}),
    headless: false,
    args: [`--disable-extensions-except=${extensionPath}`, `--load-extension=${extensionPath}`],
  });
  try {
    const worker = context.serviceWorkers()[0] ?? (await context.waitForEvent('serviceworker'));
    const extensionId = new URL(worker.url()).host;
    const popup = await context.newPage();
    await popup.goto(`chrome-extension://${extensionId}/popup.html`);
    await expect(popup.getByRole('heading', { name: 'No scan for this tab' })).toBeVisible();
    await popup.setViewportSize({ width: 380, height: 720 });
    await popup.screenshot({ path: resolve('docs/screenshots/f05-popup-empty.png') });
    await popup.getByRole('button', { name: 'Open side panel' }).click();
    await expect(popup.getByRole('alert')).toHaveCount(0);
    const cdp = await context.newCDPSession(popup);
    await expect
      .poll(
        async () => {
          const targets = await cdp.send('Target.getTargets');
          return targets.targetInfos.some(
            (target) => target.url === `chrome-extension://${extensionId}/sidepanel.html`,
          );
        },
        { timeout: 10_000 },
      )
      .toBe(true);
    // Playwright does not expose native side-panel targets as Pages. Capture
    // the bundled panel UI in an extension tab; native opening is checked above.
    const panelPreview = await context.newPage();
    await panelPreview.setViewportSize({ width: 320, height: 720 });
    await panelPreview.goto(`chrome-extension://${extensionId}/sidepanel.html`);
    await expect(panelPreview.getByRole('heading', { name: 'No scan for this tab' })).toBeVisible();
    await panelPreview.screenshot({ path: resolve('docs/screenshots/f05-panel-empty.png') });
  } finally {
    await context.close();
  }
});
