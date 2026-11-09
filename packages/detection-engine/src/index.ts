import {
  CONTRACT_SCHEMA_VERSION,
  DetectionContextSchema,
  EvidenceSnapshotSchema,
  RuleRegistrySchema,
  ScanReportSchema,
  SCORING_VERSION,
  SOURCE_FAMILIES,
  ScoringFamilySchema,
  type Detection,
  type DetectionContext,
  type DetectionEngine,
  type DetectionExplanation,
  type DetectionRule,
  type EvidenceFeature,
  type EvidenceSnapshot,
  type ScanReport,
  type ScoringCap,
  type ScoringFamily,
} from '@stack-o-scope/shared';

type PositiveCondition = DetectionRule['conditions'][number];
type Predicate = DetectionRule['exclude'][number] | PositiveCondition;
type Family = ScoringFamily;
type Diagnostic = ScanReport['diagnostics'][number];

/** Fixed family display/serialization order; keeps explanation output deterministic. */
const FAMILY_ORDER: readonly Family[] = ScoringFamilySchema.options;

export function correlationFamily(source: EvidenceFeature['source']): Family {
  return SOURCE_FAMILIES[source];
}

function canonicalSignal(feature: EvidenceFeature): string {
  return `${feature.source}\0${feature.key}\0${feature.value}`;
}

function canonicalObservation(feature: EvidenceFeature): string {
  return `${canonicalSignal(feature)}\0${feature.version ?? ''}`;
}

function supportsObservedVersion(feature: EvidenceFeature): boolean {
  return (
    (feature.source === 'meta' && feature.key === 'generator') ||
    ((feature.source === 'script-url' || feature.source === 'resource-url') &&
      feature.key === 'asset')
  );
}

function normalizeFeatures(features: readonly EvidenceFeature[]): EvidenceFeature[] {
  const byIdentity = new Map<string, EvidenceFeature>();
  for (const sourceFeature of features) {
    const feature =
      !sourceFeature.version || supportsObservedVersion(sourceFeature)
        ? sourceFeature
        : {
            id: sourceFeature.id,
            source: sourceFeature.source,
            key: sourceFeature.key,
            value: sourceFeature.value,
            observedAt: sourceFeature.observedAt,
          };
    const identity = canonicalObservation(feature);
    const existing = byIdentity.get(identity);
    if (!existing || feature.id < existing.id) byIdentity.set(identity, feature);
  }
  return [...byIdentity.values()].sort(compareFeatures);
}

function compareFeatures(left: EvidenceFeature, right: EvidenceFeature): number {
  return (
    compareText(left.source, right.source) ||
    compareText(left.key, right.key) ||
    compareText(left.value, right.value) ||
    compareText(left.version ?? '', right.version ?? '') ||
    compareText(left.id, right.id)
  );
}

function compareText(left: string, right: string): number {
  return left < right ? -1 : left > right ? 1 : 0;
}

function compareRule(left: DetectionRule, right: DetectionRule): number {
  return compareText(left.id, right.id) || left.revision - right.revision;
}

function sourceIsIncomplete(
  status: EvidenceSnapshot['sources'][keyof EvidenceSnapshot['sources']],
): boolean {
  return status === 'unavailable' || status === 'failed' || status === 'truncated';
}

function predicateMatches(predicate: Predicate, feature: EvidenceFeature): boolean {
  if (predicate.source !== feature.source || predicate.key !== feature.key) return false;
  if (predicate.operator === 'exists') return true;
  const actual = predicate.caseSensitive ? feature.value : feature.value.toLowerCase();
  const expected = predicate.caseSensitive ? predicate.value : predicate.value.toLowerCase();
  switch (predicate.operator) {
    case 'equals':
      return actual === expected;
    case 'includes':
      return actual.includes(expected);
    case 'startsWith':
      return actual.startsWith(expected);
    case 'endsWith':
      return actual.endsWith(expected);
  }
}

interface RuleMatch {
  readonly rule: DetectionRule;
  readonly evidence: readonly EvidenceFeature[];
  readonly matchedConditions: readonly PositiveCondition[];
}

function matchRule(
  rule: DetectionRule,
  snapshot: EvidenceSnapshot,
  features: readonly EvidenceFeature[],
  diagnostics: Set<Diagnostic>,
): RuleMatch | undefined {
  if (!rule.enabled) return undefined;
  const matchedConditions: PositiveCondition[] = [];
  const matchedEvidence = new Map<string, EvidenceFeature>();

  for (const condition of rule.conditions) {
    const matches = features.filter((feature) => predicateMatches(condition, feature));
    if (matches.length) {
      matchedConditions.push(condition);
      for (const feature of matches) matchedEvidence.set(feature.id, feature);
    }
  }

  const hasPositiveMatch = matchedConditions.length > 0;
  const satisfiesPositive =
    rule.require === 'all' ? matchedConditions.length === rule.conditions.length : hasPositiveMatch;
  if (!satisfiesPositive) {
    if (
      rule.conditions.some(
        (condition) =>
          sourceIsIncomplete(snapshot.sources[condition.source]) &&
          !matchedConditions.some((matched) => matched.id === condition.id),
      )
    )
      diagnostics.add('INSUFFICIENT_EVIDENCE');
    return undefined;
  }

  let excluded = false;
  for (const exclusion of rule.exclude) {
    const matches = features.filter((feature) => predicateMatches(exclusion, feature));
    if (matches.length) {
      excluded = true;
      break;
    }
    if (sourceIsIncomplete(snapshot.sources[exclusion.source])) {
      diagnostics.add('EXCLUSION_UNAVAILABLE');
    }
  }
  if (excluded) return undefined;

  return {
    rule,
    evidence: [...matchedEvidence.values()].sort(compareFeatures),
    matchedConditions,
  };
}

interface TechnologyAccumulator {
  readonly technology: DetectionRule['technology'];
  readonly rules: Map<string, DetectionRule>;
  readonly evidence: Map<string, EvidenceFeature>;
  readonly weights: Map<Family, number>;
  /** The rule/condition that produced each family maximum, for score explanations. */
  readonly familyWinners: Map<
    Family,
    { ruleId: string; conditionId: string; weight: number; strength: 'weak' | 'specific' }
  >;
  readonly specificFamilies: Set<Family>;
  readonly conflictTargets: Set<string>;
}

function addRuleMatch(accumulator: TechnologyAccumulator, match: RuleMatch): void {
  accumulator.rules.set(match.rule.id, match.rule);
  for (const feature of match.evidence) accumulator.evidence.set(feature.id, feature);

  for (const condition of match.matchedConditions) {
    const family = correlationFamily(condition.source);
    if (condition.weight > (accumulator.weights.get(family) ?? 0)) {
      accumulator.weights.set(family, condition.weight);
      accumulator.familyWinners.set(family, {
        ruleId: match.rule.id,
        conditionId: condition.id,
        weight: condition.weight,
        strength: condition.strength,
      });
    }
    if (condition.strength === 'specific') accumulator.specificFamilies.add(family);
  }
  for (const target of match.rule.conflictsWith) accumulator.conflictTargets.add(target);
}

function score(accumulator: TechnologyAccumulator): number {
  const raw = [...accumulator.weights.values()].reduce(
    (total, familyMaximum) => total + familyMaximum,
    0,
  );
  if (!accumulator.specificFamilies.size) return Math.min(29, raw);
  if (accumulator.specificFamilies.size < 2) return Math.min(84, raw);
  return Math.min(100, raw);
}

function confidenceLevel(value: number): Detection['confidenceLevel'] {
  return value >= 85 ? 'high' : value >= 60 ? 'medium' : 'low';
}

function validateContext(context: DetectionContext): void {
  if (!DetectionContextSchema.safeParse(context).success)
    throw new Error('Invalid detection context');
}

function sourceDiagnostics(snapshot: EvidenceSnapshot, diagnostics: Set<Diagnostic>): void {
  if (Object.values(snapshot.sources).includes('failed')) diagnostics.add('SOURCE_FAILED');
  if (Object.values(snapshot.sources).includes('truncated')) diagnostics.add('SOURCE_TRUNCATED');
}

function buildVersionConflict(
  technologyId: string,
  evidence: readonly EvidenceFeature[],
): {
  value?: Detection['version'];
  conflict?: NonNullable<ScanReport['versionConflicts']>[number];
} {
  const versionEvidence = new Map<string, string[]>();
  for (const feature of evidence) {
    if (!feature.version || !supportsObservedVersion(feature)) continue;
    const ids = versionEvidence.get(feature.version) ?? [];
    ids.push(feature.id);
    versionEvidence.set(feature.version, ids);
  }
  const candidates = [...versionEvidence]
    .sort(([left], [right]) => compareText(left, right))
    .map(([value, ids]) => ({ value, evidenceIds: [...new Set(ids)].sort(compareText) }));
  if (!candidates.length) return {};
  if (candidates.length === 1)
    return { value: { value: candidates[0]!.value, evidenceIds: candidates[0]!.evidenceIds } };
  return {
    conflict: {
      technologyId,
      candidateCount: candidates.length,
      overflow: candidates.length > 16,
      candidates: candidates.slice(0, 16),
    },
  };
}

function makeEmptyAccumulator(technology: DetectionRule['technology']): TechnologyAccumulator {
  return {
    technology,
    rules: new Map(),
    evidence: new Map(),
    weights: new Map(),
    familyWinners: new Map(),
    specificFamilies: new Set(),
    conflictTargets: new Set(),
  };
}

/** Family maxima in fixed enum order; describes an unchanged score deterministically. */
function buildExplanation(
  accumulator: TechnologyAccumulator,
  isConflicted: boolean,
): DetectionExplanation {
  const families = FAMILY_ORDER.flatMap((family) => {
    const winner = accumulator.familyWinners.get(family);
    if (!winner) return [];
    return [
      {
        family,
        weight: winner.weight,
        ruleId: winner.ruleId,
        conditionId: winner.conditionId,
        strength: winner.strength,
      },
    ];
  });
  const caps: ScoringCap[] = [];
  if (accumulator.specificFamilies.size === 1) caps.push('SINGLE_SPECIFIC_FAMILY_CAP_84');
  if (isConflicted) caps.push('CONFLICT_CAP_59');
  return { families, caps };
}

function detect(
  snapshotInput: EvidenceSnapshot,
  rulesInput: readonly DetectionRule[],
  context: DetectionContext,
): ScanReport {
  validateContext(context);
  const snapshotResult = EvidenceSnapshotSchema.safeParse(snapshotInput);
  if (!snapshotResult.success) throw new Error('Invalid evidence snapshot');
  const snapshot = snapshotResult.data;
  const registryResult = RuleRegistrySchema.safeParse({
    schemaVersion: CONTRACT_SCHEMA_VERSION,
    catalogVersion: context.catalogVersion,
    rules: rulesInput,
  });
  if (!registryResult.success) throw new Error('Invalid detection rule registry');

  const features = normalizeFeatures(snapshot.features);
  const diagnostics = new Set<Diagnostic>();
  sourceDiagnostics(snapshot, diagnostics);
  const accumulators = new Map<string, TechnologyAccumulator>();

  for (const rule of [...registryResult.data.rules].sort(compareRule)) {
    const match = matchRule(rule, snapshot, features, diagnostics);
    if (!match) continue;
    let accumulator = accumulators.get(rule.technology.id);
    if (!accumulator) {
      accumulator = makeEmptyAccumulator(rule.technology);
      accumulators.set(rule.technology.id, accumulator);
    }
    addRuleMatch(accumulator, match);
  }

  const candidates = new Map<string, { accumulator: TechnologyAccumulator; confidence: number }>();
  for (const [technologyId, accumulator] of accumulators) {
    const value = score(accumulator);
    if (value < 30) {
      diagnostics.add('INSUFFICIENT_EVIDENCE');
      continue;
    }
    candidates.set(technologyId, { accumulator, confidence: value });
  }

  const conflictPairs = new Map<string, readonly [string, string]>();
  for (const [technologyId, candidate] of candidates) {
    for (const target of candidate.accumulator.conflictTargets) {
      if (!candidates.has(target) || target === technologyId) continue;
      const pair = [technologyId, target].sort(compareText) as [string, string];
      conflictPairs.set(pair.join('\0'), pair);
    }
  }
  const conflictedIds = new Set([...conflictPairs.values()].flat());
  const technologyConflicts = [...conflictPairs.values()]
    .sort((left, right) => compareText(left.join('\0'), right.join('\0')))
    .map((technologyIds) => ({ technologyIds }));
  if (conflictedIds.size) diagnostics.add('TECHNOLOGY_CONFLICT');

  const detections: Detection[] = [];
  const versionConflicts: Array<NonNullable<ScanReport['versionConflicts']>[number]> = [];
  const usedRules = new Map<string, DetectionRule>();
  const includedFeatures = new Map<string, EvidenceFeature>();

  for (const [technologyId, candidate] of [...candidates].sort(([left], [right]) =>
    compareText(left, right),
  )) {
    const { accumulator } = candidate;
    const evidence = [...accumulator.evidence.values()].sort(compareFeatures);
    const version = buildVersionConflict(technologyId, evidence);
    if (version.conflict) {
      diagnostics.add('VERSION_CONFLICT');
      versionConflicts.push(version.conflict);
    }

    const isConflicted = conflictedIds.has(technologyId);
    const confidence = isConflicted ? Math.min(59, candidate.confidence) : candidate.confidence;
    const rules = [...accumulator.rules.values()].sort(compareRule);
    for (const rule of rules) usedRules.set(rule.id, rule);
    for (const feature of evidence) includedFeatures.set(feature.id, feature);
    detections.push({
      technology: accumulator.technology,
      confidence,
      confidenceLevel: confidenceLevel(confidence),
      status: isConflicted ? 'conflicted' : 'observed',
      detectedAt: context.detectedAt,
      ruleIds: rules.map((rule) => rule.id),
      evidenceIds: evidence.map((feature) => feature.id),
      ...(version.value ? { version: version.value } : {}),
      explanation: buildExplanation(accumulator, isConflicted),
    });
  }

  const sortedDetections = detections.sort(
    (left, right) =>
      compareText(left.technology.category, right.technology.category) ||
      compareText(left.technology.id, right.technology.id),
  );
  const matchedIds = new Set(sortedDetections.flatMap((detection) => detection.evidenceIds));
  const report = {
    schemaVersion: CONTRACT_SCHEMA_VERSION,
    catalogVersion: context.catalogVersion,
    scoringVersion: SCORING_VERSION,
    ruleRevisions: [...usedRules.values()]
      .sort(compareRule)
      .map(({ id, revision }) => ({ id, revision })),
    snapshot: {
      ...snapshot,
      features: [...includedFeatures.values()]
        .filter((feature) => matchedIds.has(feature.id))
        .sort(compareFeatures),
    },
    durationMs: context.durationMs,
    status: Object.values(snapshot.sources).some(
      (status) => status === 'failed' || status === 'truncated',
    )
      ? 'partial'
      : 'complete',
    detections: sortedDetections,
    diagnostics: [...diagnostics].sort(compareText).slice(0, 100),
    ...(versionConflicts.length
      ? {
          versionConflicts: versionConflicts.sort((a, b) =>
            compareText(a.technologyId, b.technologyId),
          ),
        }
      : {}),
    ...(technologyConflicts.length ? { technologyConflicts } : {}),
  };

  const validated = ScanReportSchema.safeParse(report);
  if (!validated.success) throw new Error('Detection engine produced an invalid report');
  return validated.data;
}

export const detectionEngine: DetectionEngine = { detect };
export { detect };
export type {
  DetectionContext,
  DetectionEngine,
  DetectionRule,
  EvidenceFeature,
  EvidenceSnapshot,
  ScanReport,
} from '@stack-o-scope/shared';
