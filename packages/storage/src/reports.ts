import { ScanReportSchema, type ScanReport } from '@stack-o-scope/shared';
import type { DetectionRow, EvidenceRow, ScanRow, TechnologyRow } from './db.js';

/** Splits a validated report into database rows. Pure; no I/O. */
export function decomposeReport(report: ScanReport): {
  scan: ScanRow;
  technologies: TechnologyRow[];
  detections: DetectionRow[];
  evidence: EvidenceRow[];
} {
  const { snapshot } = report;
  const scan: ScanRow = {
    id: snapshot.scanId,
    origin: snapshot.origin,
    hostname: hostnameOf(snapshot.origin),
    capturedAt: snapshot.capturedAt,
    durationMs: report.durationMs,
    status: report.status,
    schemaVersion: report.schemaVersion,
    catalogVersion: report.catalogVersion,
    scoringVersion: report.scoringVersion,
    ruleRevisions: report.ruleRevisions,
    sources: snapshot.sources,
    diagnostics: report.diagnostics,
    ...(report.versionConflicts ? { versionConflicts: report.versionConflicts } : {}),
    ...(report.technologyConflicts ? { technologyConflicts: report.technologyConflicts } : {}),
  };
  const technologies: TechnologyRow[] = [
    ...new Set(report.detections.map((detection) => detection.technology.id)),
  ].map((technologyId) => {
    const detection = report.detections.find((entry) => entry.technology.id === technologyId)!;
    return {
      id: technologyId,
      name: detection.technology.name,
      category: detection.technology.category,
    };
  });
  const detections: DetectionRow[] = report.detections.map((detection) => ({
    id: `${snapshot.scanId}:${detection.technology.id}`,
    scanId: snapshot.scanId,
    technologyId: detection.technology.id,
    name: detection.technology.name,
    category: detection.technology.category,
    confidence: detection.confidence,
    confidenceLevel: detection.confidenceLevel,
    status: detection.status,
    detectedAt: detection.detectedAt,
    ruleIds: [...detection.ruleIds],
    evidenceIds: [...detection.evidenceIds],
    ...(detection.version ? { version: detection.version.value } : {}),
    ...(detection.explanation ? { explanation: detection.explanation } : {}),
  }));
  const features = new Map(snapshot.features.map((feature) => [feature.id, feature]));
  const evidence: EvidenceRow[] = [];
  const emitted = new Set<string>();
  for (const detection of detections) {
    for (const evidenceId of detection.evidenceIds) {
      const feature = features.get(evidenceId);
      if (!feature) continue;
      const rowId = `${snapshot.scanId}:${detection.id}:${evidenceId}`;
      if (emitted.has(rowId)) continue;
      emitted.add(rowId);
      evidence.push({ id: rowId, scanId: snapshot.scanId, detectionId: detection.id, feature });
    }
  }
  return { scan, technologies, detections, evidence };
}

/** Rebuilds a report from rows; returns undefined when rows are incomplete or inconsistent. */
export function reassembleReport(
  scan: ScanRow,
  detections: DetectionRow[],
  evidence: EvidenceRow[],
): ScanReport | undefined {
  const features = [...new Map(evidence.map((row) => [row.feature.id, row.feature])).values()];
  const candidate = {
    schemaVersion: scan.schemaVersion,
    catalogVersion: scan.catalogVersion,
    scoringVersion: scan.scoringVersion,
    ruleRevisions: scan.ruleRevisions,
    snapshot: {
      schemaVersion: scan.schemaVersion,
      scanId: scan.id,
      origin: scan.origin,
      capturedAt: scan.capturedAt,
      sources: scan.sources,
      features,
    },
    durationMs: scan.durationMs,
    status: scan.status,
    detections: detections.map((detection) => ({
      technology: {
        id: detection.technologyId,
        name: detection.name,
        category: detection.category,
      },
      confidence: detection.confidence,
      confidenceLevel: detection.confidenceLevel,
      status: detection.status,
      detectedAt: detection.detectedAt,
      ruleIds: detection.ruleIds,
      evidenceIds: detection.evidenceIds,
      ...(detection.version
        ? { version: { value: detection.version, evidenceIds: detection.evidenceIds } }
        : {}),
      ...(detection.explanation ? { explanation: detection.explanation } : {}),
    })),
    diagnostics: scan.diagnostics,
    ...(scan.versionConflicts ? { versionConflicts: scan.versionConflicts } : {}),
    ...(scan.technologyConflicts ? { technologyConflicts: scan.technologyConflicts } : {}),
  };
  const parsed = ScanReportSchema.safeParse(candidate);
  return parsed.success ? parsed.data : undefined;
}

export function hostnameOf(origin: string): string {
  try {
    return new URL(origin).hostname;
  } catch {
    return origin;
  }
}
