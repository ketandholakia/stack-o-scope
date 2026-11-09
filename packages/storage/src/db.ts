import Dexie, { type EntityTable } from 'dexie';
import type {
  CustomRuleRow,
  DetectionExplanation,
  EvidenceFeature,
  ScanReport,
} from '@stack-o-scope/shared';

type ReportSnapshot = ScanReport['snapshot'];

/** Metadata row for one scan. Scan-owned rows always carry the scan id for cascade deletes. */
export interface ScanRow {
  id: string;
  origin: ReportSnapshot['origin'];
  hostname: string;
  capturedAt: ReportSnapshot['capturedAt'];
  durationMs: ScanReport['durationMs'];
  status: ScanReport['status'];
  schemaVersion: number;
  catalogVersion: ScanReport['catalogVersion'];
  scoringVersion: ScanReport['scoringVersion'];
  ruleRevisions: ScanReport['ruleRevisions'];
  sources: ReportSnapshot['sources'];
  diagnostics: ScanReport['diagnostics'];
  versionConflicts?: ScanReport['versionConflicts'];
  technologyConflicts?: ScanReport['technologyConflicts'];
}

/** Catalog cache row; findings also carry their own immutable name/category snapshots. */
export interface TechnologyRow {
  id: string;
  name: string;
  category: string;
}

export interface DetectionRow {
  id: string;
  scanId: string;
  technologyId: string;
  /** Immutable snapshot so past reports stay readable after catalog changes. */
  name: string;
  category: string;
  confidence: number;
  confidenceLevel: ScanReport['detections'][number]['confidenceLevel'];
  status: ScanReport['detections'][number]['status'];
  detectedAt: string;
  ruleIds: string[];
  evidenceIds: string[];
  version?: string;
  explanation?: DetectionExplanation;
}

export interface EvidenceRow {
  id: string;
  scanId: string;
  detectionId: string;
  feature: EvidenceFeature;
}

/** Reserved for F09 custom-rule imports; created in schema v1 so migrations stay forward-only. */
export const HISTORY_SCHEMA_VERSION = 1;

export class HistoryDatabase extends Dexie {
  scans!: EntityTable<ScanRow, 'id'>;
  technologies!: EntityTable<TechnologyRow, 'id'>;
  detections!: EntityTable<DetectionRow, 'id'>;
  evidence!: EntityTable<EvidenceRow, 'id'>;
  customRules!: EntityTable<CustomRuleRow, 'id'>;

  constructor(name = 'stack-o-scope') {
    super(name);
    this.version(HISTORY_SCHEMA_VERSION).stores({
      scans: 'id, origin, hostname, capturedAt, [hostname+capturedAt]',
      technologies: 'id, category',
      detections: 'id, scanId, technologyId, [scanId+technologyId]',
      evidence: 'id, scanId, detectionId',
      customRules: 'id, technologyId, enabled, updatedAt',
    });
  }
}
