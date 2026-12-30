import {
  isAuthorizedExtensionUiSender,
  PROTOCOL_VERSION,
  RequestSchema,
  ResponseSchema,
} from '@stack-o-scope/shared';
import { defineBackground } from 'wxt/utils/define-background';
import { detectionEngine } from '@stack-o-scope/detection-engine';
import { productionRuleRegistry } from '@stack-o-scope/detection-rules';
import { DexieScanRepository } from '@stack-o-scope/storage';
import type { Settings } from '@stack-o-scope/shared';
import {
  ScanCoordinator,
  ScanFailure,
  isAuthorizedPopupSenderUrl,
  type ScanPlatform,
  type ScanTarget,
} from '../adapters/browser/scan-coordinator.js';
import { createHistoryArchiver } from '../adapters/browser/history-archiver.js';
import { handleHistoryRequest, type HistoryRpcDeps } from '../adapters/browser/history-rpc.js';
import { handleCustomRuleRequest } from '../adapters/browser/custom-rule-rpc.js';
import { mergedDetectionRules } from '@stack-o-scope/shared';
import {
  isolatedCollector,
  isValidDescriptorProbeResult,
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
  async remove(key: string): Promise<void> {
    await chrome.storage.session.remove(key);
  },
};

// Durable history (F06): opt-in via chrome.storage.local settings; Dexie opens lazily on
// the first use so an off-by-default install never touches IndexedDB. One repository
// instance serves both the scan archiver and the history RPC handlers.
const historyRepository = new DexieScanRepository();

const historyRpcDeps: HistoryRpcDeps = {
  repository: historyRepository,
  loadSettings: async () => {
    const stored = await chrome.storage.local.get('settings-v1');
    return stored['settings-v1'];
  },
  persistSettings: async (settings: Settings) => {
    await chrome.storage.local.set({ 'settings-v1': settings });
  },
  resetAllData: () =>
    coordinator.resetAll(async () => {
      // Cancel/drain scan writes before clearing durable data.
      await chrome.storage.local.remove('settings-v1');
      await historyRepository.resetAll();
    }),
} satisfies HistoryRpcDeps;

/**
 * Reads custom rules for detection. A storage failure fails the scan honestly instead of
 * silently scanning with bundled-only rules.
 */
async function withStorageQuietly<T>(operation: () => Promise<T>): Promise<T> {
  try {
    return await operation();
  } catch {
    throw new ScanFailure('VALIDATION_FAILED', 'custom-rules-unavailable');
  }
}

const customRuleDeps = {
  repository: historyRepository,
  bundledRules: productionRuleRegistry.rules,
  now: () => new Date().toISOString(),
};

const historyArchiver = createHistoryArchiver({
  repository: historyRepository,
  loadSettings: historyRpcDeps.loadSettings,
  isTabIncognito: async (tabId) => {
    try {
      const tab = await chrome.tabs.get(tabId);
      return tab.incognito === true;
    } catch {
      // Unknown tabs are treated as incognito: never write history on doubt.
      return true;
    }
  },
  now: () => new Date().toISOString(),
});

const platform: ScanPlatform = {
  async inspect(tabId): Promise<ScanTarget> {
    const tab = await chrome.tabs.get(tabId);
    if (!tab.url) throw new ScanFailure('ACCESS_REQUIRED', 'activeTab permission required');
    let url: URL;
    try {
      url = new URL(tab.url);
    } catch {
      throw new ScanFailure('UNSUPPORTED_URL', 'unsupported-url');
    }
    if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password)
      throw new ScanFailure('UNSUPPORTED_URL', 'unsupported-url');
    const [identity] = await chrome.scripting.executeScript({
      target: { tabId, frameIds: [0] },
      func: () => ({ origin: location.origin }),
    });
    if (!identity?.documentId || identity.result?.origin !== url.origin)
      throw new ScanFailure('NAVIGATED', 'document-unavailable');
    return { tabId, url: tab.url, documentId: identity.documentId };
  },
  async collect(target) {
    const injectionTarget = { tabId: target.tabId, documentIds: [target.documentId] };
    const [isolated] = await chrome.scripting.executeScript({
      target: injectionTarget,
      world: 'ISOLATED',
      func: isolatedCollector,
    });
    if (!isolated) throw new ScanFailure('COLLECTOR_TIMEOUT', 'collector-timeout');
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
    // The MAIN-world source counts as available only when the probe returned a valid
    // descriptor payload; a throw, missing result, or malformed shape is reported as failed.
    if (probeFailed || !isValidDescriptorProbeResult(probePayload)) {
      sources['js-global'] = 'failed';
    } else {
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
  async detect(collection) {
    // Bundled rules plus explicitly enabled custom rules; staged imports never match.
    const customRows = await withStorageQuietly(() => historyRepository.listCustomRules());
    const rules = mergedDetectionRules(
      productionRuleRegistry.rules,
      customRows.map((row) => ({ rule: row.rule, enabled: row.enabled })),
    );
    try {
      return detectionEngine.detect(collection.snapshot, rules, {
        detectedAt: collection.snapshot.capturedAt,
        catalogVersion: productionRuleRegistry.catalogVersion,
        durationMs: collection.durationMs,
      });
    } catch {
      // A registry that passed the activation gate failing here is a validation failure,
      // not a silent rule drop.
      throw new ScanFailure('VALIDATION_FAILED', 'detection-registry-invalid');
    }
  },
  archive: historyArchiver,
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
          if (!isAuthorizedPopupSenderUrl(sender.url, chrome.runtime.getURL('popup.html'))) {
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
        // History and settings RPC (F06 remainder). Both bundled UI documents may call these;
        // only scan.start is restricted to the popup. Repository failures surface as
        // STORAGE_UNAVAILABLE without raw error details (handled in handleHistoryRequest).
        case 'history.list':
        case 'history.get':
        case 'history.delete':
        case 'history.clear':
        case 'history.resetAll':
        case 'settings.get':
        case 'settings.update':
          result = await handleHistoryRequest(request.data, historyRpcDeps);
          break;
        case 'customRule.preview':
        case 'customRule.import':
        case 'customRule.list':
        case 'customRule.setEnabled':
        case 'customRule.save':
        case 'customRule.delete':
        case 'customRule.export':
          result = await handleCustomRuleRequest(request.data, customRuleDeps);
          break;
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
    })().catch((error: unknown) => {
      sendResponse({
        protocolVersion: PROTOCOL_VERSION,
        requestId: request.data.requestId,
        ok: false,
        code: error instanceof ScanFailure ? error.code : 'INTERNAL_ERROR',
      });
    });
    return true;
  });
});
