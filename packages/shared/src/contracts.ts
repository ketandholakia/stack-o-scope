/** Shared contracts for the browser pipeline and later matching/storage phases. */
import { z } from 'zod';

export const CONTRACT_SCHEMA_VERSION = 1 as const;
export const PROTOCOL_VERSION = 1 as const;
export const SCORING_VERSION = 1 as const;
export const MAX_EVIDENCE_FEATURES = 2000;
export const MAX_EVIDENCE_BYTES = 256 * 1024;
export const MAX_SESSION_JOBS = 5;

const Id = z
  .string()
  .min(1)
  .max(80)
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);
const Timestamp = z.iso.datetime();
const Version = z
  .string()
  .max(40)
  .regex(/^\d{1,8}(?:\.\d{1,8}){0,3}$/);
const SafeKey = z
  .string()
  .min(1)
  .max(80)
  .regex(/^[a-zA-Z0-9_.:/@-]+$/)
  .refine(
    (value) =>
      !value
        .split(/[.:/@-]/)
        .some((part) => ['__proto__', 'prototype', 'constructor'].includes(part)),
    'Reserved key',
  );
// A syntax limit, not a redactor. Only the reviewed normalizer may emit tokens.
const Token = z
  .string()
  .min(1)
  .max(160)
  .regex(/^[a-zA-Z0-9_.:/@+ -]+$/);
const Origin = z
  .string()
  .max(300)
  .refine((value) => {
    const match =
      /^(https?):\/\/((?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)(?:\.(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?))*|\[[0-9a-f:.]+\])(?::([0-9]{1,5}))?$/.exec(
        value,
      );
    if (!match) return false;
    const [, protocol, , portText] = match;
    if (portText === undefined) return true;
    const port = Number(portText);
    return (
      port > 0 &&
      port <= 65_535 &&
      !(protocol === 'http' && port === 80) &&
      !(protocol === 'https' && port === 443)
    );
  }, 'Expected canonical HTTP(S) origin without path, credentials, query or fragment');

export const CategorySchema = z.enum([
  'frontend',
  'javascript',
  'css',
  'cms',
  'backend',
  'ecommerce',
  'analytics',
  'hosting',
  'web-server',
  'security',
]);
export const SourceSchema = z.enum([
  'dom',
  'js-global',
  'script-url',
  'meta',
  'html-marker',
  'header',
  'cookie-name',
  'resource-url',
  'css',
]);
export const FEATURE_KEY_COMPATIBILITY: Readonly<
  Record<z.infer<typeof SourceSchema>, readonly string[]>
> = {
  dom: ['marker'],
  'js-global': ['descriptor'],
  'script-url': ['asset'],
  meta: ['generator'],
  'html-marker': ['marker'],
  header: [],
  'cookie-name': ['name'],
  'resource-url': ['asset'],
  css: ['marker'],
};
function addFeatureKeyIssue(source: string, key: string, ctx: z.RefinementCtx) {
  if (!FEATURE_KEY_COMPATIBILITY[source as keyof typeof FEATURE_KEY_COMPATIBILITY]?.includes(key)) {
    ctx.addIssue({ code: 'custom', path: ['key'], message: 'Unsupported key for feature source' });
  }
}
/** Authoritative evidence-source list; derive source counts from this, never hardcode them. */
export const EVIDENCE_SOURCES = SourceSchema.options;
export const SourceStatusSchema = z.enum(['available', 'unavailable', 'truncated', 'failed']);
export const SourcesSchema = z.strictObject({
  dom: SourceStatusSchema,
  'js-global': SourceStatusSchema,
  'script-url': SourceStatusSchema,
  meta: SourceStatusSchema,
  'html-marker': SourceStatusSchema,
  header: SourceStatusSchema,
  'cookie-name': SourceStatusSchema,
  'resource-url': SourceStatusSchema,
  css: SourceStatusSchema,
});
export const TechnologySchema = z.strictObject({
  id: Id,
  name: z.string().trim().min(1).max(80),
  category: CategorySchema,
});
export const EvidenceFeatureSchema = z
  .strictObject({
    id: Id,
    source: SourceSchema,
    key: SafeKey,
    value: Token,
    observedAt: Timestamp,
    version: Version.optional(),
  })
  .superRefine((feature, ctx) => addFeatureKeyIssue(feature.source, feature.key, ctx));

export const CollectedFeatureSchema = z
  .strictObject({
    source: SourceSchema,
    key: SafeKey,
    value: Token,
    version: Version.optional(),
  })
  .superRefine((feature, ctx) => addFeatureKeyIssue(feature.source, feature.key, ctx));
export const CollectorPayloadSchema = z
  .strictObject({
    sources: SourcesSchema,
    features: z.array(CollectedFeatureSchema).max(MAX_EVIDENCE_FEATURES),
  })
  .superRefine((payload, ctx) => {
    for (const feature of payload.features) {
      if (['unavailable', 'failed'].includes(payload.sources[feature.source])) {
        ctx.addIssue({ code: 'custom', message: 'Feature returned from inaccessible source' });
      }
    }
  });

const unique = (values: readonly string[]) => new Set(values).size === values.length;
const EvidenceIds = z
  .array(Id)
  .min(1)
  .max(MAX_EVIDENCE_FEATURES)
  .refine(unique, 'Duplicate evidence IDs');
const RuleIds = z.array(Id).min(1).max(500).refine(unique, 'Duplicate rule IDs');

export const EvidenceSnapshotSchema = z
  .strictObject({
    schemaVersion: z.literal(CONTRACT_SCHEMA_VERSION),
    scanId: Id,
    origin: Origin,
    capturedAt: Timestamp,
    sources: SourcesSchema,
    features: z.array(EvidenceFeatureSchema).max(MAX_EVIDENCE_FEATURES),
  })
  .superRefine((snapshot, ctx) => {
    if (!unique(snapshot.features.map((feature) => feature.id))) {
      ctx.addIssue({ code: 'custom', message: 'Duplicate feature IDs' });
    }
    for (const feature of snapshot.features) {
      if (['unavailable', 'failed'].includes(snapshot.sources[feature.source])) {
        ctx.addIssue({ code: 'custom', message: 'Feature from inaccessible source' });
      }
    }
  });

export const EvidenceCollectionSchema = z
  .strictObject({
    schemaVersion: z.literal(CONTRACT_SCHEMA_VERSION),
    snapshot: EvidenceSnapshotSchema,
    durationMs: z.number().int().min(0).max(5000),
    status: z.enum(['complete', 'partial']),
    diagnostics: z.array(z.enum(['SOURCE_FAILED', 'SOURCE_TRUNCATED'])).max(9),
  })
  .superRefine((collection, ctx) => {
    const expectedDiagnostics = new Set(
      Object.values(collection.snapshot.sources).flatMap((status) =>
        status === 'failed'
          ? ['SOURCE_FAILED' as const]
          : status === 'truncated'
            ? ['SOURCE_TRUNCATED' as const]
            : [],
      ),
    );
    const incompleteSource = expectedDiagnostics.size > 0;
    if (collection.status === 'complete' && incompleteSource) {
      ctx.addIssue({
        code: 'custom',
        message: 'Failed or truncated sources require a partial collection',
      });
    }
    if (collection.status === 'partial' && !incompleteSource) {
      ctx.addIssue({
        code: 'custom',
        message: 'Partial collection requires a failed or truncated source',
      });
    }
    if (
      new Set(collection.diagnostics).size !== collection.diagnostics.length ||
      collection.diagnostics.length !== expectedDiagnostics.size ||
      collection.diagnostics.some((diagnostic) => !expectedDiagnostics.has(diagnostic))
    ) {
      ctx.addIssue({
        code: 'custom',
        message: 'Collection diagnostics disagree with source statuses',
      });
    }
  });

const PredicateBase = z.strictObject({
  source: SourceSchema,
  key: SafeKey,
  caseSensitive: z.boolean(),
});
export const PredicateSchema = z
  .discriminatedUnion('operator', [
    PredicateBase.extend({ operator: z.literal('exists') }),
    PredicateBase.extend({
      operator: z.enum(['equals', 'includes', 'startsWith', 'endsWith']),
      value: Token,
    }),
  ])
  .superRefine((predicate, ctx) => addFeatureKeyIssue(predicate.source, predicate.key, ctx));
// Each variant includes all fields so unknown keys remain rejected.
const ConditionFields = {
  id: Id,
  strength: z.enum(['weak', 'specific']),
  weight: z.number().int().min(1).max(75),
};
const WeightedPredicate = z
  .discriminatedUnion('operator', [
    PredicateBase.extend({ ...ConditionFields, operator: z.literal('exists') }),
    PredicateBase.extend({
      ...ConditionFields,
      operator: z.enum(['equals', 'includes', 'startsWith', 'endsWith']),
      value: Token,
    }),
  ])
  .superRefine((condition, ctx) => {
    addFeatureKeyIssue(condition.source, condition.key, ctx);
    if (condition.strength === 'weak' && condition.weight > 20) {
      ctx.addIssue({ code: 'custom', message: 'Weak signals cannot weigh more than 20' });
    }
  });

export const DetectionRuleSchema = z
  .strictObject({
    schemaVersion: z.literal(CONTRACT_SCHEMA_VERSION),
    id: Id,
    revision: z.number().int().min(1).max(1_000_000),
    enabled: z.boolean(),
    technology: TechnologySchema,
    require: z.enum(['any', 'all']),
    conditions: z.array(WeightedPredicate).min(1).max(16),
    exclude: z.array(PredicateSchema).max(16),
    conflictsWith: z.array(Id).max(32).refine(unique, 'Duplicate conflict IDs'),
  })
  .superRefine((rule, ctx) => {
    if (!unique(rule.conditions.map((condition) => condition.id))) {
      ctx.addIssue({ code: 'custom', message: 'Duplicate condition IDs' });
    }
    if (rule.conflictsWith.includes(rule.technology.id)) {
      ctx.addIssue({ code: 'custom', message: 'Technology cannot conflict with itself' });
    }
  });

type ParsedDetectionRule = z.infer<typeof DetectionRuleSchema>;

function validateRuleCollection(
  rules: readonly ParsedDetectionRule[],
  ctx: z.RefinementCtx,
  requireKnownConflicts: boolean,
) {
  const ruleIds = new Set<string>();
  const technologies = new Map<string, ParsedDetectionRule['technology']>();
  for (const [index, rule] of rules.entries()) {
    if (ruleIds.has(rule.id)) {
      ctx.addIssue({ code: 'custom', path: ['rules', index, 'id'], message: 'Duplicate rule ID' });
    }
    ruleIds.add(rule.id);

    const knownTechnology = technologies.get(rule.technology.id);
    if (
      knownTechnology &&
      (knownTechnology.name !== rule.technology.name ||
        knownTechnology.category !== rule.technology.category)
    ) {
      ctx.addIssue({
        code: 'custom',
        path: ['rules', index, 'technology'],
        message: 'Technology metadata disagrees for the same technology ID',
      });
    } else {
      technologies.set(rule.technology.id, rule.technology);
    }
  }

  if (requireKnownConflicts) {
    for (const [index, rule] of rules.entries()) {
      for (const [conflictIndex, technologyId] of rule.conflictsWith.entries()) {
        if (!technologies.has(technologyId)) {
          ctx.addIssue({
            code: 'custom',
            path: ['rules', index, 'conflictsWith', conflictIndex],
            message: 'Conflict references an unknown technology',
          });
        }
      }
    }
  }
}

const ConfidenceLevel = z.enum(['low', 'medium', 'high']);
/** Correlation families per docs/DETECTION_RULES.md scoring contract. */
export const ScoringFamilySchema = z.enum([
  'assets',
  'markup',
  'meta',
  'js-global',
  'cookie-name',
  'header',
]);
export const SOURCE_FAMILIES: Readonly<Record<EvidenceSource, ScoringFamily>> = Object.freeze({
  'script-url': 'assets',
  'resource-url': 'assets',
  dom: 'markup',
  css: 'markup',
  'html-marker': 'markup',
  meta: 'meta',
  'js-global': 'js-global',
  'cookie-name': 'cookie-name',
  header: 'header',
});
/** Confidence-cap reasons; values mirror the three numeric caps in the scoring contract. */
export const ScoringCapSchema = z.enum([
  'NO_SPECIFIC_SIGNAL_CAP_29',
  'SINGLE_SPECIFIC_FAMILY_CAP_84',
  'CONFLICT_CAP_59',
]);
/**
 * Descriptive breakdown of an unchanged score: which correlation family contributed which
 * maximum (with its winning rule/condition), and which caps applied. Optional so stored
 * reports from earlier revisions remain valid; the engine emits it deterministically.
 */
export const DetectionExplanationSchema = z.strictObject({
  families: z
    .array(
      z.strictObject({
        family: ScoringFamilySchema,
        weight: z.number().int().min(1).max(75),
        ruleId: Id,
        conditionId: Id,
        strength: z.enum(['weak', 'specific']),
      }),
    )
    .max(6),
  caps: z.array(ScoringCapSchema).max(3),
});
export const DetectionSchema = z
  .strictObject({
    technology: TechnologySchema,
    confidence: z.number().int().min(30).max(100),
    confidenceLevel: ConfidenceLevel,
    status: z.enum(['observed', 'inferred', 'conflicted']),
    detectedAt: Timestamp,
    ruleIds: RuleIds,
    evidenceIds: EvidenceIds,
    version: z.strictObject({ value: Version, evidenceIds: EvidenceIds }).optional(),
    explanation: DetectionExplanationSchema.optional(),
  })
  .superRefine((finding, ctx) => {
    const expected =
      finding.confidence >= 85 ? 'high' : finding.confidence >= 60 ? 'medium' : 'low';
    if (finding.confidenceLevel !== expected) {
      ctx.addIssue({ code: 'custom', message: 'Score and confidence level disagree' });
    }
    if (finding.status === 'conflicted' && finding.confidence > 59) {
      ctx.addIssue({ code: 'custom', message: 'Conflicted score must be capped at 59' });
    }
    if (finding.version?.evidenceIds.some((id) => !finding.evidenceIds.includes(id))) {
      ctx.addIssue({ code: 'custom', message: 'Version requires supporting finding evidence' });
    }
  });

export const VersionConflictSchema = z
  .strictObject({
    technologyId: Id,
    candidateCount: z.number().int().min(2).max(MAX_EVIDENCE_FEATURES),
    overflow: z.boolean(),
    candidates: z
      .array(z.strictObject({ value: Version, evidenceIds: EvidenceIds }))
      .min(2)
      .max(16),
  })
  .superRefine((conflict, ctx) => {
    if (!unique(conflict.candidates.map((candidate) => candidate.value))) {
      ctx.addIssue({ code: 'custom', message: 'Version conflict candidates must be distinct' });
    }
    if (
      conflict.candidates.length > conflict.candidateCount ||
      conflict.overflow !== conflict.candidates.length < conflict.candidateCount
    ) {
      ctx.addIssue({
        code: 'custom',
        message: 'Version conflict overflow metadata is inconsistent',
      });
    }
  });

export const TechnologyConflictSchema = z
  .strictObject({ technologyIds: z.array(Id).min(2).max(16) })
  .superRefine((conflict, ctx) => {
    if (
      !unique(conflict.technologyIds) ||
      [...conflict.technologyIds].sort().join('\0') !== conflict.technologyIds.join('\0')
    ) {
      ctx.addIssue({
        code: 'custom',
        message: 'Technology conflict IDs must be unique and sorted',
      });
    }
  });

export const ScanReportSchema = z
  .strictObject({
    schemaVersion: z.literal(CONTRACT_SCHEMA_VERSION),
    catalogVersion: z.string().min(1).max(40),
    scoringVersion: z.literal(SCORING_VERSION),
    ruleRevisions: z.array(z.strictObject({ id: Id, revision: z.number().int().min(1) })).max(500),
    snapshot: EvidenceSnapshotSchema,
    durationMs: z.number().int().min(0).max(5000),
    status: z.enum(['complete', 'partial']),
    detections: z.array(DetectionSchema).max(500),
    versionConflicts: z.array(VersionConflictSchema).max(500).optional(),
    technologyConflicts: z.array(TechnologyConflictSchema).max(16_000).optional(),
    diagnostics: z
      .array(
        z.enum([
          'SOURCE_FAILED',
          'SOURCE_TRUNCATED',
          'VERSION_CONFLICT',
          'TECHNOLOGY_CONFLICT',
          'INSUFFICIENT_EVIDENCE',
          'EXCLUSION_UNAVAILABLE',
        ]),
      )
      .max(100),
  })
  .superRefine((report, ctx) => {
    if (!unique(report.detections.map((finding) => finding.technology.id))) {
      ctx.addIssue({ code: 'custom', message: 'Duplicate technology findings' });
    }
    if (
      report.status === 'complete' &&
      Object.values(report.snapshot.sources).some((status) =>
        ['failed', 'truncated'].includes(status),
      )
    ) {
      ctx.addIssue({ code: 'custom', message: 'Incomplete sources require partial report' });
    }
    const features = new Map(report.snapshot.features.map((feature) => [feature.id, feature]));
    const rules = new Set(report.ruleRevisions.map((rule) => rule.id));
    if (rules.size !== report.ruleRevisions.length) {
      ctx.addIssue({ code: 'custom', message: 'Duplicate rule revision IDs' });
    }
    const citedEvidence = new Set(report.detections.flatMap((finding) => finding.evidenceIds));
    if (report.snapshot.features.some((feature) => !citedEvidence.has(feature.id))) {
      ctx.addIssue({ code: 'custom', message: 'Report must contain matched evidence only' });
    }
    for (const finding of report.detections) {
      if (finding.ruleIds.some((id) => !rules.has(id))) {
        ctx.addIssue({ code: 'custom', message: 'Finding references missing rule revision' });
      }
      if (finding.evidenceIds.some((id) => !features.has(id))) {
        ctx.addIssue({ code: 'custom', message: 'Finding references missing evidence' });
      }
      if (
        finding.version?.evidenceIds.some(
          (id) => features.get(id)?.version !== finding.version?.value,
        )
      ) {
        ctx.addIssue({ code: 'custom', message: 'Version does not match cited evidence' });
      }
    }
    for (const conflict of report.versionConflicts ?? []) {
      const finding = report.detections.find(
        (entry) => entry.technology.id === conflict.technologyId,
      );
      if (!finding || !report.diagnostics.includes('VERSION_CONFLICT')) {
        ctx.addIssue({
          code: 'custom',
          message: 'Version conflict requires a reported detection and diagnostic',
        });
      }
      for (const candidate of conflict.candidates) {
        if (candidate.evidenceIds.some((id) => features.get(id)?.version !== candidate.value)) {
          ctx.addIssue({
            code: 'custom',
            message: 'Version conflict candidate does not match evidence',
          });
        }
      }
    }
    for (const conflict of report.technologyConflicts ?? []) {
      if (!report.diagnostics.includes('TECHNOLOGY_CONFLICT')) {
        ctx.addIssue({ code: 'custom', message: 'Technology conflict requires a diagnostic' });
      }
      if (
        conflict.technologyIds.some(
          (id) =>
            !report.detections.some(
              (finding) => finding.technology.id === id && finding.status === 'conflicted',
            ),
        )
      ) {
        ctx.addIssue({
          code: 'custom',
          message: 'Technology conflict requires conflicted findings',
        });
      }
    }
  });

export const SettingsSchema = z.strictObject({
  schemaVersion: z.literal(CONTRACT_SCHEMA_VERSION),
  theme: z.enum(['system', 'light', 'dark']),
  historyEnabled: z.boolean(),
  retentionDays: z.number().int().min(1).max(365),
  maxScans: z.number().int().min(1).max(500),
});
/** History defaults off; retention bounds match SettingsSchema (30 days / 500 scans). */
export const DEFAULT_SETTINGS: Settings = Object.freeze({
  schemaVersion: CONTRACT_SCHEMA_VERSION,
  theme: 'system',
  historyEnabled: false,
  retentionDays: 30,
  maxScans: 500,
});
export const MAX_HISTORY_LIST = 50;
// Custom-rule import bounds (docs/DETECTION_RULES.md "Import controls").
export const MAX_IMPORT_BYTES = 256 * 1024;
export const MAX_RULE_BYTES = 8 * 1024;
export const MAX_IMPORT_JSON_DEPTH = 32;

const RequestBase = z.strictObject({ protocolVersion: z.literal(PROTOCOL_VERSION), requestId: Id });
export const SettingsPatchSchema = SettingsSchema.omit({ schemaVersion: true }).partial();
export type SettingsPatch = z.infer<typeof SettingsPatchSchema>;
export const RequestSchema = z.discriminatedUnion('type', [
  RequestBase.extend({ type: z.literal('scan.start') }),
  RequestBase.extend({ type: z.literal('scan.get'), scanId: Id }),
  RequestBase.extend({ type: z.literal('report.latest'), tabId: z.number().int().min(0) }),
  RequestBase.extend({
    type: z.literal('history.list'),
    hostname: z.string().max(255).optional(),
    technologyId: Id.optional(),
    limit: z.number().int().min(1).max(MAX_HISTORY_LIST),
  }),
  RequestBase.extend({ type: z.literal('history.get'), scanId: Id }),
  RequestBase.extend({ type: z.literal('history.delete'), scanId: Id }),
  RequestBase.extend({ type: z.literal('history.clear') }),
  RequestBase.extend({ type: z.literal('history.resetAll') }),
  RequestBase.extend({ type: z.literal('settings.get') }),
  RequestBase.extend({ type: z.literal('settings.update'), patch: SettingsPatchSchema }),
  // Custom-rule lifecycle (F09). Envelope/rule text bounds mirror the byte limits enforced
  // by parseRuleImportEnvelope; the schema caps are a first-pass sanity limit in chars.
  RequestBase.extend({
    type: z.literal('customRule.preview'),
    envelopeText: z.string().min(1).max(MAX_IMPORT_BYTES),
  }),
  RequestBase.extend({
    type: z.literal('customRule.import'),
    envelopeText: z.string().min(1).max(MAX_IMPORT_BYTES),
  }),
  RequestBase.extend({ type: z.literal('customRule.list') }),
  RequestBase.extend({
    type: z.literal('customRule.setEnabled'),
    ruleId: Id,
    enabled: z.boolean(),
  }),
  RequestBase.extend({
    type: z.literal('customRule.save'),
    ruleId: Id,
    ruleText: z.string().min(1).max(MAX_RULE_BYTES),
  }),
  RequestBase.extend({ type: z.literal('customRule.delete'), ruleId: Id }),
  RequestBase.extend({
    type: z.literal('customRule.export'),
    ruleIds: z.array(Id).min(1).max(100),
  }),
]);
export const ErrorCodeSchema = z.enum([
  'UNSUPPORTED_URL',
  'RESTRICTED_PAGE',
  'ACCESS_REQUIRED',
  'NAVIGATED',
  'COLLECTOR_TIMEOUT',
  'INTERRUPTED',
  'VALIDATION_FAILED',
  'STORAGE_UNAVAILABLE',
  'INTERNAL_ERROR',
]);
const ResultSchema = z
  .discriminatedUnion('state', [
    z.strictObject({ state: z.literal('accepted'), scanId: Id }),
    z.strictObject({ state: z.enum(['queued', 'running']), scanId: Id }),
    z.strictObject({
      state: z.literal('collected'),
      scanId: Id,
      collection: EvidenceCollectionSchema,
      storageWarning: z.boolean(),
    }),
    z.strictObject({
      state: z.literal('completed'),
      scanId: Id,
      report: ScanReportSchema,
      storageWarning: z.boolean().optional(),
    }),
    z.strictObject({
      state: z.enum(['failed', 'interrupted', 'superseded']),
      scanId: Id,
      code: ErrorCodeSchema,
    }),
    z.strictObject({ state: z.literal('empty') }),
    z.strictObject({
      state: z.literal('history'),
      reports: z.array(ScanReportSchema).max(MAX_HISTORY_LIST),
    }),
    z.strictObject({ state: z.literal('archived'), scanId: Id, report: ScanReportSchema }),
    z.strictObject({ state: z.literal('settings'), settings: SettingsSchema }),
    z.strictObject({ state: z.literal('deleted'), scanId: Id }),
    z.strictObject({ state: z.literal('cleared'), scope: z.enum(['history', 'all']) }),
    // Custom-rule lifecycle results (F09). Rule JSON bodies are never listed, only metadata.
    z.strictObject({
      state: z.literal('custom-rule-preview'),
      rules: z.array(DetectionRuleSchema).max(100),
      collisions: z
        .array(
          z.strictObject({
            ruleId: Id,
            kind: z.enum(['builtin-rule-id', 'technology-mismatch', 'duplicate-id']),
          }),
        )
        .max(200),
    }),
    z.strictObject({
      state: z.literal('custom-rules'),
      rules: z
        .array(
          z.strictObject({
            id: Id,
            technologyId: Id,
            name: z.string().min(1).max(80),
            enabled: z.boolean(),
            revision: z.number().int().min(1),
            updatedAt: Timestamp,
            sizeBytes: z.number().int().min(0).max(MAX_RULE_BYTES),
          }),
        )
        .max(200),
    }),
    z.strictObject({
      state: z.literal('custom-rule-imported'),
      imported: z.number().int().min(1).max(100),
    }),
    z.strictObject({
      state: z.literal('custom-rule-updated'),
      ruleId: Id,
      enabled: z.boolean(),
    }),
    z.strictObject({
      state: z.literal('custom-rule-saved'),
      ruleId: Id,
      revision: z.number().int().min(1),
    }),
    z.strictObject({ state: z.literal('custom-rule-deleted'), ruleId: Id }),
    z.strictObject({
      state: z.literal('custom-rule-export'),
      envelopeText: z.string().min(1).max(MAX_IMPORT_BYTES),
    }),
  ])
  .superRefine((result, ctx) => {
    if (result.state === 'completed' && result.scanId !== result.report.snapshot.scanId) {
      ctx.addIssue({ code: 'custom', message: 'Result and report scan IDs disagree' });
    }
    if (result.state === 'collected' && result.scanId !== result.collection.snapshot.scanId) {
      ctx.addIssue({ code: 'custom', message: 'Collection and result scan IDs disagree' });
    }
    if (result.state === 'archived' && result.scanId !== result.report.snapshot.scanId) {
      ctx.addIssue({ code: 'custom', message: 'Archived result and report scan IDs disagree' });
    }
  });

export const ScanJobSchema = z
  .strictObject({
    scanId: Id,
    tabId: z.number().int().min(0),
    origin: Origin.optional(),
    documentId: z.string().min(1).max(200).optional(),
    requestedAt: Timestamp,
    updatedAt: Timestamp,
    state: z.enum([
      'queued',
      'running',
      'collected',
      'completed',
      'failed',
      'interrupted',
      'superseded',
    ]),
    code: ErrorCodeSchema.optional(),
    collection: EvidenceCollectionSchema.optional(),
    report: ScanReportSchema.optional(),
    storageWarning: z.boolean(),
  })
  .superRefine((job, ctx) => {
    if (
      job.state === 'collected' &&
      (!job.collection || !job.origin || !job.documentId || job.code)
    ) {
      ctx.addIssue({
        code: 'custom',
        message: 'Collected job is missing its validated result or identity',
      });
    }
    if (job.state === 'collected' && job.collection?.snapshot.scanId !== job.scanId) {
      ctx.addIssue({ code: 'custom', message: 'Collection and session job scan IDs disagree' });
    }
    if (
      job.state === 'completed' &&
      (!job.report ||
        !job.origin ||
        !job.documentId ||
        job.code ||
        job.report.snapshot.scanId !== job.scanId)
    ) {
      ctx.addIssue({
        code: 'custom',
        message: 'Completed job requires validated report and identity',
      });
    }
    if (job.state === 'failed' && !job.code) {
      ctx.addIssue({ code: 'custom', message: 'Failed job requires a safe error code' });
    }
    if (job.state === 'interrupted' && job.code !== 'INTERRUPTED') {
      ctx.addIssue({ code: 'custom', message: 'Interrupted job requires the INTERRUPTED code' });
    }
    if (job.state !== 'collected' && job.collection) {
      ctx.addIssue({ code: 'custom', message: 'Only collected jobs may contain evidence' });
    }
    if (job.state !== 'completed' && job.report) {
      ctx.addIssue({ code: 'custom', message: 'Only completed jobs may contain a report' });
    }
  });

export const ScanSessionSchema = z
  .strictObject({
    schemaVersion: z.literal(CONTRACT_SCHEMA_VERSION),
    jobs: z.array(ScanJobSchema).max(MAX_SESSION_JOBS),
  })
  .superRefine((session, ctx) => {
    if (!unique(session.jobs.map((job) => job.scanId))) {
      ctx.addIssue({ code: 'custom', message: 'Duplicate session scan IDs' });
    }
  });
export const ResponseSchema = z.discriminatedUnion('ok', [
  z.strictObject({
    protocolVersion: z.literal(PROTOCOL_VERSION),
    requestId: Id,
    ok: z.literal(true),
    result: ResultSchema,
  }),
  z.strictObject({
    protocolVersion: z.literal(PROTOCOL_VERSION),
    requestId: Id,
    ok: z.literal(false),
    code: ErrorCodeSchema,
  }),
]);
export const RuleImportSchema = z
  .strictObject({
    schemaVersion: z.literal(CONTRACT_SCHEMA_VERSION),
    rules: z.array(DetectionRuleSchema).min(1).max(100),
  })
  .superRefine((envelope, ctx) => {
    validateRuleCollection(envelope.rules, ctx, false);
  });

export const RuleRegistrySchema = z
  .strictObject({
    schemaVersion: z.literal(CONTRACT_SCHEMA_VERSION),
    catalogVersion: z.string().min(1).max(40),
    rules: z.array(DetectionRuleSchema).max(500),
  })
  .superRefine((registry, ctx) => validateRuleCollection(registry.rules, ctx, true));

export interface ExtensionUiMessageSender {
  readonly id?: unknown;
  readonly url?: unknown;
}

/** Only the exact bundled popup and side-panel documents may send privileged UI RPC. */
export function isAuthorizedExtensionUiSender(
  sender: ExtensionUiMessageSender,
  expectedExtensionId: string,
): boolean {
  if (!/^[a-p]{32}$/.test(expectedExtensionId) || sender.id !== expectedExtensionId) return false;
  return (
    sender.url === `chrome-extension://${expectedExtensionId}/popup.html` ||
    sender.url === `chrome-extension://${expectedExtensionId}/sidepanel.html`
  );
}

export type Technology = z.infer<typeof TechnologySchema>;
export type EvidenceFeature = z.infer<typeof EvidenceFeatureSchema>;
export type EvidenceSource = z.infer<typeof SourceSchema>;
export type EvidenceSourceStatus = z.infer<typeof SourceStatusSchema>;
export type CollectedFeature = z.infer<typeof CollectedFeatureSchema>;
export type CollectorPayload = z.infer<typeof CollectorPayloadSchema>;
export type EvidenceSnapshot = z.infer<typeof EvidenceSnapshotSchema>;
export type DetectionRule = z.infer<typeof DetectionRuleSchema>;
export type Detection = z.infer<typeof DetectionSchema>;
export type ScoringFamily = z.infer<typeof ScoringFamilySchema>;
export type ScoringCap = z.infer<typeof ScoringCapSchema>;
export type DetectionExplanation = z.infer<typeof DetectionExplanationSchema>;
export type ScanReport = z.infer<typeof ScanReportSchema>;
export type EvidenceCollection = z.infer<typeof EvidenceCollectionSchema>;
export type Request = z.infer<typeof RequestSchema>;
export type Response = z.infer<typeof ResponseSchema>;
export type Settings = z.infer<typeof SettingsSchema>;
export type RuleRegistry = z.infer<typeof RuleRegistrySchema>;
export type RuleImport = z.infer<typeof RuleImportSchema>;
export type ScanJob = z.infer<typeof ScanJobSchema>;
export type ScanSession = z.infer<typeof ScanSessionSchema>;
export type ScanErrorCode = z.infer<typeof ErrorCodeSchema>;
