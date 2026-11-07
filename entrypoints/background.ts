import {
  isAuthorizedExtensionUiSender,
  PROTOCOL_VERSION,
  RequestSchema,
  ResponseSchema,
} from '@stack-o-scope/shared';
import { defineBackground } from 'wxt/utils/define-background';
import { detectionEngine } from '@stack-o-scope/detection-engine';
import { productionRuleRegistry } from '@stack-o-scope/detection-rules';
import {
  ScanCoordinator,
  type ScanPlatform,
  type ScanTarget,
} from '../adapters/browser/scan-coordinator.js';
import {
  isolatedCollector,
  mainWorldDescriptorProbe,
} from '../adapters/browser/injected-functions.js';

const storage = {
  async get(key: string): Promise<unknown> {
    const stored = await chrome.storage.session.get(key);
    return stored[key];
  },
  async set(value: Record<string, unknown>): Promise<void> {
    await chrome.storage.session.set(value);
  },
};

const platform: ScanPlatform = {
  async inspect(tabId): Promise<ScanTarget> {
    const tab = await chrome.tabs.get(tabId);
    if (!tab.url) throw new Error('activeTab permission required');
    let url: URL;
    try {
      url = new URL(tab.url);
    } catch {
      throw new Error('unsupported-url');
    }
    if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password) {
      throw new Error('unsupported-url');
    }
    const [identity] = await chrome.scripting.executeScript({
      target: { tabId, frameIds: [0] },
      func: () => ({ origin: location.origin }),
    });
    if (!identity?.documentId || identity.result?.origin !== url.origin)
      throw new Error('document-unavailable');
    return { tabId, url: tab.url, documentId: identity.documentId };
  },
  async collect(target) {
    const injectionTarget = { tabId: target.tabId, documentIds: [target.documentId] };
    const [isolated] = await chrome.scripting.executeScript({
      target: injectionTarget,
      world: 'ISOLATED',
      func: isolatedCollector,
    });
    if (!isolated) throw new Error('collector-timeout');
    let probePayload: unknown;
    let probeFailed = false;
    try {
      const [probe] = await chrome.scripting.executeScript({
        target: injectionTarget,
        world: 'MAIN',
        func: mainWorldDescriptorProbe,
      });
      probePayload = probe?.result;
    } catch {
      probeFailed = true;
    }

    const base = isolated.result as { sources?: unknown; features?: unknown } | undefined;
    const sources =
      base?.sources && typeof base.sources === 'object'
        ? { ...(base.sources as Record<string, string>) }
        : {};
    const features = Array.isArray(base?.features) ? [...base.features] : [];
    if (probeFailed) sources['js-global'] = 'failed';
    else {
      sources['js-global'] = 'available';
      const extra = (probePayload as { features?: unknown } | undefined)?.features;
      if (Array.isArray(extra)) features.push(...extra);
    }
    return { sources, features };
  },
  async stillCurrent(target) {
    try {
      const tab = await chrome.tabs.get(target.tabId);
      if (tab.url !== target.url) return false;
      const [result] = await chrome.scripting.executeScript({
        target: { tabId: target.tabId, documentIds: [target.documentId] },
        func: () => location.origin,
      });
      return (
        result?.documentId === target.documentId && result.result === new URL(target.url).origin
      );
    } catch {
      return false;
    }
  },
  async stillCurrentReport(tabId, documentId, origin) {
    try {
      const tab = await chrome.tabs.get(tabId);
      if (!tab.url || new URL(tab.url).origin !== origin) return false;
      const [result] = await chrome.scripting.executeScript({
        target: { tabId, documentIds: [documentId] },
        func: () => location.origin,
      });
      return result?.documentId === documentId && result.result === origin;
    } catch {
      return false;
    }
  },
  detect(collection) {
    return detectionEngine.detect(collection.snapshot, productionRuleRegistry.rules, {
      detectedAt: collection.snapshot.capturedAt,
      catalogVersion: productionRuleRegistry.catalogVersion,
      durationMs: collection.durationMs,
    });
  },
  now: () => new Date().toISOString(),
  id: () => `scan-${crypto.randomUUID()}`,
};

const coordinator = new ScanCoordinator(platform, storage);

export default defineBackground(() => {
  const recovery = coordinator.recover();

  chrome.tabs.onUpdated.addListener((tabId, changeInfo) => {
    if (changeInfo.status === 'loading' || changeInfo.url !== undefined) {
      void coordinator.navigationChanged(tabId);
    }
  });
  chrome.tabs.onRemoved.addListener((tabId) => void coordinator.navigationChanged(tabId));

  chrome.runtime.onMessage.addListener((message: unknown, sender, sendResponse) => {
    if (!isAuthorizedExtensionUiSender(sender, chrome.runtime.id)) return false;
    const request = RequestSchema.safeParse(message);
    if (!request.success) return false;

    void (async () => {
      await recovery;
      let result;
      switch (request.data.type) {
        case 'scan.start': {
          if (sender.url !== chrome.runtime.getURL('popup.html')) {
            sendResponse({
              protocolVersion: PROTOCOL_VERSION,
              requestId: request.data.requestId,
              ok: false,
              code: 'ACCESS_REQUIRED',
            });
            return;
          }
          // Resolve the active tab in the trusted background; the request carries no tab ID.
          const [activeTab] = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
          if (!activeTab?.id) result = { state: 'empty' as const };
          else result = await coordinator.start(activeTab.id);
          break;
        }
        case 'scan.get':
          result = await coordinator.get(request.data.scanId);
          break;
        case 'report.latest': {
          const [activeTab] = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
          result =
            activeTab?.id === request.data.tabId
              ? await coordinator.latest(activeTab.id)
              : { state: 'empty' as const };
          break;
        }
      }
      const response = ResponseSchema.safeParse({
        protocolVersion: PROTOCOL_VERSION,
        requestId: request.data.requestId,
        ok: true,
        result,
      });
      sendResponse(
        response.success
          ? response.data
          : {
              protocolVersion: PROTOCOL_VERSION,
              requestId: request.data.requestId,
              ok: false,
              code: 'INTERNAL_ERROR',
            },
      );
    })().catch(() => {
      sendResponse({
        protocolVersion: PROTOCOL_VERSION,
        requestId: request.data.requestId,
        ok: false,
        code: 'INTERNAL_ERROR',
      });
    });
    return true;
  });
});
