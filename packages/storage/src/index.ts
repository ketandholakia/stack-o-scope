/** Durable, opt-in scan history. Dexie schema v1 per docs/DATA_MODEL.md "Storage ownership". */
export {
  HistoryDatabase,
  HISTORY_SCHEMA_VERSION,
  type ScanRow,
  type TechnologyRow,
  type DetectionRow,
  type EvidenceRow,
} from './db.js';
export { decomposeReport, reassembleReport, hostnameOf } from './reports.js';
export { DexieScanRepository } from './repository.js';
export type { ScanRepository } from '@stack-o-scope/shared';
