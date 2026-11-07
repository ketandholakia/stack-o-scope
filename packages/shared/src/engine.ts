import { z } from 'zod';
import type { DetectionRule, EvidenceSnapshot, ScanReport } from './contracts.js';

export const DetectionContextSchema = z.strictObject({
  detectedAt: z.iso.datetime(),
  catalogVersion: z.string().min(1).max(40),
  durationMs: z.number().int().min(0).max(5000),
});
export type DetectionContext = z.infer<typeof DetectionContextSchema>;

/** Pure matching boundary. Implementations must not use browser APIs, IO, ambient time, or randomness. */
export interface DetectionEngine {
  detect(
    snapshot: EvidenceSnapshot,
    rules: readonly DetectionRule[],
    context: DetectionContext,
  ): ScanReport;
}
