// @vitest-environment happy-dom
import { expect, test } from 'vitest';
import type { DetectionRule } from '@stack-o-scope/shared';
import { mergedDetectionRules } from '@stack-o-scope/shared';
import { detectionEngine } from '@stack-o-scope/detection-engine';
import { productionRuleRegistry } from '@stack-o-scope/detection-rules';
import { collectPageEvidence } from '../../adapters/browser/page-collector.js';

const capturedAt = '2026-11-09T12:00:00.000Z';

function customRule(overrides: Partial<DetectionRule> = {}): DetectionRule {
  return {
    schemaVersion: 1,
    id: 'custom-wix-fixture',
    revision: 1,
    enabled: true,
    technology: { id: 'wix-demo', name: 'Wix (fixture)', category: 'cms' },
    require: 'all',
    conditions: [
      {
        id: 'wix-generator',
        source: 'meta',
        key: 'generator',
        operator: 'equals',
        value: 'wix',
        caseSensitive: false,
        strength: 'specific',
        weight: 60,
      },
    ],
    exclude: [],
    conflictsWith: [],
    ...overrides,
  };
}

function detectWith(rules: DetectionRule[]) {
  const source = document.implementation.createHTMLDocument('source');
  source.head.innerHTML = '<meta name="generator" content="Wix 1.0">';
  const payload = collectPageEvidence(source as unknown as Document, 'https://fixture.test');
  return detectionEngine.detect(
    {
      schemaVersion: 1,
      scanId: 'scan-merge',
      origin: 'https://fixture.test',
      capturedAt,
      sources: payload.sources,
      features: payload.features.map((item, index) => ({
        ...item,
        id: `feature-${index}`,
        observedAt: capturedAt,
      })),
    },
    rules,
    {
      detectedAt: capturedAt,
      catalogVersion: productionRuleRegistry.catalogVersion,
      durationMs: 1,
    },
  );
}

test('bundled rules alone do not detect the custom signature', () => {
  const report = detectWith(productionRuleRegistry.rules);
  expect(report.detections.map((detection) => detection.technology.id)).not.toContain('wix-demo');
});

test('an enabled custom rule joins the merged registry and matches sanitized evidence', () => {
  const report = detectWith(
    mergedDetectionRules(productionRuleRegistry.rules, [
      { rule: customRule(), enabled: true },
      { rule: customRule({ id: 'staged-wix', enabled: false }), enabled: false },
    ]),
  );
  const wix = report.detections.find((detection) => detection.technology.id === 'wix-demo');
  expect(wix).toBeDefined();
  expect(wix?.ruleIds).toEqual(['custom-wix-fixture']);
  expect(wix?.explanation?.families).toEqual([
    {
      family: 'meta',
      weight: 60,
      ruleId: 'custom-wix-fixture',
      conditionId: 'wix-generator',
      strength: 'specific',
    },
  ]);
  // The staged (disabled) variant of the same signature never matches.
  expect(report.ruleRevisions.map((revision) => revision.id)).not.toContain('staged-wix');
});
