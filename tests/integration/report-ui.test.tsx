// @vitest-environment happy-dom
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, expect, test } from 'vitest';
import { detectionEngine } from '@stack-o-scope/detection-engine';
import { productionRuleRegistry } from '@stack-o-scope/detection-rules';
import { collectPageEvidence } from '../../adapters/browser/page-collector.js';
import { Report } from '../../src/ui/scan-ui.js';

const capturedAt = '2026-11-04T12:00:00.000Z';
(globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT =
  true;
const mounts: Array<() => void> = [];
afterEach(async () => {
  await act(async () => {
    for (const cleanup of mounts.splice(0)) cleanup();
  });
});

test('actual collector → production registry → engine report → accessible findings and filters', async () => {
  const source = document.implementation.createHTMLDocument('source');
  source.head.innerHTML = '<meta name="generator" content="WordPress 6.5.2">';
  source.body.innerHTML = '<div id="wpadminbar">PRIVATE_PAGE_TEXT</div>';
  const payload = collectPageEvidence(source, 'https://fixture.test/private?secret=CANARY');
  const report = detectionEngine.detect(
    {
      schemaVersion: 1,
      scanId: 'scan-ui-integration',
      origin: 'https://fixture.test',
      capturedAt,
      sources: payload.sources,
      features: payload.features.map((item, index) => ({
        ...item,
        id: `feature-${index}`,
        observedAt: capturedAt,
      })),
    },
    productionRuleRegistry.rules,
    {
      detectedAt: capturedAt,
      catalogVersion: productionRuleRegistry.catalogVersion,
      durationMs: 1,
    },
  );
  expect(report.detections.map((item) => item.technology.id)).toContain('wordpress');
  const mount = document.createElement('div');
  document.body.append(mount);
  const root = createRoot(mount);
  mounts.push(() => {
    root.unmount();
    mount.remove();
  });
  await act(async () => {
    root.render(<Report report={report} />);
  });
  expect(mount.textContent).toContain('WordPress');
  expect(mount.textContent).toContain('Version 6.5.2');
  expect(mount.textContent).toContain('Limited catalog coverage');
  // F07: the score explanation traces the finding to its correlation family and cap.
  expect(mount.textContent).toContain('Signal families: Metadata 60 (specific)');
  expect(mount.textContent).toContain('Capped at 84');

  const details = mount.querySelector('details');
  expect(details?.textContent).toContain('wordpress');
  expect(mount.textContent).not.toMatch(/PRIVATE_PAGE_TEXT|secret=CANARY|\/private/);
  const search = mount.querySelector<HTMLInputElement>('input[type=search]')!;
  await act(async () => {
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
    setter?.call(search, 'missing');
    search.dispatchEvent(new Event('input', { bubbles: true }));
  });
  expect(mount.textContent).toContain('No recognized results match these filters');
});

test('partial empty production report never claims a technology is absent', async () => {
  const report = detectionEngine.detect(
    {
      schemaVersion: 1,
      scanId: 'scan-empty',
      origin: 'https://fixture.test',
      capturedAt,
      sources: {
        dom: 'available',
        'js-global': 'unavailable',
        'script-url': 'available',
        meta: 'available',
        'html-marker': 'available',
        header: 'unavailable',
        'cookie-name': 'available',
        'resource-url': 'available',
        css: 'truncated',
      },
      features: [],
    },
    productionRuleRegistry.rules,
    {
      detectedAt: capturedAt,
      catalogVersion: productionRuleRegistry.catalogVersion,
      durationMs: 1,
    },
  );
  expect(report.status).toBe('partial');
  const mount = document.createElement('div');
  document.body.append(mount);
  const root = createRoot(mount);
  mounts.push(() => {
    root.unmount();
    mount.remove();
  });
  await act(async () => {
    root.render(<Report report={report} />);
  });
  expect(mount.textContent).toContain('Partial collection');
  expect(mount.textContent).toContain('0 recognized');
  expect(mount.textContent).toContain('not proof of absence');
  expect(mount.textContent).toContain('truncated');
  expect(mount.textContent).toContain(
    'A collection source hit its size or time budget and stopped early.',
  );
});
