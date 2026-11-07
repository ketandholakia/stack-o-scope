import { createHash } from 'node:crypto';
import { readFile, readdir } from 'node:fs/promises';
import { resolve } from 'node:path';
import { expect, test } from 'vitest';
import { CollectorPayloadSchema } from '@stack-o-scope/shared';
import { detectionEngine, type EvidenceSnapshot } from '@stack-o-scope/detection-engine';
import { productionRuleRegistry } from '../src/index.js';

type CorpusRecord = {
  id: string;
  split: 'development' | 'held-out';
  technologyIds: string[];
  versionTruth: Record<string, string>;
  sourceUrl: string;
  registrableDomain: string;
  sourceFamily: string;
  licenseId: string;
  licenseUrl: string;
  licenseEvidence: string;
  collectedAt: string;
  groundTruthMethod: string;
  groundTruthEvidence: string[];
  collectorRevision: string;
  ruleCatalogRevision: string;
  sourceAvailability: EvidenceSnapshot['sources'];
  observableFeatures: Array<{ source: string; key: string; value: string; version?: string }>;
  fixtureArtifactHash: string;
  reviewStatus: string;
};

async function records() {
  const directory = resolve('docs/corpus');
  const filenames = (await readdir(directory))
    .filter((name) => /^f04-(dev|hold)-\d{4}\.json$/.test(name))
    .sort();
  return Promise.all(
    filenames.map(
      async (name) => JSON.parse(await readFile(resolve(directory, name), 'utf8')) as CorpusRecord,
    ),
  );
}

test('independent records are hashed, sanitized, licensed and split by independent domain/source lineage', async () => {
  const data = await records();
  expect(data).toHaveLength(18);
  expect(data.filter((r) => r.split === 'development')).toHaveLength(8);
  expect(data.filter((r) => r.split === 'held-out')).toHaveLength(10);
  const domains = new Set<string>();
  const families = new Set<string>();
  const ids = new Set<string>();
  for (const record of data) {
    expect(ids.has(record.id)).toBe(false);
    ids.add(record.id);
    expect(domains.has(record.registrableDomain)).toBe(false);
    domains.add(record.registrableDomain);
    expect(families.has(record.sourceFamily)).toBe(false);
    families.add(record.sourceFamily);
    expect(record.sourceUrl).toBe(new URL(record.sourceUrl).origin);
    expect(record.registrableDomain).not.toMatch(/localhost|127\.0\.0\.1/);
    expect(record.licenseId).toMatch(/^(MIT|MIT-code; posts-all-rights-reserved|CC-BY-3\.0)$/);
    expect(record.licenseUrl).toMatch(/^https:\/\//);
    expect(record.licenseEvidence.length).toBeGreaterThan(40);
    expect(record.groundTruthMethod).toBeTruthy();
    expect(record.groundTruthEvidence.length).toBeGreaterThanOrEqual(2);
    expect(record.collectedAt).toMatch(/^\d{4}-\d\d-\d\d$/);
    expect(record.collectorRevision).toBeTruthy();
    expect(record.ruleCatalogRevision).toBeTruthy();
    expect(Object.keys(record.versionTruth).sort()).toEqual([...record.technologyIds].sort());
    expect(record.reviewStatus).toBe(
      record.split === 'held-out' ? 'accepted-held-out' : 'accepted-development',
    );
    expect(JSON.stringify(record)).not.toMatch(/PRIVATE|CANARY|data-site|<script|<html|\?[^" ]+/i);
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
  }
  expect(new Set(data.flatMap((record) => record.technologyIds)).size).toBeGreaterThanOrEqual(5);
});

test('independent evaluation preserves misses and reports held-out aggregate separately', async () => {
  const data = await records();
  const reservationBytes = await readFile(
    resolve('docs/corpus/f04-negative-heldout-reservation.json'),
  );
  expect(createHash('sha256').update(reservationBytes).digest('hex')).toBe(
    'e16babece20b7c27de62dca68285fe6c24c5c1430cd191d4a8aadbe64a763aa2',
  );
  const reservation = JSON.parse(reservationBytes.toString()) as {
    split: string;
    status: string;
    candidates: Array<{
      id: string;
      registrableDomain: string;
      sourceFamily: string;
      labels: Array<{
        technologyId: string;
        class: string;
        absenceBasis: string;
        confounder?: string;
      }>;
    }>;
  };
  expect(reservation.status).toBe('frozen-before-collection');
  expect(reservation.split).toBe('held-out');
  expect(reservation.candidates).toHaveLength(3);
  const followupBytes = await readFile(
    resolve('docs/corpus/f04-negative-followup-reservation.json'),
  );
  expect(createHash('sha256').update(followupBytes).digest('hex')).toBe(
    '4179e064cb004d8d68612b816c58f30aebcd170a8d0f70a50d782b61e656e135',
  );
  const followup = JSON.parse(followupBytes.toString()) as {
    status: string;
    candidates: Array<{
      id: string;
      split: 'development' | 'held-out';
      registrableDomain: string;
      sourceFamily: string;
      labels: Array<{
        technologyId: string;
        class: string;
        absenceBasis: string;
        confounder?: string;
      }>;
    }>;
  };
  expect(followup.status).toBe('frozen-before-collection');
  expect(followup.candidates).toHaveLength(3);
  expect(followup.candidates.filter((item) => item.split === 'held-out')).toHaveLength(2);
  expect(
    followup.candidates
      .flatMap((item) => item.labels)
      .filter((label) => label.class === 'ordinary-negative'),
  ).toHaveLength(2);
  expect(
    followup.candidates
      .flatMap((item) => item.labels)
      .filter((label) => label.class === 'hard-negative'),
  ).toHaveLength(4);
  const disposition = JSON.parse(
    await readFile(resolve('docs/corpus/f04-negative-followup-disposition.json'), 'utf8'),
  ) as {
    reservationHash: string;
    deployments: Array<{ id: string; status: string; artifactHash: string }>;
    labels: Array<{
      recordId: string;
      technologyId: string;
      class: string;
      status: string;
      evidence: string[];
    }>;
    rejectedProposals: unknown[];
    unresolvedProposals: unknown[];
  };
  expect(disposition.reservationHash).toBe(
    `sha256:${createHash('sha256').update(followupBytes).digest('hex')}`,
  );
  expect(disposition.deployments.map((entry) => entry.id).sort()).toEqual(
    followup.candidates.map((candidate) => candidate.id).sort(),
  );
  expect(disposition.rejectedProposals).toEqual([]);
  expect(disposition.unresolvedProposals).toEqual([]);
  expect(disposition.labels).toHaveLength(6);
  expect(
    new Set(disposition.labels.map((label) => `${label.recordId}:${label.technologyId}`)).size,
  ).toBe(6);
  const negatives = JSON.parse(
    await readFile(resolve('docs/corpus/f04-negative-development.json'), 'utf8'),
  ) as {
    split: string;
    labels: Array<{
      recordId: string;
      technologyId: string;
      class: string;
      groundTruthEvidence: string[];
      basis: string;
    }>;
  };
  expect(negatives.split).toBe('development');
  expect(negatives.labels).toHaveLength(8);
  expect(new Set(negatives.labels.map((label) => label.technologyId)).size).toBeGreaterThanOrEqual(
    5,
  );
  expect(negatives.labels.filter((label) => label.class === 'ordinary-negative')).toHaveLength(5);
  expect(negatives.labels.filter((label) => label.class === 'hard-negative')).toHaveLength(3);
  expect(
    new Set(negatives.labels.map((label) => `${label.recordId}:${label.technologyId}`)).size,
  ).toBe(8);
  const summaries = {
    development: {
      tp: 0,
      fn: 0,
      fp: 0,
      tn: 0,
      ordinaryFp: 0,
      ordinaryTn: 0,
      hardFp: 0,
      hardTn: 0,
      fpUnlabeled: 0,
      observablePositives: 0,
    },
    'held-out': {
      tp: 0,
      fn: 0,
      fp: 0,
      tn: 0,
      ordinaryFp: 0,
      ordinaryTn: 0,
      hardFp: 0,
      hardTn: 0,
      fpUnlabeled: 0,
      observablePositives: 0,
    },
  };
  const originalDevelopmentMisses = new Map<string, string[]>();
  for (const record of data) {
    const capturedAt = `${record.collectedAt}T12:00:00.000Z`;
    const payload = CollectorPayloadSchema.parse({
      sources: record.sourceAvailability,
      features: record.observableFeatures,
    });
    const snapshot: EvidenceSnapshot = {
      schemaVersion: 1,
      scanId: record.id,
      origin: record.sourceUrl,
      capturedAt,
      sources: payload.sources,
      features: payload.features.map((feature, index) => ({
        ...feature,
        id: `${record.id}-feature-${index}`,
        observedAt: capturedAt,
      })),
    };
    const found = new Set(
      detectionEngine
        .detect(snapshot, productionRuleRegistry.rules, {
          detectedAt: capturedAt,
          catalogVersion: productionRuleRegistry.catalogVersion,
          durationMs: 1,
        })
        .detections.map((finding) => finding.technology.id),
    );
    const summary = summaries[record.split];
    if (record.split === 'development') {
      if (Number(record.id.slice(-4)) <= 5) {
        originalDevelopmentMisses.set(
          record.id,
          record.technologyIds.filter((id) => !found.has(id)),
        );
      }
    }
    for (const id of record.technologyIds) {
      const candidate = productionRuleRegistry.rules.find((rule) => rule.technology.id === id);
      if (
        candidate?.conditions.every(
          (condition) => record.sourceAvailability[condition.source] === 'available',
        )
      )
        summary.observablePositives++;
      if (found.has(id)) summary.tp++;
      else summary.fn++;
    }
    for (const label of negatives.labels.filter((item) => item.recordId === record.id)) {
      expect(record.split).toBe('development');
      expect(['ordinary-negative', 'hard-negative']).toContain(label.class);
      expect(record.technologyIds).not.toContain(label.technologyId);
      expect(label.groundTruthEvidence).toHaveLength(3);
      expect(label.basis.length).toBeGreaterThan(80);
      expect(
        productionRuleRegistry.rules.some(
          (rule) => rule.enabled && rule.technology.id === label.technologyId,
        ),
      ).toBe(true);
      const negativeRule = productionRuleRegistry.rules.find(
        (rule) => rule.technology.id === label.technologyId,
      );
      expect(
        negativeRule?.conditions.every(
          (condition) => record.sourceAvailability[condition.source] === 'available',
        ),
      ).toBe(true);
      if (found.has(label.technologyId)) {
        summaries.development.fp++;
        if (label.class === 'hard-negative') summaries.development.hardFp++;
        else summaries.development.ordinaryFp++;
      } else {
        summaries.development.tn++;
        if (label.class === 'hard-negative') summaries.development.hardTn++;
        else summaries.development.ordinaryTn++;
      }
    }
    const reserved = reservation.candidates.find((item) => item.id === record.id);
    if (reserved) {
      expect(record.split).toBe('held-out');
      expect(record.registrableDomain).toBe(reserved.registrableDomain);
      expect(record.sourceFamily).toBe(reserved.sourceFamily);
      for (const label of reserved.labels) {
        expect(record.technologyIds).not.toContain(label.technologyId);
        expect(label.absenceBasis.length).toBeGreaterThan(45);
        if (label.class === 'hard-negative') expect(label.confounder?.length).toBeGreaterThan(45);
        else expect(label.class).toBe('ordinary-negative');
        const negativeRule = productionRuleRegistry.rules.find(
          (rule) => rule.technology.id === label.technologyId,
        );
        expect(negativeRule?.enabled).toBe(true);
        expect(
          negativeRule?.conditions.every(
            (condition) => record.sourceAvailability[condition.source] === 'available',
          ),
        ).toBe(true);
        if (found.has(label.technologyId)) {
          summaries['held-out'].fp++;
          if (label.class === 'hard-negative') summaries['held-out'].hardFp++;
          else summaries['held-out'].ordinaryFp++;
        } else {
          summaries['held-out'].tn++;
          if (label.class === 'hard-negative') summaries['held-out'].hardTn++;
          else summaries['held-out'].ordinaryTn++;
        }
      }
    }
    const followupCandidate = followup.candidates.find((item) => item.id === record.id);
    if (followupCandidate) {
      const deploymentDisposition = disposition.deployments.find((item) => item.id === record.id);
      expect(deploymentDisposition?.status).toBe('accepted');
      expect(deploymentDisposition?.artifactHash).toBe(record.fixtureArtifactHash);
      expect(record.split).toBe(followupCandidate.split);
      expect(record.registrableDomain).toBe(followupCandidate.registrableDomain);
      expect(record.sourceFamily).toBe(followupCandidate.sourceFamily);
      for (const label of followupCandidate.labels) {
        const qualification = disposition.labels.find(
          (item) => item.recordId === record.id && item.technologyId === label.technologyId,
        );
        expect(qualification?.class).toBe(label.class);
        expect(qualification?.status).toBe('accepted');
        expect(qualification?.evidence.length).toBeGreaterThanOrEqual(3);
        expect(record.technologyIds).not.toContain(label.technologyId);
        expect(label.absenceBasis.length).toBeGreaterThan(55);
        if (label.class === 'hard-negative') expect(label.confounder?.length).toBeGreaterThan(55);
        else expect(label.class).toBe('ordinary-negative');
        const negativeRule = productionRuleRegistry.rules.find(
          (rule) => rule.technology.id === label.technologyId,
        );
        expect(negativeRule?.enabled).toBe(true);
        expect(
          negativeRule?.conditions.every(
            (condition) => record.sourceAvailability[condition.source] === 'available',
          ),
        ).toBe(true);
        if (found.has(label.technologyId)) {
          summary.fp++;
          if (label.class === 'hard-negative') summary.hardFp++;
          else summary.ordinaryFp++;
        } else {
          summary.tn++;
          if (label.class === 'hard-negative') summary.hardTn++;
          else summary.ordinaryTn++;
        }
      }
    }
    summary.fpUnlabeled += [...found].filter((id) => !record.technologyIds.includes(id)).length;
  }
  console.info('F04_INDEPENDENT_CHECKPOINT', JSON.stringify(summaries));
  // Baseline of the original catalog, not a criterion for future revisions or a held-out tuning target.
  expect(Object.fromEntries(originalDevelopmentMisses)).toEqual({
    'f04-dev-0001': [],
    'f04-dev-0002': ['nextjs'],
    'f04-dev-0003': [],
    'f04-dev-0004': [],
    'f04-dev-0005': ['astro'],
  });
  expect(summaries).toEqual({
    development: {
      tp: 5,
      fn: 4,
      fp: 0,
      tn: 10,
      ordinaryFp: 0,
      ordinaryTn: 5,
      hardFp: 0,
      hardTn: 5,
      fpUnlabeled: 0,
      observablePositives: 9,
    },
    'held-out': {
      tp: 3,
      fn: 7,
      fp: 0,
      tn: 10,
      ordinaryFp: 0,
      ordinaryTn: 5,
      hardFp: 0,
      hardTn: 5,
      fpUnlabeled: 1,
      observablePositives: 10,
    },
  });
  // Unattributed positives are not certified false positives, and missing negative labels cannot yield TN/FPR.
  expect(summaries.development.tp + summaries.development.fn).toBe(9);
  expect(summaries['held-out'].tp + summaries['held-out'].fn).toBe(10);
});
