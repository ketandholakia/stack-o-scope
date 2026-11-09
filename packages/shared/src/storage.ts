import type { DetectionRule, ScanErrorCode, ScanReport, Settings } from './contracts.js';

/**
 * Typed failure for errors the pipeline controls. Handlers map these straight to their safe
 * ScanErrorCode without message sniffing; only Chrome API errors fall back to regexes.
 */
export class ScanFailure extends Error {
  readonly code: ScanErrorCode;
  constructor(code: ScanErrorCode, message: string = code) {
    super(message);
    this.name = 'ScanFailure';
    this.code = code;
  }
}

/** Persistence contract for durable, opt-in scan history. */
export interface ScanRepository {
  save(report: ScanReport): Promise<void>;
  get(scanId: string): Promise<ScanReport | undefined>;
  list(query: {
    hostname?: string;
    before?: string;
    /** Only scans with a detection for this technology ID. */
    technologyId?: string;
    limit: number;
  }): Promise<ScanReport[]>;
  delete(scanId: string): Promise<void>;
  /** Removes scan-owned history; settings and custom rules stay intact. */
  clearHistory(): Promise<void>;
  /** Removes all stores including the custom-rule and catalog-cache tables. */
  resetAll(): Promise<void>;
  prune(policy: Pick<Settings, 'retentionDays' | 'maxScans'>, now: string): Promise<number>;
}

/** Validated custom-rule row; always staged disabled until explicitly enabled. */
export interface CustomRuleRow {
  id: string;
  technologyId: string;
  enabled: boolean;
  updatedAt: string;
  rule: DetectionRule;
}

/** Validated custom-rule storage; rows are always staged disabled until explicitly enabled. */
export interface CustomRuleRepository {
  listCustomRules(): Promise<CustomRuleRow[]>;
  getCustomRule(ruleId: string): Promise<CustomRuleRow | undefined>;
  putCustomRule(row: CustomRuleRow): Promise<void>;
  deleteCustomRule(ruleId: string): Promise<void>;
}
