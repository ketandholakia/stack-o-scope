import { createHash } from 'node:crypto';
import { readFile, readdir } from 'node:fs/promises';
import { resolve } from 'node:path';
import { expect, test } from 'vitest';
import { CollectorPayloadSchema } from '@stack-o-scope/shared';
import { detectionEngine, type EvidenceSnapshot } from '@stack-o-scope/detection-engine';
import { productionRuleRegistry } from '../src/index.js';

type Label = {
  recordId: string;
  technologyId: string;
  class: 'ordinary-negative' | 'hard-negative';
  status?: string;
};
type Record = {
  id: string;
  split: 'development' | 'held-out';
  technologyIds: string[];
  sourceUrl: string;
  registrableDomain: string;
  sourceFamily: string;
  collectedAt: string;
  fixtureArtifactHash: string;
  sourceAvailability: EvidenceSnapshot['sources'];
  observableFeatures: Array<{ source: string; key: string; value: string; version?: string }>;
};

test('reconcile independent corpus checkpoints and duplicate projections from accepted records', async () => {
  const directory = resolve('docs/corpus');
  const filenames = (await readdir(directory))
    .filter((name) => /^f04-(dev|hold)-\d{4}\.json$/.test(name))
    .sort();
  const records: Record[] = await Promise.all(
    filenames.map(
      async (name) => JSON.parse(await readFile(resolve(directory, name), 'utf8')) as Record,
    ),
  );
  for (const [name, hash] of [
    [
      'f04-development-recall-reservation.json',
      '391cad12647a28d20351da757e9d2899340d8888ef171134d263a29576102464',
    ],
    [
      'f04-development-recall-supplement.json',
      'a50455c91d6a64320cae33e38f06d06f82ed1662a59fb0e1426061c23632959a',
    ],
    [
      'f04-development-recall-astro-supplement.json',
      '9a555254e1eff2ee4c8a3956aa4b02d6498b213b4d9f45cb5ce515e34c848c6a',
    ],
  ] satisfies Array<[string, string]>) {
    const bytes = await readFile(resolve(directory, name));
    expect(createHash('sha256').update(bytes).digest('hex')).toBe(hash);
  }
  const development = JSON.parse(
    await readFile(resolve(directory, 'f04-negative-development.json'), 'utf8'),
  ) as { labels: Label[] };
  const firstReservation = JSON.parse(
    await readFile(resolve(directory, 'f04-negative-heldout-reservation.json'), 'utf8'),
  ) as { candidates: Array<{ id: string; labels: Omit<Label, 'recordId'>[] }> };
  const secondReservation = JSON.parse(
    await readFile(resolve(directory, 'f04-negative-followup-reservation.json'), 'utf8'),
  ) as { candidates: Array<{ id: string; labels: Omit<Label, 'recordId'>[] }> };
  const disposition = JSON.parse(
    await readFile(resolve(directory, 'f04-negative-followup-disposition.json'), 'utf8'),
  ) as { labels: Label[] };
  const reserved = (items: Array<{ id: string; labels: Omit<Label, 'recordId'>[] }>) =>
    items.flatMap(({ id, labels }) => labels.map((label) => ({ ...label, recordId: id })));
  const firstLabels = reserved(firstReservation.candidates);
  const followupLabels = reserved(secondReservation.candidates).filter((label) =>
    disposition.labels.some(
      (item) =>
        item.recordId === label.recordId &&
        item.technologyId === label.technologyId &&
        item.status === 'accepted',
    ),
  );
  expect(followupLabels).toHaveLength(6);
  const labels = [...development.labels, ...firstLabels, ...followupLabels];
  expect(
    new Set(labels.map(({ recordId, technologyId }) => `${recordId}:${technologyId}`)).size,
  ).toBe(labels.length);
  const byId = new Map(records.map((record) => [record.id, record]));
  const domainOwners = new Map<string, string>();
  const sourceOwners = new Map<string, string>();
  const fingerprints = new Map<string, string[]>();
  const results = new Map<string, Set<string>>();
  for (const record of records) {
    expect(domainOwners.has(record.registrableDomain)).toBe(false);
    expect(sourceOwners.has(record.sourceFamily)).toBe(false);
    domainOwners.set(record.registrableDomain, record.id);
    sourceOwners.set(record.sourceFamily, record.id);
    const payload = CollectorPayloadSchema.parse({
      sources: record.sourceAvailability,
      features: record.observableFeatures,
    });
    const projection = JSON.stringify({
      sources: payload.sources,
      features: payload.features
        .map(({ source, key, value, version }) => ({
          source,
          key,
          value,
          ...(version ? { version } : {}),
        }))
        .sort((a, b) => JSON.stringify(a).localeCompare(JSON.stringify(b))),
    });
    expect(record.fixtureArtifactHash).toBe(
      `sha256:${createHash('sha256').update(projection).digest('hex')}`,
    );
    fingerprints.set(record.fixtureArtifactHash, [
      ...(fingerprints.get(record.fixtureArtifactHash) ?? []),
      record.id,
    ]);
    const timestamp = `${record.collectedAt}T12:00:00.000Z`;
    const snapshot: EvidenceSnapshot = {
      schemaVersion: 1,
      scanId: record.id,
      origin: record.sourceUrl,
      capturedAt: timestamp,
      sources: payload.sources,
      features: payload.features.map((feature, index) => ({
        ...feature,
        id: `${record.id}-feature-${index}`,
        observedAt: timestamp,
      })),
    };
    results.set(
      record.id,
      new Set(
        detectionEngine
          .detect(snapshot, productionRuleRegistry.rules, {
            detectedAt: timestamp,
            catalogVersion: productionRuleRegistry.catalogVersion,
            durationMs: 1,
          })
          .detections.map((finding) => finding.technology.id),
      ),
    );
  }
  for (const label of labels) {
    const record = byId.get(label.recordId);
    expect(record).toBeDefined();
    expect(record?.technologyIds).not.toContain(label.technologyId);
  }
  const stages = [
    { name: 'initial-development-negatives', maxHeld: 5, maxDev: 5, extra: [] as Label[] },
    { name: 'first-frozen-held-out-batch', maxHeld: 8, maxDev: 5, extra: firstLabels },
    { name: 'follow-up-batch', maxHeld: 10, maxDev: 6, extra: [...firstLabels, ...followupLabels] },
    {
      name: 'development-recall-checkpoint',
      maxHeld: 10,
      maxDev: 10,
      extra: [...firstLabels, ...followupLabels],
    },
  ];
  const report = stages.map(({ name, maxHeld, maxDev, extra }) => {
    const included = records.filter(
      (r) => Number(r.id.slice(-4)) <= (r.split === 'held-out' ? maxHeld : maxDev),
    );
    const activeLabels = [...development.labels, ...extra];
    const summaries = Object.fromEntries(
      (['development', 'held-out'] as const).map((split) => {
        const selected = included.filter((record) => record.split === split);
        const cells = {
          deployments: selected.length,
          positive: 0,
          ordinary: 0,
          hard: 0,
          tp: 0,
          fp: 0,
          fn: 0,
          tn: 0,
          availablePositiveSources: 0,
        };
        for (const record of selected) {
          const found = results.get(record.id)!;
          for (const id of record.technologyIds) {
            cells.positive++;
            const rule = productionRuleRegistry.rules.find(
              (item) => item.enabled && item.technology.id === id,
            );
            if (
              rule?.conditions.every(
                (condition) => record.sourceAvailability[condition.source] === 'available',
              )
            )
              cells.availablePositiveSources++;
            if (found.has(id)) cells.tp++;
            else cells.fn++;
          }
          for (const label of activeLabels.filter((item) => item.recordId === record.id)) {
            if (label.class === 'ordinary-negative') cells.ordinary++;
            else cells.hard++;
            if (found.has(label.technologyId)) cells.fp++;
            else cells.tn++;
          }
        }
        return [split, cells];
      }),
    );
    return {
      name,
      splits: summaries,
      domains: new Set(included.map((record) => record.registrableDomain)).size,
      sourceLineages: new Set(included.map((record) => record.sourceFamily)).size,
      positiveTechnologyIds: [
        ...new Set(included.flatMap((record) => record.technologyIds)),
      ].sort(),
    };
  });
  expect(report.map(({ splits }) => splits)).toEqual([
    {
      development: {
        deployments: 5,
        positive: 6,
        ordinary: 5,
        hard: 3,
        tp: 4,
        fp: 0,
        fn: 2,
        tn: 8,
        availablePositiveSources: 6,
      },
      'held-out': {
        deployments: 5,
        positive: 5,
        ordinary: 0,
        hard: 0,
        tp: 2,
        fp: 0,
        fn: 3,
        tn: 0,
        availablePositiveSources: 5,
      },
    },
    {
      development: {
        deployments: 5,
        positive: 6,
        ordinary: 5,
        hard: 3,
        tp: 4,
        fp: 0,
        fn: 2,
        tn: 8,
        availablePositiveSources: 6,
      },
      'held-out': {
        deployments: 8,
        positive: 8,
        ordinary: 3,
        hard: 3,
        tp: 3,
        fp: 0,
        fn: 5,
        tn: 6,
        availablePositiveSources: 8,
      },
    },
    {
      development: {
        deployments: 6,
        positive: 7,
        ordinary: 5,
        hard: 5,
        tp: 5,
        fp: 0,
        fn: 2,
        tn: 10,
        availablePositiveSources: 7,
      },
      'held-out': {
        deployments: 10,
        positive: 10,
        ordinary: 5,
        hard: 5,
        tp: 3,
        fp: 0,
        fn: 7,
        tn: 10,
        availablePositiveSources: 10,
      },
    },
    {
      development: {
        deployments: 8,
        positive: 9,
        ordinary: 5,
        hard: 5,
        tp: 5,
        fp: 0,
        fn: 4,
        tn: 10,
        availablePositiveSources: 9,
      },
      'held-out': {
        deployments: 10,
        positive: 10,
        ordinary: 5,
        hard: 5,
        tp: 3,
        fp: 0,
        fn: 7,
        tn: 10,
        availablePositiveSources: 10,
      },
    },
  ]);
  const duplicates = [...fingerprints]
    .filter(([, ids]) => ids.length > 1)
    .map(([hash, ids]) => ({
      hash,
      ids,
      distinctPositiveIds: [...new Set(ids.flatMap((id) => byId.get(id)!.technologyIds))].sort(),
    }));
  expect(
    fingerprints.get('sha256:81824fdcca2fdd2cc0fa1e7b97a98462c4e7995c9c3493f9d450f39bcef57b60'),
  ).toContain('f04-hold-0009');
  expect(
    fingerprints.get('sha256:81824fdcca2fdd2cc0fa1e7b97a98462c4e7995c9c3493f9d450f39bcef57b60'),
  ).toContain('f04-hold-0010');
  expect(fingerprints.size).toBe(8);
  expect(byId.get('f04-dev-0009')?.observableFeatures).toEqual(
    byId.get('f04-dev-0002')?.observableFeatures,
  );
  expect(byId.get('f04-dev-0010')?.observableFeatures).toEqual([]);
  expect(results.get('f04-dev-0009')?.has('nextjs')).toBe(false);
  expect(results.get('f04-dev-0010')?.has('astro')).toBe(false);
  expect(byId.has('f04-dev-0008')).toBe(false);
  expect(byId.has('f04-dev-0007')).toBe(false);
  expect(records).toHaveLength(18);
  expect(labels.filter((label) => label.class === 'ordinary-negative')).toHaveLength(10);
  expect(labels.filter((label) => label.class === 'hard-negative')).toHaveLength(10);
  console.info(
    'F04_INTEGRITY_RECONCILIATION',
    JSON.stringify({ report, distinctProjections: fingerprints.size, duplicates }),
  );
});
