import { Window } from 'happy-dom';
import { expect, test } from 'vitest';
import {
  detectionEngine,
  type DetectionRule,
  type EvidenceSnapshot,
} from '@stack-o-scope/detection-engine';
import { collectPageEvidence } from '../../adapters/browser/page-collector.js';

test('bounded collector fixture can be consumed as direct evidence by the independent engine', () => {
  const window = new Window({ url: 'https://fixture.test/shop?private=never-persist' });
  window.document.head.innerHTML = '<meta name="generator" content="WordPress 6.5.2">';
  window.document.body.innerHTML = '<div id="wpadminbar" class="wp-block">PRIVATE_PAGE_TEXT</div>';
  const payload = collectPageEvidence(window.document as unknown as Document, window.location.href);
  const capturedAt = '2026-11-04T12:00:00.000Z';
  const evidence: EvidenceSnapshot = {
    schemaVersion: 1,
    scanId: 'scan-integration',
    origin: 'https://fixture.test',
    capturedAt,
    sources: payload.sources,
    features: payload.features.map((item, index) => ({
      ...item,
      id: `feature-${index + 1}`,
      observedAt: capturedAt,
    })),
  };
  const rule: DetectionRule = {
    schemaVersion: 1,
    id: 'fixture-wordpress',
    revision: 1,
    enabled: true,
    technology: { id: 'wordpress', name: 'WordPress', category: 'cms' },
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
        weight: 50,
      },
      {
        id: 'admin-marker',
        source: 'dom',
        key: 'marker',
        operator: 'equals',
        value: 'wordpress-admin-bar',
        caseSensitive: false,
        strength: 'specific',
        weight: 35,
      },
    ],
    exclude: [],
    conflictsWith: [],
  };

  const report = detectionEngine.detect(evidence, [rule], {
    detectedAt: capturedAt,
    catalogVersion: 'integration-fixture',
    durationMs: 4,
  });
  expect(report.detections).toMatchObject([
    {
      technology: { id: 'wordpress' },
      confidence: 85,
      confidenceLevel: 'high',
      status: 'observed',
    },
  ]);
  expect(report.snapshot.features.map((item) => item.value).sort()).toEqual([
    'wordpress',
    'wordpress-admin-bar',
  ]);
  expect(JSON.stringify(report)).not.toContain('PRIVATE_PAGE_TEXT');
  expect(JSON.stringify(report)).not.toContain('private=never-persist');
  window.happyDOM.abort();
});
