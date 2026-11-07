import type { ScanReport, Settings } from './contracts.js';

/** Persistence contract only; implementation is deferred to F06. */
export interface ScanRepository {
  save(report: ScanReport): Promise<void>;
  get(scanId: string): Promise<ScanReport | undefined>;
  list(query: { hostname?: string; before?: string; limit: number }): Promise<ScanReport[]>;
  delete(scanId: string): Promise<void>;
  clearHistory(): Promise<void>;
  prune(policy: Pick<Settings, 'retentionDays' | 'maxScans'>, now: string): Promise<number>;
}
