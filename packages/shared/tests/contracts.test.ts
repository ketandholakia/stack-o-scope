import assert from 'node:assert/strict';
import { test } from 'vitest';
import {
  CONTRACT_SCHEMA_VERSION,
  DetectionRuleSchema,
  DetectionSchema,
  EVIDENCE_SOURCES,
  EvidenceSnapshotSchema,
  isAuthorizedExtensionUiSender,
  PredicateSchema,
  PROTOCOL_VERSION,
  RequestSchema,
  ResponseSchema,
  RuleImportSchema,
  RuleRegistrySchema,
  ScanReportSchema,
  ScanJobSchema,
  SettingsSchema,
} from '../src/index.js';
import type { DetectionRule, EvidenceSnapshot, ScanReport } from '../src/index.js';

const time = '2026-11-04T00:00:00.000Z';
const technology = { id: 'wordpress', name: 'WordPress', category: 'cms' } as const;
const rule: DetectionRule = {
  schemaVersion: 1,
  id: 'wordpress-generator',
  revision: 1,
  enabled: true,
  technology,
  require: 'all',
  conditions: [
    {
      id: 'generator',
      source: 'meta',
      key: 'generator',
      operator: 'equals',
      value: 'wordpress',
      caseSensitive: false,
      strength: 'specific',
      weight: 60,
    },
  ],
  exclude: [],
  conflictsWith: [],
};
const snapshot: EvidenceSnapshot = {
  schemaVersion: 1,
  scanId: 'scan-one',
  origin: 'https://example.test',
  capturedAt: time,
  sources: {
    dom: 'available',
    'js-global': 'unavailable',
    'script-url': 'available',
    meta: 'available',
    'html-marker': 'available',
    header: 'unavailable',
    'cookie-name': 'unavailable',
    'resource-url': 'available',
    css: 'available',
  },
  features: [
    {
      id: 'feature-one',
      source: 'meta',
      key: 'generator',
      value: 'wordpress',
      version: '6.7',
      observedAt: time,
    },
  ],
};
const report: ScanReport = {
  schemaVersion: 1,
  catalogVersion: 'draft-1',
  scoringVersion: 1,
  ruleRevisions: [{ id: rule.id, revision: 1 }],
  snapshot,
  durationMs: 20,
  status: 'complete',
  diagnostics: [],
  detections: [
    {
      technology,
      confidence: 60,
      confidenceLevel: 'medium',
      status: 'observed',
      detectedAt: time,
      ruleIds: [rule.id],
      evidenceIds: ['feature-one'],
      version: { value: '6.7', evidenceIds: ['feature-one'] },
    },
  ],
};
const finding = report.detections[0]!;

test('valid draft rule, snapshot and report round-trip', () => {
  assert.deepEqual(DetectionRuleSchema.parse(rule), rule);
  assert.deepEqual(EvidenceSnapshotSchema.parse(snapshot), snapshot);
  assert.deepEqual(ScanReportSchema.parse(JSON.parse(JSON.stringify(report))), report);
});

test('empty report is valid without fabricated findings', () => {
  assert.equal(
    ScanReportSchema.safeParse({
      ...report,
      ruleRevisions: [],
      detections: [],
      snapshot: { ...snapshot, features: [] },
    }).success,
    true,
  );
});

test('completed results require a matching validated report; completed jobs retain only reports', () => {
  assert.equal(
    ResponseSchema.safeParse({
      protocolVersion: PROTOCOL_VERSION,
      requestId: 'req-one',
      ok: true,
      result: { state: 'completed', scanId: 'scan-one', report, storageWarning: false },
    }).success,
    true,
  );
  const job = {
    scanId: 'scan-one',
    tabId: 1,
    origin: snapshot.origin,
    documentId: 'doc-one',
    requestedAt: time,
    updatedAt: time,
    state: 'completed',
    report,
    storageWarning: false,
  };
  assert.equal(ScanJobSchema.safeParse(job).success, true);
  assert.equal(ScanJobSchema.safeParse({ ...job, report: undefined }).success, false);
  assert.equal(ScanJobSchema.safeParse({ ...job, collection: { snapshot } }).success, false);
  assert.equal(
    ScanJobSchema.safeParse({
      ...job,
      report: { ...report, snapshot: { ...snapshot, scanId: 'scan-other' } },
    }).success,
    false,
  );
});

test('insufficient evidence cannot be a detection', () => {
  assert.equal(DetectionSchema.safeParse({ ...finding, confidence: 29 }).success, false);
});

test('confidence thresholds and labels agree at each boundary', () => {
  for (const [score, level] of [
    [30, 'low'],
    [59, 'low'],
    [60, 'medium'],
    [84, 'medium'],
    [85, 'high'],
    [100, 'high'],
  ] as const) {
    assert.equal(
      DetectionSchema.safeParse({ ...finding, confidence: score, confidenceLevel: level }).success,
      true,
    );
    assert.equal(
      DetectionSchema.safeParse({
        ...finding,
        confidence: score,
        confidenceLevel: level === 'low' ? 'high' : 'low',
      }).success,
      false,
    );
  }
});

test('conflicted findings cannot retain a medium or high score', () => {
  assert.equal(DetectionSchema.safeParse({ ...finding, status: 'conflicted' }).success, false);
  assert.equal(
    DetectionSchema.safeParse({
      ...finding,
      status: 'conflicted',
      confidence: 59,
      confidenceLevel: 'low',
    }).success,
    true,
  );
});

test('all literal operators validate and arbitrary executable forms fail', () => {
  const base = { source: 'meta', key: 'generator', caseSensitive: false };
  assert.equal(PredicateSchema.safeParse({ ...base, operator: 'exists' }).success, true);
  for (const operator of ['equals', 'includes', 'startsWith', 'endsWith']) {
    assert.equal(
      PredicateSchema.safeParse({ ...base, operator, value: 'wordpress' }).success,
      true,
    );
    assert.equal(PredicateSchema.safeParse({ ...base, operator }).success, false);
  }
  for (const operator of ['regex', 'javascript', 'eval']) {
    assert.equal(PredicateSchema.safeParse({ ...base, operator, value: '.*' }).success, false);
  }
  assert.equal(
    PredicateSchema.safeParse({ ...base, operator: 'exists', value: 'ignored' }).success,
    false,
  );
});

test('weak conditions have a maximum weight of 20', () => {
  const condition = rule.conditions[0]!;
  assert.equal(
    DetectionRuleSchema.safeParse({
      ...rule,
      conditions: [{ ...condition, strength: 'weak', weight: 60 }],
    }).success,
    false,
  );
});

test('unknown fields and nested executable input are rejected', () => {
  assert.equal(DetectionRuleSchema.safeParse({ ...rule, execute: 'alert(1)' }).success, false);
  assert.equal(
    DetectionRuleSchema.safeParse({ ...rule, technology: { ...technology, script: 'alert(1)' } })
      .success,
    false,
  );
  const polluted = JSON.parse('{"__proto__":{"polluted":true}}');
  assert.equal(DetectionRuleSchema.safeParse({ ...rule, ...polluted }).success, false);
  assert.equal(
    DetectionRuleSchema.safeParse({ ...rule, technology: { ...technology, ...polluted } }).success,
    false,
  );
});

test('reserved key segments and invalid feature strings are rejected', () => {
  for (const key of ['__proto__', 'window.constructor', 'prototype.value']) {
    assert.equal(
      EvidenceSnapshotSchema.safeParse({
        ...snapshot,
        features: [{ ...snapshot.features[0], key }],
      }).success,
      false,
    );
  }
  assert.equal(
    EvidenceSnapshotSchema.safeParse({
      ...snapshot,
      features: [{ ...snapshot.features[0], value: '<script>' }],
    }).success,
    false,
  );
});

test('origin metadata cannot retain paths, credentials, queries or fragments', () => {
  for (const origin of [
    'https://example.test/private',
    'https://user:pass@example.test',
    'https://example.test?token=secret',
    'https://example.test#secret',
    'file:///private',
    'chrome://extensions',
    'not a url',
  ]) {
    assert.equal(EvidenceSnapshotSchema.safeParse({ ...snapshot, origin }).success, false);
  }
});

test('feature and rule input bounds are enforced', () => {
  assert.equal(
    EvidenceSnapshotSchema.safeParse({
      ...snapshot,
      features: [{ ...snapshot.features[0], value: 'x'.repeat(161) }],
    }).success,
    false,
  );
  assert.equal(
    EvidenceSnapshotSchema.safeParse({
      ...snapshot,
      features: Array.from({ length: 2001 }, (_, index) => ({
        ...snapshot.features[0],
        id: `feature-${index}`,
      })),
    }).success,
    false,
  );
  assert.equal(
    DetectionRuleSchema.safeParse({
      ...rule,
      conditions: Array.from({ length: 17 }, (_, index) => ({
        ...rule.conditions[0],
        id: `condition-${index}`,
      })),
    }).success,
    false,
  );
});

test('duplicate features, conditions, technologies and imported rules are rejected', () => {
  assert.equal(
    EvidenceSnapshotSchema.safeParse({
      ...snapshot,
      features: [snapshot.features[0], snapshot.features[0]],
    }).success,
    false,
  );
  assert.equal(
    DetectionRuleSchema.safeParse({ ...rule, conditions: [rule.conditions[0], rule.conditions[0]] })
      .success,
    false,
  );
  assert.equal(
    ScanReportSchema.safeParse({ ...report, detections: [finding, finding] }).success,
    false,
  );
  assert.equal(
    RuleImportSchema.safeParse({ schemaVersion: 1, rules: [rule, rule] }).success,
    false,
  );
});

test('self-conflicting rules are rejected', () => {
  assert.equal(
    DetectionRuleSchema.safeParse({ ...rule, conflictsWith: [technology.id] }).success,
    false,
  );
});

test('unavailable source is explicit and cannot contain observed features', () => {
  assert.equal(
    EvidenceSnapshotSchema.safeParse({
      ...snapshot,
      sources: { ...snapshot.sources, meta: 'unavailable' },
    }).success,
    false,
  );
  assert.equal(EvidenceSnapshotSchema.safeParse({ ...snapshot, sources: {} }).success, false);
});

test('failed or truncated enabled sources require a partial report', () => {
  for (const status of ['failed', 'truncated']) {
    const partialSnapshot = { ...snapshot, sources: { ...snapshot.sources, dom: status } };
    assert.equal(
      ScanReportSchema.safeParse({ ...report, snapshot: partialSnapshot }).success,
      false,
    );
    assert.equal(
      ScanReportSchema.safeParse({ ...report, status: 'partial', snapshot: partialSnapshot })
        .success,
      true,
    );
  }
});

test('findings and versions must cite present supporting evidence', () => {
  assert.equal(
    ScanReportSchema.safeParse({ ...report, snapshot: { ...snapshot, features: [] } }).success,
    false,
  );
  assert.equal(
    DetectionSchema.safeParse({ ...finding, version: { value: '6.7', evidenceIds: ['missing'] } })
      .success,
    false,
  );
  assert.equal(
    ScanReportSchema.safeParse({
      ...report,
      detections: [{ ...finding, version: { value: '6.8', evidenceIds: ['feature-one'] } }],
    }).success,
    false,
  );
});

test('reports retain matched evidence only and rule revisions for provenance', () => {
  assert.equal(ScanReportSchema.safeParse({ ...report, detections: [] }).success, false);
  assert.equal(ScanReportSchema.safeParse({ ...report, ruleRevisions: [] }).success, false);
  assert.equal(
    ScanReportSchema.safeParse({
      ...report,
      ruleRevisions: [report.ruleRevisions[0], report.ruleRevisions[0]],
    }).success,
    false,
  );
});

test('versions accept supported numeric grammar only', () => {
  for (const version of ['latest', '6.7-beta', '1.2.3.4.5', '9'.repeat(41)]) {
    assert.equal(
      EvidenceSnapshotSchema.safeParse({
        ...snapshot,
        features: [{ ...snapshot.features[0], version }],
      }).success,
      false,
    );
  }
});

test('protocol rejects unrecognized operations, versions and privileged fields', () => {
  const request = { protocolVersion: 1, requestId: 'req-one', type: 'scan.start' };
  assert.equal(RequestSchema.safeParse(request).success, true);
  for (const patch of [
    { protocolVersion: 2 },
    { type: 'execute' },
    { tabId: 1 },
    { origin: 'https://example.test' },
    { requestId: '' },
  ]) {
    assert.equal(RequestSchema.safeParse({ ...request, ...patch }).success, false);
  }
});

test('completed responses must match report run identity and cannot carry raw errors', () => {
  const response = {
    protocolVersion: 1,
    requestId: 'req-one',
    ok: true,
    result: { state: 'completed', scanId: 'scan-one', report },
  };
  assert.equal(ResponseSchema.safeParse(response).success, true);
  assert.equal(
    ResponseSchema.safeParse({ ...response, result: { ...response.result, scanId: 'other-scan' } })
      .success,
    false,
  );
  assert.equal(
    ResponseSchema.safeParse({
      protocolVersion: 1,
      requestId: 'req-one',
      ok: false,
      code: 'INTERNAL_ERROR',
      stack: 'private URL',
    }).success,
    false,
  );
});

test('retention and settings are strict and bounded', () => {
  const settings = {
    schemaVersion: 1,
    theme: 'system',
    historyEnabled: false,
    retentionDays: 30,
    maxScans: 500,
  };
  assert.equal(SettingsSchema.safeParse(settings).success, true);
  for (const patch of [
    { retentionDays: 0 },
    { retentionDays: 366 },
    { maxScans: 501 },
    { historyEnabled: 'false' },
    { telemetry: true },
  ]) {
    assert.equal(SettingsSchema.safeParse({ ...settings, ...patch }).success, false);
  }
});

test('contract and protocol schema versions are explicit and reject unsupported versions', () => {
  assert.equal(
    EvidenceSnapshotSchema.safeParse({ ...snapshot, schemaVersion: CONTRACT_SCHEMA_VERSION + 1 })
      .success,
    false,
  );
  assert.equal(
    DetectionRuleSchema.safeParse({ ...rule, schemaVersion: CONTRACT_SCHEMA_VERSION + 1 }).success,
    false,
  );
  assert.equal(
    ScanReportSchema.safeParse({ ...report, schemaVersion: CONTRACT_SCHEMA_VERSION + 1 }).success,
    false,
  );
  assert.equal(
    SettingsSchema.safeParse({
      schemaVersion: CONTRACT_SCHEMA_VERSION + 1,
      theme: 'system',
      historyEnabled: false,
      retentionDays: 30,
      maxScans: 500,
    }).success,
    false,
  );
  assert.equal(
    RequestSchema.safeParse({
      protocolVersion: PROTOCOL_VERSION + 1,
      requestId: 'req-one',
      type: 'scan.get',
      scanId: 'scan-one',
    }).success,
    false,
  );
  assert.equal(RuleImportSchema.safeParse({ schemaVersion: 2, rules: [rule] }).success, false);
  assert.equal(
    RuleRegistrySchema.safeParse({ schemaVersion: 2, catalogVersion: 'one', rules: [] }).success,
    false,
  );
});

test('features and rule predicates must use a key compatible with their source', () => {
  assert.equal(
    EvidenceSnapshotSchema.safeParse({
      ...snapshot,
      features: [{ ...snapshot.features[0], source: 'cookie-name', key: 'generator' }],
    }).success,
    false,
  );
  assert.equal(
    PredicateSchema.safeParse({
      source: 'header',
      key: 'server',
      caseSensitive: false,
      operator: 'exists',
    }).success,
    false,
  );
  assert.equal(
    DetectionRuleSchema.safeParse({
      ...rule,
      conditions: [{ ...rule.conditions[0], source: 'css', key: 'generator' }],
    }).success,
    false,
  );
});

test('rule registry rejects duplicate IDs, conflicting metadata, and unknown conflicts', () => {
  const registry = { schemaVersion: 1, catalogVersion: 'test', rules: [rule] };
  assert.equal(RuleRegistrySchema.safeParse(registry).success, true);
  assert.equal(RuleRegistrySchema.safeParse({ ...registry, rules: [rule, rule] }).success, false);
  assert.equal(
    RuleRegistrySchema.safeParse({
      ...registry,
      rules: [
        rule,
        {
          ...rule,
          id: 'wordpress-generator-alt',
          technology: { ...technology, name: 'Different WordPress' },
        },
      ],
    }).success,
    false,
  );
  assert.equal(
    RuleRegistrySchema.safeParse({
      ...registry,
      rules: [{ ...rule, conflictsWith: ['missing-technology'] }],
    }).success,
    false,
  );
});

test('privileged UI sender authorization is limited to exact bundled extension pages', () => {
  const extensionId = 'abcdefghijklmnopabcdefghijklmnop';
  const popup = { id: extensionId, url: `chrome-extension://${extensionId}/popup.html` };
  const sidepanel = { id: extensionId, url: `chrome-extension://${extensionId}/sidepanel.html` };
  assert.equal(isAuthorizedExtensionUiSender(popup, extensionId), true);
  assert.equal(isAuthorizedExtensionUiSender(sidepanel, extensionId), true);
  for (const sender of [
    { ...popup, id: 'ponmlkjihgfedcbaponmlkjihgfedcba' },
    { ...popup, url: `chrome-extension://${extensionId}/options.html` },
    { ...popup, url: `chrome-extension://${extensionId}/popup.html?redirect=1` },
    { id: extensionId, url: `https://example.test/popup.html` },
    { id: extensionId, url: `chrome-extension://${extensionId}/content.js` },
  ]) {
    assert.equal(isAuthorizedExtensionUiSender(sender, extensionId), false);
  }
  assert.equal(isAuthorizedExtensionUiSender(popup, 'not-an-extension-id'), false);
});

test('the evidence-source list is the authoritative, pinned source vocabulary', () => {
  assert.deepEqual(EVIDENCE_SOURCES, [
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
});

test('history and settings RPC variants validate strictly', () => {
  const base = { protocolVersion: PROTOCOL_VERSION, requestId: 'req-history-1' };
  assert.equal(RequestSchema.safeParse({ ...base, type: 'history.list', limit: 25 }).success, true);
  assert.equal(
    RequestSchema.safeParse({
      ...base,
      type: 'history.list',
      hostname: 'example.test',
      technologyId: 'wordpress',
      limit: 50,
    }).success,
    true,
  );
  // limit is bounded so a response can never exceed MAX_HISTORY_LIST reports.
  assert.equal(
    RequestSchema.safeParse({ ...base, type: 'history.list', limit: 51 }).success,
    false,
  );
  assert.equal(RequestSchema.safeParse({ ...base, type: 'history.list' }).success, false);
  for (const request of [
    { ...base, type: 'history.get', scanId: 'scan-1' },
    { ...base, type: 'history.delete', scanId: 'scan-1' },
    { ...base, type: 'history.clear' },
    { ...base, type: 'history.resetAll' },
    { ...base, type: 'settings.get' },
    { ...base, type: 'settings.update', patch: { historyEnabled: true } },
    { ...base, type: 'settings.update', patch: { retentionDays: 7, maxScans: 10 } },
  ]) {
    assert.equal(RequestSchema.safeParse(request).success, true);
  }
  // Patches cannot rewrite the schema version or smuggle unknown fields.
  assert.equal(
    RequestSchema.safeParse({ ...base, type: 'settings.update', patch: { schemaVersion: 2 } })
      .success,
    false,
  );
  assert.equal(
    RequestSchema.safeParse({ ...base, type: 'settings.update', patch: { historyEnabled: 'yes' } })
      .success,
    false,
  );
});

test('history result states validate and cross-check archived scan IDs', () => {
  const ok = { protocolVersion: PROTOCOL_VERSION, requestId: 'req-1', ok: true as const };
  assert.equal(
    ResponseSchema.safeParse({ ...ok, result: { state: 'history', reports: [] } }).success,
    true,
  );
  assert.equal(
    ResponseSchema.safeParse({
      ...ok,
      result: { state: 'cleared', scope: 'all' },
    }).success,
    true,
  );
  assert.equal(
    ResponseSchema.safeParse({ ...ok, result: { state: 'cleared', scope: 'session' } }).success,
    false,
  );
  const archivedReport = { ...report, snapshot: { ...report.snapshot, scanId: 'scan-archived-1' } };
  assert.equal(
    ResponseSchema.safeParse({
      ...ok,
      result: { state: 'archived', scanId: 'scan-archived-1', report: archivedReport },
    }).success,
    true,
  );
  assert.equal(
    ResponseSchema.safeParse({
      ...ok,
      result: { state: 'archived', scanId: 'scan-other', report: archivedReport },
    }).success,
    false,
  );
});

test('detection explanations validate as an additive optional field', () => {
  const explanation = {
    families: [
      {
        family: 'assets',
        weight: 35,
        ruleId: 'rule-a',
        conditionId: 'cond-a',
        strength: 'specific',
      },
    ],
    caps: ['SINGLE_SPECIFIC_FAMILY_CAP_84'],
  };
  assert.equal(DetectionSchema.safeParse({ ...report.detections[0]!, explanation }).success, true);
  // Old reports without the field remain valid (additive optional).
  assert.equal(DetectionSchema.safeParse(report.detections[0]!).success, true);
  for (const broken of [
    {
      ...report.detections[0]!,
      explanation: {
        families: [
          { family: 'network', weight: 5, ruleId: 'r', conditionId: 'c', strength: 'weak' },
        ],
        caps: [],
      },
    },
    {
      ...report.detections[0]!,
      explanation: {
        families: [
          { family: 'assets', weight: 90, ruleId: 'r', conditionId: 'c', strength: 'weak' },
        ],
        caps: [],
      },
    },
    { ...report.detections[0]!, explanation: { families: [], caps: ['WIDGET_CAP_10'] } },
    {
      ...report.detections[0]!,
      explanation: {
        families: [
          { family: 'assets', weight: 5, ruleId: 'r', conditionId: 'c', strength: 'weak' },
        ],
        caps: [],
        extra: 1,
      },
    },
  ]) {
    assert.equal(
      DetectionSchema.safeParse(broken).success,
      false,
      JSON.stringify(broken).slice(0, 120),
    );
  }
});

test('customRule RPC variants validate strictly', () => {
  const base = { protocolVersion: PROTOCOL_VERSION, requestId: 'req-rules-1' };
  for (const request of [
    { ...base, type: 'customRule.preview', envelopeText: '{"schemaVersion":1,"rules":[]}' },
    { ...base, type: 'customRule.import', envelopeText: '{"schemaVersion":1,"rules":[]}' },
    { ...base, type: 'customRule.list' },
    { ...base, type: 'customRule.setEnabled', ruleId: 'custom-rule-a', enabled: true },
    {
      ...base,
      type: 'customRule.save',
      ruleId: 'custom-rule-a',
      ruleText: '{"id":"custom-rule-a"}',
    },
    { ...base, type: 'customRule.delete', ruleId: 'custom-rule-a' },
    { ...base, type: 'customRule.export', ruleIds: ['custom-rule-a'] },
  ]) {
    assert.equal(
      RequestSchema.safeParse(request).success,
      true,
      JSON.stringify(request).slice(0, 80),
    );
  }
  for (const broken of [
    { ...base, type: 'customRule.preview' },
    { ...base, type: 'customRule.preview', envelopeText: '' },
    { ...base, type: 'customRule.setEnabled', ruleId: 'x' },
    { ...base, type: 'customRule.save', ruleId: 'x', ruleText: '' },
    { ...base, type: 'customRule.export', ruleIds: [] },
  ]) {
    assert.equal(RequestSchema.safeParse(broken).success, false);
  }
});
