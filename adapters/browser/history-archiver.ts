import {
  DEFAULT_SETTINGS,
  SettingsSchema,
  type ScanReport,
  type ScanRepository,
  type Settings,
} from '@stack-o-scope/shared';

export interface HistoryArchiverDeps {
  repository: ScanRepository;
  loadSettings(): Promise<unknown>;
  isTabIncognito(tabId: number): Promise<boolean>;
  now(): string;
}

/**
 * Best-effort history writer. History defaults off; incognito tabs never write normal
 * history. Callers must treat every rejection as non-fatal: the live report stays visible.
 */
export function createHistoryArchiver(deps: HistoryArchiverDeps) {
  return async function archive(report: ScanReport, tabId: number): Promise<void> {
    const parsed = SettingsSchema.safeParse(await deps.loadSettings());
    const settings: Settings = parsed.success ? parsed.data : DEFAULT_SETTINGS;
    if (!settings.historyEnabled) return;
    if (await deps.isTabIncognito(tabId)) return;
    await deps.repository.save(report);
    // Retention runs on save; there is no alarms permission for wall-clock pruning.
    await deps.repository.prune(
      { retentionDays: settings.retentionDays, maxScans: settings.maxScans },
      deps.now(),
    );
  };
}
