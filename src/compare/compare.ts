import type { ScanReport } from '@stack-o-scope/shared';

export interface ComparisonSide {
  scanId: string;
  origin: string;
  capturedAt: string;
  status: ScanReport['status'];
  catalogVersion: string;
  scoringVersion: number;
  sources: ScanReport['snapshot']['sources'];
  ruleRevisions: ScanReport['ruleRevisions'];
}

export type VersionState = 'unchanged' | 'changed' | 'unknown';

export interface ComparisonCommonEntry {
  technologyId: string;
  name: string;
  categoryBase: string;
  categoryTarget: string;
  categoryChanged: boolean;
  versionBase?: string;
  versionTarget?: string;
  versionState: VersionState;
  statusBase: ScanReport['detections'][number]['status'];
  statusTarget: ScanReport['detections'][number]['status'];
}

export interface ComparisonOnlyEntry {
  technologyId: string;
  name: string;
  category: string;
  version?: string;
  status: ScanReport['detections'][number]['status'];
}

export interface ComparisonResult {
  base: ComparisonSide;
  target: ComparisonSide;
  coverage: {
    sameOrigins: boolean;
    coverageDiffers: boolean;
    notes: string[];
  };
  common: ComparisonCommonEntry[];
  onlyInBase: ComparisonOnlyEntry[];
  onlyInTarget: ComparisonOnlyEntry[];
}

function sideOf(report: ScanReport): ComparisonSide {
  return {
    scanId: report.snapshot.scanId,
    origin: report.snapshot.origin,
    capturedAt: report.snapshot.capturedAt,
    status: report.status,
    catalogVersion: report.catalogVersion,
    scoringVersion: report.scoringVersion,
    sources: report.snapshot.sources,
    ruleRevisions: report.ruleRevisions,
  };
}

function reducedCoverage(report: ScanReport): boolean {
  return (
    report.status === 'partial' ||
    Object.values(report.snapshot.sources).some((status) => status !== 'available')
  );
}

function byTechnologyId(left: { technologyId: string }, right: { technologyId: string }): number {
  return left.technologyId.localeCompare(right.technologyId);
}

/**
 * Compares two validated reports by stable technology ID per docs/DATA_MODEL.md: versions
 * missing on either side are unknown (never a claimed change), and differing collection
 * coverage means missing findings are never labeled confirmed removals.
 */
export function compareReports(base: ScanReport, target: ScanReport): ComparisonResult {
  const baseDetections = new Map(
    base.detections.map((detection) => [detection.technology.id, detection]),
  );
  const targetDetections = new Map(
    target.detections.map((detection) => [detection.technology.id, detection]),
  );

  const common: ComparisonCommonEntry[] = [];
  const onlyInBase: ComparisonOnlyEntry[] = [];
  const onlyInTarget: ComparisonOnlyEntry[] = [];

  for (const [technologyId, baseDetection] of baseDetections) {
    const targetDetection = targetDetections.get(technologyId);
    if (!targetDetection) {
      onlyInBase.push({
        technologyId,
        name: baseDetection.technology.name,
        category: baseDetection.technology.category,
        ...(baseDetection.version ? { version: baseDetection.version.value } : {}),
        status: baseDetection.status,
      });
      continue;
    }
    const versionBase = baseDetection.version?.value;
    const versionTarget = targetDetection.version?.value;
    const versionState: VersionState =
      versionBase === undefined || versionTarget === undefined
        ? 'unknown'
        : versionBase === versionTarget
          ? 'unchanged'
          : 'changed';
    common.push({
      technologyId,
      name: baseDetection.technology.name,
      categoryBase: baseDetection.technology.category,
      categoryTarget: targetDetection.technology.category,
      categoryChanged: baseDetection.technology.category !== targetDetection.technology.category,
      ...(versionBase !== undefined ? { versionBase } : {}),
      ...(versionTarget !== undefined ? { versionTarget } : {}),
      versionState,
      statusBase: baseDetection.status,
      statusTarget: targetDetection.status,
    });
  }
  for (const [technologyId, targetDetection] of targetDetections) {
    if (baseDetections.has(technologyId)) continue;
    onlyInTarget.push({
      technologyId,
      name: targetDetection.technology.name,
      category: targetDetection.technology.category,
      ...(targetDetection.version ? { version: targetDetection.version.value } : {}),
      status: targetDetection.status,
    });
  }

  common.sort(byTechnologyId);
  onlyInBase.sort(byTechnologyId);
  onlyInTarget.sort(byTechnologyId);

  const sameOrigins = base.snapshot.origin === target.snapshot.origin;
  const coverageDiffers =
    base.status !== target.status ||
    reducedCoverage(base) !== reducedCoverage(target) ||
    JSON.stringify(base.snapshot.sources) !== JSON.stringify(target.snapshot.sources);
  const notes: string[] = [
    'A missing finding is not proof of absence; nothing here is labeled a confirmed removal.',
  ];
  if (coverageDiffers)
    notes.push(
      'Collection coverage differs between these scans, so differences in findings may reflect coverage, not the page.',
    );
  if (base.catalogVersion !== target.catalogVersion)
    notes.push(
      `Catalog revisions differ (${base.catalogVersion} vs ${target.catalogVersion}); findings are not directly comparable evidence sets.`,
    );

  return {
    base: sideOf(base),
    target: sideOf(target),
    coverage: { sameOrigins, coverageDiffers, notes },
    common,
    onlyInBase,
    onlyInTarget,
  };
}
