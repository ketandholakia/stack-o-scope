import { chromium, expect, test } from '@playwright/test';
import { createServer } from 'node:http';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { PROTOCOL_VERSION } from '@stack-o-scope/shared';
import { detectionEngine } from '@stack-o-scope/detection-engine';
import { productionRuleRegistry } from '@stack-o-scope/detection-rules';
import {
  ScanCoordinator,
  type ScanPlatform,
  type ScanTarget,
} from '../../adapters/browser/scan-coordinator.js';
import {
  isolatedCollector,
  mainWorldDescriptorProbe,
} from '../../adapters/browser/injected-functions.js';

const extensionPath = resolve('.output/chrome-mv3');
const extensionArgs = [
  `--disable-extensions-except=${extensionPath}`,
  `--load-extension=${extensionPath}`,
];

async function launchExtensionContext() {
  const executablePath = process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH;
  return chromium.launchPersistentContext('', {
    ...(executablePath ? { executablePath } : {}),
    headless: false,
    args: extensionArgs,
  });
}

async function createCollectorHarness() {
  const path = await mkdtemp(join(tmpdir(), 'stack-o-scope-e2e-harness-'));
  await writeFile(
    join(path, 'manifest.json'),
    JSON.stringify({
      manifest_version: 3,
      name: 'Stack-O-Scope E2E Collector Harness',
      version: '1.0.0',
      permissions: ['scripting'],
      host_permissions: ['http://127.0.0.1/*'],
      background: { service_worker: 'harness-worker.js' },
    }),
  );
  await writeFile(
    join(path, 'harness-worker.js'),
    `const isolatedCollector = ${isolatedCollector.toString()};
const mainWorldDescriptorProbe = ${mainWorldDescriptorProbe.toString()};
chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message?.type !== 'e2e.collect' || !Number.isInteger(message.tabId)) return false;
  const target = { tabId: message.tabId, frameIds: [0] };
  chrome.scripting.executeScript({ target, world: 'ISOLATED', func: isolatedCollector })
    .then(([isolated]) => chrome.scripting.executeScript({
      target, world: 'MAIN', func: mainWorldDescriptorProbe,
    }).then(([probe]) => sendResponse({ isolated: isolated?.result, probe: probe?.result })))
    .catch(() => sendResponse({ error: 'injection-failed' }));
  return true;
});\n`,
  );
  await writeFile(
    join(path, 'runner.html'),
    '<!doctype html><html><body>Collector harness</body></html>',
  );
  return path;
}

test('built extension popup renders its truthful empty state', async () => {
  const persistentContext = await launchExtensionContext();
  try {
    const worker =
      persistentContext.serviceWorkers()[0] ??
      (await persistentContext.waitForEvent('serviceworker'));
    expect(worker.url()).toMatch(/^chrome-extension:\/\//);
    const page = await persistentContext.newPage();
    await page.goto(`chrome-extension://${worker.url().split('/')[2]}/popup.html`);
    const manifest = await page.evaluate(() => chrome.runtime.getManifest());
    expect(manifest).toMatchObject({ name: 'Stack-O-Scope', version: '0.1.0' });
    const cdp = await persistentContext.newCDPSession(page);
    const browserVersion = await cdp.send('Browser.getVersion');
    console.info(
      'F04_BROWSER_DIAGNOSTICS',
      JSON.stringify({
        product: browserVersion.product,
        userAgent: browserVersion.userAgent,
        worker: worker.url(),
        extensionName: manifest.name,
        extensionVersion: manifest.version,
        extensionPath,
        extensionArgs,
      }),
    );
    await expect(page.getByRole('heading', { name: 'Stack-o-scope' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'No scan for this tab' })).toBeVisible();
  } finally {
    await persistentContext.close();
  }
});

test('production scan without a toolbar gesture does not bypass activeTab', async () => {
  const server = createServer((_request, response) => {
    response.writeHead(200, { 'content-type': 'text/html' });
    response.end('<!doctype html><html><body>Permission-path check</body></html>');
  });
  await new Promise<void>((resolveListen) => server.listen(0, '127.0.0.1', resolveListen));
  const address = server.address();
  if (!address || typeof address === 'string') throw new Error('test-http-server-did-not-bind');
  const context = await launchExtensionContext();
  try {
    const worker =
      context
        .serviceWorkers()
        .find((serviceWorker) =>
          new URL(serviceWorker.url()).pathname.endsWith('/background.js'),
        ) ??
      (await context.waitForEvent('serviceworker', {
        predicate: (serviceWorker) =>
          new URL(serviceWorker.url()).pathname.endsWith('/background.js'),
      }));
    const extensionId = new URL(worker.url()).host;
    const target = await context.newPage();
    await target.goto(`http://127.0.0.1:${address.port}`);
    const popup = await context.newPage();
    await popup.goto(`chrome-extension://${extensionId}/popup.html`);
    const manifest = await popup.evaluate(() => chrome.runtime.getManifest());
    expect(manifest.permissions).toContain('activeTab');
    expect(manifest.host_permissions ?? []).toEqual([]);
    const activeTabConfirmed = await popup.evaluate(async () => {
      const current = await chrome.tabs.getCurrent();
      const other = (await chrome.tabs.query({})).find((tab) => tab.id !== current?.id);
      if (!other?.id) throw new Error('target-tab-not-found');
      await chrome.tabs.update(other.id, { active: true });
      const [active] = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
      return active?.id === other.id;
    });
    expect(activeTabConfirmed).toBe(true);

    const accepted = (await popup.evaluate(
      async ({ protocolVersion }) =>
        chrome.runtime.sendMessage({
          protocolVersion,
          requestId: `e2e-${crypto.randomUUID()}`,
          type: 'scan.start',
        }),
      { protocolVersion: PROTOCOL_VERSION },
    )) as { ok: boolean; result?: { state: string; scanId?: string } };
    expect(accepted).toMatchObject({ ok: true, result: { state: 'accepted' } });
    const scanId = accepted.result?.scanId;
    expect(scanId).toBeTruthy();
    let result: unknown;
    for (let attempt = 0; attempt < 30; attempt++) {
      result = await popup.evaluate(
        async ({ protocolVersion, scanId }) =>
          chrome.runtime.sendMessage({
            protocolVersion,
            requestId: `e2e-${crypto.randomUUID()}`,
            type: 'scan.get',
            scanId,
          }),
        { protocolVersion: PROTOCOL_VERSION, scanId: scanId! },
      );
      const state = (result as { result?: { state?: string } }).result?.state;
      if (state === 'failed') break;
      await new Promise((resolveWait) => setTimeout(resolveWait, 100));
    }
    expect(result).toMatchObject({
      ok: true,
      result: { state: 'failed', code: 'ACCESS_REQUIRED' },
    });
  } finally {
    await context.close();
    await new Promise<void>((resolveClose, rejectClose) =>
      server.close((error) => (error ? rejectClose(error) : resolveClose())),
    );
  }
});

test('real Chromium collector worlds and browser-backed scan lifecycle', async () => {
  const html = `<!doctype html><html><head>
    <meta name="generator" content="WordPress 6.7.1">
    <script>
      globalThis.__PAGE_WORLD_CANARY = 'PAGE_GLOBAL_PRIVATE_CANARY';
      globalThis.umami = { secret: 'UMAMI_GLOBAL_PRIVATE_CANARY' };
    </script>
    <script src="https://cdn.usefathom.com/script.js" data-site="FATHOM_PRIVATE_CANARY"></script>
    <script src="/tracker.js" data-website-id="UMAMI_SITE_PRIVATE_CANARY"></script>
    <script src="https://static.cloudflareinsights.com/beacon.min.js?private=CF_QUERY_CANARY"></script>
  </head><body><main>PAGE_TEXT_PRIVATE_CANARY</main>
    <input value="FORM_PRIVATE_CANARY">
  </body></html>`;
  const server = createServer((_request, response) => {
    response.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
    response.end(html);
  });
  await new Promise<void>((resolveListen) => server.listen(0, '127.0.0.1', resolveListen));
  const address = server.address();
  if (!address || typeof address === 'string') throw new Error('test-http-server-did-not-bind');
  const origin = `http://127.0.0.1:${address.port}`;
  const harnessPath = await createCollectorHarness();
  const context = await chromium.launchPersistentContext('', {
    ...(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH
      ? { executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH }
      : {}),
    headless: false,
    args: [
      `--disable-extensions-except=${extensionPath},${harnessPath}`,
      `--load-extension=${extensionPath},${harnessPath}`,
    ],
  });
  try {
    const findWorker = async (suffix: string) => {
      const existing = context
        .serviceWorkers()
        .find((serviceWorker) => new URL(serviceWorker.url()).pathname.endsWith(suffix));
      return (
        existing ??
        (await context.waitForEvent('serviceworker', {
          timeout: 15_000,
          predicate: (serviceWorker) => new URL(serviceWorker.url()).pathname.endsWith(suffix),
        }))
      );
    };
    const worker = await findWorker('/background.js');
    const harnessWorker = await findWorker('/harness-worker.js');
    expect(harnessWorker.url()).toMatch(/^chrome-extension:\/\//);
    const page = await context.newPage();
    await page.goto(origin, { waitUntil: 'domcontentloaded' });
    const tabId = await worker.evaluate(async () => {
      const [tab] = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
      return tab?.id;
    });
    if (tabId === undefined) throw new Error('active-test-tab-not-found');

    const cdp = await context.newCDPSession(page);
    await cdp.send('Page.enable');
    await cdp.send('Runtime.enable');
    const frameTree = await cdp.send('Page.getFrameTree');
    const frameId = frameTree.frameTree.frame.id;
    const isolatedWorld = await cdp.send('Page.createIsolatedWorld', {
      frameId,
      worldName: 'stack-o-scope-e2e-isolated',
      grantUniveralAccess: false,
    });
    const evaluateWorld = async (contextId: number, expression: string) => {
      const result = await cdp.send('Runtime.evaluate', {
        contextId,
        expression,
        returnByValue: true,
        awaitPromise: true,
      });
      if (result.exceptionDetails) throw new Error('browser-world-evaluation-failed');
      return result.result.value;
    };
    expect(
      await evaluateWorld(
        isolatedWorld.executionContextId,
        'typeof globalThis.__PAGE_WORLD_CANARY',
      ),
    ).toBe('undefined');
    const pageWorldCanary = await cdp.send('Runtime.evaluate', {
      expression: 'typeof globalThis.__PAGE_WORLD_CANARY',
      returnByValue: true,
    });
    expect(pageWorldCanary.result.value).toBe('string');
    const harnessId = harnessWorker.url().split('/')[2];
    const harnessPage = await context.newPage();
    await harnessPage.goto(`chrome-extension://${harnessId}/runner.html`);
    const runInjectedCollector = async (targetTabId: number) =>
      harnessPage.evaluate(
        async (id) => chrome.runtime.sendMessage({ type: 'e2e.collect', tabId: id }),
        targetTabId,
      );
    const injected = (await runInjectedCollector(tabId)) as {
      isolated: { sources: Record<string, string>; features: unknown[] };
      probe: { features: unknown[] };
    };
    expect(injected).not.toHaveProperty('error');
    const collectorPayload = injected.isolated;
    const probePayload = injected.probe;
    expect(collectorPayload.features).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ source: 'script-url', value: 'fathom' }),
        expect.objectContaining({ source: 'meta', value: 'wordpress', version: '6.7.1' }),
        expect.objectContaining({ source: 'script-url', value: 'umami' }),
        expect.objectContaining({ source: 'script-url', value: 'cloudflare-web-analytics' }),
      ]),
    );
    expect(probePayload.features).toContainEqual(
      expect.objectContaining({ source: 'js-global', value: 'umami-global' }),
    );
    expect(JSON.stringify({ collectorPayload, probePayload })).not.toMatch(
      /PAGE_GLOBAL_PRIVATE_CANARY|FATHOM_PRIVATE_CANARY|PAGE_TEXT_PRIVATE_CANARY|FORM_PRIVATE_CANARY|UMAMI_GLOBAL_PRIVATE_CANARY|UMAMI_SITE_PRIVATE_CANARY|CF_QUERY_CANARY/,
    );

    const sessionStorage = {
      get: (key: string) =>
        worker.evaluate(
          async (storageKey) => (await chrome.storage.session.get(storageKey))[storageKey],
          key,
        ),
      set: (value: Record<string, unknown>) =>
        worker.evaluate(async (stored) => chrome.storage.session.set(stored), value),
    };
    const collectBrowserEvidence = async (target?: ScanTarget) => {
      const currentTree = await cdp.send('Page.getFrameTree');
      if (target && currentTree.frameTree.frame.loaderId !== target.documentId)
        throw new Error('document-unavailable');
      const injection = (await runInjectedCollector(tabId)) as {
        isolated?: {
          sources: Record<string, string>;
          features: unknown[];
        };
        probe?: { features: unknown[] };
        error?: string;
      };
      if (injection.error || !injection.isolated || !injection.probe)
        throw new Error('collector-injection-failed');
      return {
        sources: { ...injection.isolated.sources, 'js-global': 'available' },
        features: [...injection.isolated.features, ...injection.probe.features],
      };
    };
    const makePlatform = (collect: ScanPlatform['collect'] = collectBrowserEvidence) => {
      const inspect = async (): Promise<ScanTarget> => {
        const currentTree = await cdp.send('Page.getFrameTree');
        return {
          tabId,
          url: page.url(),
          documentId: currentTree.frameTree.frame.loaderId,
        };
      };
      const platform: ScanPlatform = {
        inspect,
        collect: (target) => collect(target),
        stillCurrent: async (target) => {
          const currentTree = await cdp.send('Page.getFrameTree');
          return (
            page.url() === target.url && currentTree.frameTree.frame.loaderId === target.documentId
          );
        },
        now: () => new Date().toISOString(),
        id: () => `e2e-scan-${crypto.randomUUID()}`,
      };
      return { platform };
    };

    const successPlatform = makePlatform();
    successPlatform.platform.detect = async (collection) =>
      detectionEngine.detect(collection.snapshot, productionRuleRegistry.rules, {
        detectedAt: collection.snapshot.capturedAt,
        catalogVersion: productionRuleRegistry.catalogVersion,
        durationMs: collection.durationMs,
      });
    const coordinator = new ScanCoordinator(successPlatform.platform, sessionStorage);
    const accepted = await coordinator.start(tabId);
    let result = await coordinator.get(accepted.scanId);
    for (
      let attempt = 0;
      attempt < 100 && ['accepted', 'queued', 'running'].includes(result.state);
      attempt++
    ) {
      await new Promise((resolvePoll) => setTimeout(resolvePoll, 20));
      result = await coordinator.get(accepted.scanId);
    }
    expect(result.state).toBe('completed');
    if (result.state === 'completed') {
      expect(result.report.detections.map(({ technology }) => technology.id)).toEqual(
        expect.arrayContaining(['wordpress', 'fathom', 'umami', 'cloudflare-web-analytics']),
      );
      expect(
        result.report.detections.find(({ technology }) => technology.id === 'wordpress')?.version
          ?.value,
      ).toBe('6.7.1');
      expect(result.report.snapshot.features).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ source: 'js-global', value: 'umami-global' }),
          expect.objectContaining({ source: 'script-url', value: 'umami' }),
        ]),
      );
      expect(JSON.stringify(result.report)).not.toMatch(
        /PAGE_TEXT_PRIVATE_CANARY|FORM_PRIVATE_CANARY|FATHOM_PRIVATE_CANARY|CF_QUERY_CANARY/,
      );
    }

    let releaseNavigation!: () => void;
    let navigationCollectStarted!: () => void;
    const navigationStarted = new Promise<void>((resolveStarted) => {
      navigationCollectStarted = resolveStarted;
    });
    const navigationGate = new Promise<void>((resolveGate) => {
      releaseNavigation = resolveGate;
    });
    const navigationPlatform = makePlatform(async (target) => {
      const payload = await collectBrowserEvidence(target);
      navigationCollectStarted();
      await navigationGate;
      return payload;
    });
    const navigationCoordinator = new ScanCoordinator(navigationPlatform.platform, sessionStorage);
    const navigationScan = await navigationCoordinator.start(tabId);
    await navigationStarted;
    let invalidationDone!: () => void;
    const invalidated = new Promise<void>((resolveInvalidated) => {
      invalidationDone = resolveInvalidated;
    });
    const onNavigated = (frame: import('@playwright/test').Frame) => {
      if (frame === page.mainFrame())
        void navigationCoordinator.navigationChanged(tabId).then(invalidationDone);
    };
    page.on('framenavigated', onNavigated);
    await page.goto(`${origin}/next`, { waitUntil: 'domcontentloaded' });
    await invalidated;
    releaseNavigation();
    page.off('framenavigated', onNavigated);
    expect(await navigationCoordinator.get(navigationScan.scanId)).toMatchObject({
      state: 'failed',
      code: 'NAVIGATED',
    });

    let releaseRecovery!: () => void;
    let recoveryCollectStarted!: () => void;
    const recoveryStarted = new Promise<void>((resolveStarted) => {
      recoveryCollectStarted = resolveStarted;
    });
    const recoveryGate = new Promise<void>((resolveGate) => {
      releaseRecovery = resolveGate;
    });
    const recoveryPlatform = makePlatform(async (target) => {
      const payload = await collectBrowserEvidence(target);
      recoveryCollectStarted();
      await recoveryGate;
      return payload;
    });
    const beforeRestart = new ScanCoordinator(recoveryPlatform.platform, sessionStorage);
    const recoveryScan = await beforeRestart.start(tabId);
    await recoveryStarted;
    const afterRestart = new ScanCoordinator(recoveryPlatform.platform, sessionStorage);
    await afterRestart.recover();
    expect(await afterRestart.get(recoveryScan.scanId)).toMatchObject({
      state: 'interrupted',
      code: 'INTERRUPTED',
    });
    await beforeRestart.navigationChanged(tabId);
    releaseRecovery();

    const persisted = JSON.stringify(
      await worker.evaluate(async () => chrome.storage.session.get()),
    );
    expect(persisted).not.toMatch(
      /PAGE_GLOBAL_PRIVATE_CANARY|FATHOM_PRIVATE_CANARY|PAGE_TEXT_PRIVATE_CANARY|FORM_PRIVATE_CANARY|UMAMI_GLOBAL_PRIVATE_CANARY|UMAMI_SITE_PRIVATE_CANARY|CF_QUERY_CANARY|\/next/,
    );
    await cdp.detach();
  } finally {
    await context.close();
    await rm(harnessPath, { recursive: true, force: true });
    await new Promise<void>((resolveClose, rejectClose) =>
      server.close((error) => (error ? rejectClose(error) : resolveClose())),
    );
  }
});
