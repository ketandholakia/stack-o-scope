import { arch, platform, release } from 'node:os';
import { expect, test } from 'vitest';
import {
  detectionEngine,
  type DetectionRule,
  type EvidenceSnapshot,
} from '@stack-o-scope/detection-engine';

const timestamp = '2026-11-04T12:00:00.000Z';
const technologyCount = 50;
const featuresPerTechnology = 40;
const featureCount = technologyCount * featuresPerTechnology;

const features: EvidenceSnapshot['features'] = Array.from({ length: featureCount }, (_, index) => {
  const technologyIndex = Math.floor(index / featuresPerTechnology);
  const observationIndex = index % featuresPerTechnology;
  return {
    id: `feature-${String(index).padStart(4, '0')}`,
    source: 'meta',
    key: 'generator',
    value: `stack-token-${String(technologyIndex).padStart(2, '0')}-build-${String(observationIndex).padStart(2, '0')}`,
    observedAt: timestamp,
  };
});

const rules: DetectionRule[] = Array.from({ length: technologyCount }, (_, index) => {
  const token = `stack-token-${String(index).padStart(2, '0')}`;
  return {
    schemaVersion: 1,
    id: `technology-${String(index).padStart(2, '0')}`,
    revision: 1,
    enabled: true,
    technology: {
      id: `technology-${String(index).padStart(2, '0')}`,
      name: `Technology ${index}`,
      category: 'frontend',
    },
    require: 'all',
    conditions: [
      {
        id: `signal-${String(index).padStart(2, '0')}`,
        source: 'meta',
        key: 'generator',
        operator: 'startsWith',
        value: token,
        caseSensitive: true,
        strength: 'specific',
        weight: 60,
      },
    ],
    exclude: [],
    conflictsWith: [],
  };
});

const snapshot: EvidenceSnapshot = {
  schemaVersion: 1,
  scanId: 'scan-benchmark',
  origin: 'https://benchmark.test',
  capturedAt: timestamp,
  sources: {
    dom: 'available',
    'js-global': 'available',
    'script-url': 'available',
    meta: 'available',
    'html-marker': 'available',
    header: 'unavailable',
    'cookie-name': 'available',
    'resource-url': 'available',
    css: 'available',
  },
  features,
};

test('records a reproducible 50-rule/2,000-feature matching baseline', () => {
  const warmupRuns = 3;
  const measuredRuns = 11;
  for (let index = 0; index < warmupRuns; index++) {
    detectionEngine.detect(snapshot, rules, {
      detectedAt: timestamp,
      catalogVersion: 'benchmark-1',
      durationMs: 0,
    });
  }

  const durations: number[] = [];
  for (let index = 0; index < measuredRuns; index++) {
    const started = performance.now();
    const report = detectionEngine.detect(snapshot, rules, {
      detectedAt: timestamp,
      catalogVersion: 'benchmark-1',
      durationMs: 0,
    });
    durations.push(performance.now() - started);
    expect(report.detections).toHaveLength(technologyCount);
    expect(report.snapshot.features).toHaveLength(featureCount);
  }

  const sorted = [...durations].sort((left, right) => left - right);
  const percentile = (fraction: number) =>
    sorted[Math.min(sorted.length - 1, Math.ceil(sorted.length * fraction) - 1)]!;
  console.info(
    'DETECTION_ENGINE_BASELINE',
    JSON.stringify({
      node: process.version,
      platform: `${platform()} ${release()}`,
      arch: arch(),
      rules: rules.length,
      inputFeatures: features.length,
      emittedDetections: technologyCount,
      warmupRuns,
      measuredRuns,
      medianMs: Number(percentile(0.5).toFixed(3)),
      p95Ms: Number(percentile(0.95).toFixed(3)),
    }),
  );
});
