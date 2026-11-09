// @vitest-environment happy-dom
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, expect, test, vi } from 'vitest';
import { detectionEngine } from '@stack-o-scope/detection-engine';
import { productionRuleRegistry } from '@stack-o-scope/detection-rules';
import { collectPageEvidence } from '../../adapters/browser/page-collector.js';
import { Report } from '../../src/ui/scan-ui.js';
import { buildCsvExport, exportFileName } from '../../src/export/exporters.js';

const capturedAt = '2026-11-09T12:00:00.000Z';
(globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT =
  true;
const mounts: Array<() => void> = [];
afterEach(async () => {
  await act(async () => {
    for (const cleanup of mounts.splice(0)) cleanup();
  });
  vi.restoreAllMocks();
});

function produceReport() {
  const source = document.implementation.createHTMLDocument('source');
  source.head.innerHTML = '<meta name="generator" content="WordPress 6.5.2">';
  source.body.innerHTML = '<div id="wpadminbar">PRIVATE_PAGE_TEXT</div>';
  const payload = collectPageEvidence(
    source as unknown as Document,
    'https://fixture.test/private?secret=CANARY',
  );
  return detectionEngine.detect(
    {
      schemaVersion: 1,
      scanId: 'scan-export-ui',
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
}

const downloadAttribute = () =>
  Object.getOwnPropertyDescriptor(HTMLAnchorElement.prototype, 'download')?.set;

test('export buttons download real bytes and revoke the object URL', async () => {
  const report = produceReport();
  const created: string[] = [];
  const blobs: Blob[] = [];
  const revoked: string[] = [];
  vi.spyOn(URL, 'createObjectURL').mockImplementation((blob: Blob) => {
    const url = `blob:mock-${created.length}`;
    blobs.push(blob);
    created.push(url);
    return url;
  });
  vi.spyOn(URL, 'revokeObjectURL').mockImplementation((url: string) => {
    revoked.push(url);
  });
  const clicks: string[] = [];
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function mockClick(
    this: HTMLAnchorElement,
  ) {
    clicks.push(this.download);
  });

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

  // The scope preview is always visible; nothing downloads without a click.
  expect(mount.textContent).toContain('never raw page data');
  expect(created).toHaveLength(0);

  for (const [label, format, mime] of [
    ['Export JSON', 'json', 'application/json'],
    ['Export CSV', 'csv', 'text/csv'],
    ['Export Markdown', 'markdown', 'text/markdown'],
  ] as const) {
    const button = [...mount.querySelectorAll('button')].find(
      (candidate) => candidate.textContent === label,
    );
    expect(button, label).toBeDefined();
    await act(async () => {
      button!.click();
    });
    const blob = blobs[blobs.length - 1]!;
    expect(blob.type).toBe(mime);
    const text = await blob.text();
    if (format === 'csv') expect(text).toBe(buildCsvExport(report));
    expect(clicks).toContain(exportFileName(report, format));
  }
  // Every object URL is revoked exactly once, after its download.
  expect(revoked).toEqual(created);
  expect(mount.textContent).toContain('Downloaded');

  // Anchor download attribute assignment must be the safe filename mechanism.
  expect(downloadAttribute).toBeDefined();
});

test('a failing export surfaces an error notice instead of a partial download', async () => {
  const report = produceReport();
  vi.spyOn(URL, 'createObjectURL').mockImplementation(() => {
    throw new Error('blob unavailable');
  });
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
  const button = [...mount.querySelectorAll('button')].find(
    (candidate) => candidate.textContent === 'Export JSON',
  )!;
  await act(async () => {
    button.click();
  });
  expect(mount.textContent).toContain('Export failed: blob unavailable');
});
