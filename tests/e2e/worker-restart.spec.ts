import { chromium, expect, test } from '@playwright/test';
import { resolve } from 'node:path';

test('actual production MV3 worker restart recovers a genuinely queued scan', async () => {
  const extensionPath = resolve('.output/chrome-mv3');
  const context = await chromium.launchPersistentContext('', {
    ...(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH
      ? { executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH }
      : {}),
    headless: false,
    args: [`--disable-extensions-except=${extensionPath}`, `--load-extension=${extensionPath}`],
  });
  try {
    const worker = context.serviceWorkers()[0] ?? (await context.waitForEvent('serviceworker'));
    const extensionId = new URL(worker.url()).host;
    const popup = await context.newPage();
    await popup.goto(`chrome-extension://${extensionId}/popup.html`);
    await expect(popup.getByRole('button', { name: 'Scan this tab' })).toBeVisible();
    const target = await context.newPage();
    await target.goto('about:blank');

    // CDP controls worker lifecycle only. The job is created by the production RPC;
    // no fabricated session jobs, altered platform methods or permission grants.
    const pageCdp = await context.newCDPSession(popup);
    const versions = new Map<
      string,
      { versionId: string; targetId?: string; runningStatus: string; scriptURL: string }
    >();
    pageCdp.on('ServiceWorker.workerVersionUpdated', ({ versions: updates }) => {
      for (const version of updates) versions.set(version.versionId, version);
    });
    await pageCdp.send('ServiceWorker.enable');
    await expect
      .poll(() =>
        [...versions.values()].some(
          (v) => v.scriptURL === worker.url() && v.runningStatus === 'running',
        ),
      )
      .toBe(true);
    const before = [...versions.values()].find((v) => v.scriptURL === worker.url())!;
    const browserCdp = await context.browser()!.newBrowserCDPSession();
    let socket = await browserCdp.send('Target.attachToTarget', {
      targetId: before.targetId!,
      flatten: false,
    });
    let sequence = 0;
    const pending = new Map<
      number,
      { resolve: (value: unknown) => void; reject: (error: Error) => void }
    >();
    let scriptId = '';
    let paused = false;
    browserCdp.on('Target.receivedMessageFromTarget', ({ sessionId, message }) => {
      if (sessionId !== socket.sessionId) return;
      const data = JSON.parse(message);
      if (data.id) {
        const call = pending.get(data.id);
        pending.delete(data.id);
        if (data.error) call?.reject(new Error(JSON.stringify(data.error)));
        else call?.resolve(data.result);
      } else if (data.method === 'Debugger.scriptParsed' && data.params.url === worker.url())
        scriptId = data.params.scriptId;
      else if (data.method === 'Debugger.paused') paused = true;
    });
    const command = (method: string, params = {}): Promise<unknown> =>
      new Promise((resolveCommand, reject) => {
        const id = ++sequence;
        pending.set(id, { resolve: resolveCommand, reject });
        void browserCdp
          .send('Target.sendMessageToTarget', {
            sessionId: socket.sessionId,
            message: JSON.stringify({ id, method, params }),
          })
          .catch(reject);
      });
    await command('Debugger.enable');
    await command('Runtime.evaluate', {
      expression: 'globalThis.__sosRestartVerification = "old-worker-instance"',
    });
    await expect.poll(() => scriptId).not.toBe('');
    const { scriptSource } = (await command('Debugger.getScriptSource', { scriptId })) as {
      scriptSource: string;
    };
    const offset = scriptSource.indexOf('async inspect(');
    expect(offset).toBeGreaterThan(0);
    const body = scriptSource.indexOf('{', offset) + 1;
    const prefix = scriptSource.slice(0, body);
    await command('Debugger.setBreakpoint', {
      location: {
        scriptId,
        lineNumber: prefix.split('\n').length - 1,
        columnNumber: prefix.length - prefix.lastIndexOf('\n') - 1,
      },
    });
    void popup
      .evaluate(() =>
        chrome.runtime.sendMessage({
          protocolVersion: 1,
          requestId: `restart-${crypto.randomUUID()}`,
          type: 'scan.start',
        }),
      )
      .catch(() => undefined);
    await expect.poll(() => paused).toBe(true);
    const queued = await popup.evaluate(
      async () => (await chrome.storage.session.get('scan-session-v1'))['scan-session-v1'],
    );
    expect(queued.jobs).toHaveLength(1);
    expect(queued.jobs[0].state).toBe('queued');
    const scanId = queued.jobs[0].scanId;
    await pageCdp.send('ServiceWorker.stopWorker', { versionId: before.versionId });
    // CDP worker-stop transitions can lag under parallel browser load; poll generously.
    await expect
      .poll(() => versions.get(before.versionId)?.runningStatus, { timeout: 15_000 })
      .toBe('stopped');
    await browserCdp
      .send('Target.detachFromTarget', { sessionId: socket.sessionId })
      .catch(() => undefined);
    await pageCdp.send('ServiceWorker.startWorker', {
      scopeURL: `chrome-extension://${extensionId}/`,
    });
    await expect
      .poll(() => versions.get(before.versionId)?.runningStatus, { timeout: 15_000 })
      .toBe('running');
    socket = await browserCdp.send('Target.attachToTarget', {
      targetId: versions.get(before.versionId)!.targetId!,
      flatten: false,
    });
    const instance = await command('Runtime.evaluate', {
      expression: 'globalThis.__sosRestartVerification',
      returnByValue: true,
    });
    // Chromium can reuse a target ID across execution instances. The deliberately
    // nonpersistent diagnostic marker must disappear, independently of that ID.
    expect(instance).toMatchObject({ result: { type: 'undefined' } });
    const result = await popup.evaluate(
      (id) =>
        chrome.runtime.sendMessage({
          protocolVersion: 1,
          requestId: `recovered-${crypto.randomUUID()}`,
          type: 'scan.get',
          scanId: id,
        }),
      scanId,
    );
    expect(result).toMatchObject({
      ok: true,
      result: { state: 'interrupted', scanId, code: 'INTERRUPTED' },
    });
    const recovered = await popup.evaluate(
      async () => (await chrome.storage.session.get('scan-session-v1'))['scan-session-v1'],
    );
    expect(recovered.jobs[0]).toMatchObject({ scanId, state: 'interrupted', code: 'INTERRUPTED' });
    expect(recovered.jobs[0]).not.toHaveProperty('report');
    expect(recovered.jobs[0]).not.toHaveProperty('collection');
    console.info(
      'MV3_RESTART_VERIFIED',
      JSON.stringify({
        browser: context.browser()!.version(),
        oldTargetId: before.targetId,
        restartedTargetId: versions.get(before.versionId)?.targetId,
        oldInstanceMarker: 'undefined',
        scanId,
        state: result.result.state,
        lifecycle: 'explicit CDP stop/start',
      }),
    );
  } finally {
    await context.close();
  }
});
