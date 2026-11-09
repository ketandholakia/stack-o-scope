import type {
  CustomRuleRepository,
  CustomRuleRow,
  ScanReport,
  ScanRepository,
  Settings,
} from '@stack-o-scope/shared';
import { HistoryDatabase, type ScanRow } from './db.js';
import { decomposeReport, reassembleReport } from './reports.js';

type ListQuery = Parameters<ScanRepository['list']>[0];

function cutoffFor(now: string, retentionDays: number): string {
  const parsed = Date.parse(now);
  if (Number.isNaN(parsed)) return now;
  return new Date(parsed - retentionDays * 86_400_000).toISOString();
}

/**
 * Dexie-backed history repository. Scan-owned rows (scans, detections, evidence) are always
 * mutated inside one transaction so saves, cascade deletes and prunes stay atomic. Open or
 * upgrade failures are never "fixed" by deleting the database.
 */
export class DexieScanRepository implements ScanRepository, CustomRuleRepository {
  private readonly db: HistoryDatabase;

  constructor(db: HistoryDatabase = new HistoryDatabase()) {
    this.db = db;
  }

  async save(report: ScanReport): Promise<void> {
    const { scan, technologies, detections, evidence } = decomposeReport(report);
    await this.db.transaction(
      'rw',
      this.db.scans,
      this.db.technologies,
      this.db.detections,
      this.db.evidence,
      async () => {
        await this.deleteScanOwned(scan.id);
        await this.db.scans.put(scan);
        for (const technology of technologies) await this.db.technologies.put(technology);
        for (const detection of detections) await this.db.detections.put(detection);
        for (const row of evidence) await this.db.evidence.put(row);
      },
    );
  }

  async get(scanId: string): Promise<ScanReport | undefined> {
    const scan = await this.db.scans.get(scanId);
    if (!scan) return undefined;
    const [detections, evidence] = await Promise.all([
      this.db.detections.where('scanId').equals(scanId).toArray(),
      this.db.evidence.where('scanId').equals(scanId).toArray(),
    ]);
    return reassembleReport(scan, detections, evidence);
  }

  async list(query: ListQuery): Promise<ScanReport[]> {
    let scans: ScanRow[];
    if (query.technologyId !== undefined) {
      const ids = new Set(
        (await this.db.detections.where('technologyId').equals(query.technologyId).toArray()).map(
          (detection) => detection.scanId,
        ),
      );
      const rows = await this.db.scans.bulkGet([...ids]);
      scans = rows.filter((row): row is ScanRow => row !== undefined);
    } else {
      scans = await this.db.scans.toArray();
    }
    if (query.hostname !== undefined) {
      const hostname = query.hostname;
      scans = scans.filter((scan) => scan.hostname === hostname);
    }
    if (query.before !== undefined) {
      const before = query.before;
      scans = scans.filter((scan) => scan.capturedAt < before);
    }
    scans.sort((left, right) => right.capturedAt.localeCompare(left.capturedAt));
    scans = scans.slice(0, query.limit);
    const reports: ScanReport[] = [];
    for (const scan of scans) {
      const [detections, evidence] = await Promise.all([
        this.db.detections.where('scanId').equals(scan.id).toArray(),
        this.db.evidence.where('scanId').equals(scan.id).toArray(),
      ]);
      const report = reassembleReport(scan, detections, evidence);
      if (report) reports.push(report);
    }
    return reports;
  }

  async delete(scanId: string): Promise<void> {
    await this.db.transaction(
      'rw',
      this.db.scans,
      this.db.detections,
      this.db.evidence,
      async () => {
        await this.deleteScanOwned(scanId);
      },
    );
  }

  async clearHistory(): Promise<void> {
    // Settings live in chrome.storage; customRules belong to F09 imports, not history.
    await this.db.transaction(
      'rw',
      this.db.scans,
      this.db.detections,
      this.db.evidence,
      async () => {
        await Promise.all([
          this.db.scans.clear(),
          this.db.detections.clear(),
          this.db.evidence.clear(),
        ]);
      },
    );
  }

  async resetAll(): Promise<void> {
    await this.db.transaction(
      'rw',
      this.db.scans,
      this.db.technologies,
      this.db.detections,
      this.db.evidence,
      this.db.customRules,
      async () => {
        await Promise.all([
          this.db.scans.clear(),
          this.db.technologies.clear(),
          this.db.detections.clear(),
          this.db.evidence.clear(),
          this.db.customRules.clear(),
        ]);
      },
    );
  }

  async prune(policy: Pick<Settings, 'retentionDays' | 'maxScans'>, now: string): Promise<number> {
    return this.db.transaction(
      'rw',
      this.db.scans,
      this.db.detections,
      this.db.evidence,
      async () => {
        const cutoff = cutoffFor(now, policy.retentionDays);
        const expired = await this.db.scans.where('capturedAt').below(cutoff).toArray();
        for (const scan of expired) await this.deleteScanOwned(scan.id);
        let removed = expired.length;
        const rest = await this.db.scans.orderBy('capturedAt').reverse().toArray();
        for (const scan of rest.slice(policy.maxScans)) {
          await this.deleteScanOwned(scan.id);
          removed++;
        }
        return removed;
      },
    );
  }

  async listCustomRules(): Promise<CustomRuleRow[]> {
    return this.db.customRules.orderBy('updatedAt').reverse().toArray();
  }

  async getCustomRule(ruleId: string): Promise<CustomRuleRow | undefined> {
    return this.db.customRules.get(ruleId);
  }

  async putCustomRule(row: CustomRuleRow): Promise<void> {
    await this.db.customRules.put(row);
  }

  async deleteCustomRule(ruleId: string): Promise<void> {
    await this.db.customRules.delete(ruleId);
  }

  /** Caller must be inside a transaction covering scans, detections and evidence. */
  private async deleteScanOwned(scanId: string): Promise<void> {
    await this.db.scans.delete(scanId);
    await this.db.detections.where('scanId').equals(scanId).delete();
    await this.db.evidence.where('scanId').equals(scanId).delete();
  }
}
