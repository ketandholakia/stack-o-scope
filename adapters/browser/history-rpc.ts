import {
  DEFAULT_SETTINGS,
  ScanFailure,
  SettingsSchema,
  type Request,
  type ScanRepository,
  type Settings,
} from '@stack-o-scope/shared';

export interface HistoryRpcDeps {
  repository: ScanRepository;
  /** Raw stored settings value; validated here with DEFAULT_SETTINGS fallback. */
  loadSettings(): Promise<unknown>;
  persistSettings(settings: Settings): Promise<void>;
  /** Cancel scans and clear history, custom rules, settings and scan-session state. */
  resetAllData(): Promise<void>;
}

type HistoryRequest = Extract<Request, { type: `history.${string}` | `settings.${string}` }>;

/** Maps repository failures to the safe STORAGE_UNAVAILABLE code; details never leave. */
async function withStorage<T>(operation: () => Promise<T>): Promise<T> {
  try {
    return await operation();
  } catch {
    throw new ScanFailure('STORAGE_UNAVAILABLE');
  }
}

/**
 * Shared handler for the typed history/settings RPC. Both bundled UI documents may call
 * these; only scan.start (handled elsewhere) is restricted to the popup sender. Storage
 * failures surface as STORAGE_UNAVAILABLE without raw error details.
 */
export async function handleHistoryRequest(
  request: HistoryRequest,
  deps: HistoryRpcDeps,
): Promise<
  | { state: 'history'; reports: Awaited<ReturnType<ScanRepository['list']>> }
  | {
      state: 'archived';
      scanId: string;
      report: NonNullable<Awaited<ReturnType<ScanRepository['get']>>>;
    }
  | { state: 'empty' }
  | { state: 'deleted'; scanId: string }
  | { state: 'cleared'; scope: 'history' | 'all' }
  | { state: 'settings'; settings: Settings }
> {
  switch (request.type) {
    case 'history.list': {
      const listQuery: { hostname?: string; technologyId?: string; limit: number } = {
        limit: request.limit,
      };
      if (request.hostname !== undefined) listQuery.hostname = request.hostname;
      if (request.technologyId !== undefined) listQuery.technologyId = request.technologyId;
      return {
        state: 'history',
        reports: await withStorage(() => deps.repository.list(listQuery)),
      };
    }
    case 'history.get': {
      const report = await withStorage(() => deps.repository.get(request.scanId));
      return report ? { state: 'archived', scanId: request.scanId, report } : { state: 'empty' };
    }
    case 'history.delete': {
      await withStorage(() => deps.repository.delete(request.scanId));
      return { state: 'deleted', scanId: request.scanId };
    }
    case 'history.clear': {
      await withStorage(() => deps.repository.clearHistory());
      return { state: 'cleared', scope: 'history' };
    }
    case 'history.resetAll': {
      await withStorage(() => deps.resetAllData());
      return { state: 'cleared', scope: 'all' };
    }
    case 'settings.get': {
      return { state: 'settings', settings: await loadValidatedSettings(deps) };
    }
    case 'settings.update': {
      const merged = SettingsSchema.parse({
        ...(await loadValidatedSettings(deps)),
        ...request.patch,
      });
      await deps.persistSettings(merged);
      return { state: 'settings', settings: merged };
    }
  }
}

async function loadValidatedSettings(deps: HistoryRpcDeps): Promise<Settings> {
  const parsed = SettingsSchema.safeParse(await deps.loadSettings());
  return parsed.success ? parsed.data : DEFAULT_SETTINGS;
}
