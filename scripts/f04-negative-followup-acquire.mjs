/** One-shot F04 acquisition: hash-locked manifest, no detector calls or raw page retention. */
import { createHash } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import { chromium } from '@playwright/test';
import { isolatedCollector } from '../adapters/browser/injected-functions.ts';

const bytes = await readFile(
  new URL('../docs/corpus/f04-negative-followup-reservation.json', import.meta.url),
);
const hash = createHash('sha256').update(bytes).digest('hex');
if (hash !== '4179e064cb004d8d68612b816c58f30aebcd170a8d0f70a50d782b61e656e135') {
  throw new Error('Precollection reservation hash mismatch');
}
const reservation = JSON.parse(bytes);
if (reservation.status !== 'frozen-before-collection') throw new Error('Reservation not frozen');
const browserPath = process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH;
if (!browserPath) throw new Error('Chrome for Testing executable required');
const browser = await chromium.launch({ executablePath: browserPath, headless: true });
const dispositions = [];
try {
  for (const candidate of reservation.candidates) {
    const page = await browser.newPage();
    try {
      const response = await page.goto(candidate.url, {
        waitUntil: 'domcontentloaded',
        timeout: 18000,
      });
      const actual = new URL(page.url());
      if (response?.status() !== 200 || actual.host !== new URL(candidate.url).host) {
        dispositions.push({
          id: candidate.id,
          status: 'rejected-deployment',
          reason: 'non-200 or changed host',
          httpStatus: response?.status(),
          origin: actual.origin,
        });
        continue;
      }
      const payload = await page.evaluate(isolatedCollector);
      const features = payload.features.sort((a, b) =>
        JSON.stringify(a).localeCompare(JSON.stringify(b)),
      );
      const projection = JSON.stringify({ sources: payload.sources, features });
      const record = {
        id: candidate.id,
        split: candidate.split,
        technologyIds: candidate.positiveTechnologyIds,
        versionTruth: Object.fromEntries(
          candidate.positiveTechnologyIds.map((id) => [id, 'unknown']),
        ),
        sourceUrl: new URL(candidate.url).origin,
        registrableDomain: candidate.registrableDomain,
        sourceFamily: candidate.sourceFamily,
        licenseId: candidate.licenseId,
        licenseUrl: candidate.licenseEvidence,
        licenseEvidence:
          'Preassigned attributed repository/build and code license; only origin and allowlisted non-text technology features retained.',
        collectedAt: '2026-11-04',
        groundTruthMethod:
          'Frozen repository deployment/build attribution independent of collector and detector output',
        groundTruthEvidence: candidate.groundTruthEvidence,
        collectorRevision: reservation.collectorRevision,
        ruleCatalogRevision: reservation.catalogRevision,
        sourceAvailability: payload.sources,
        sanitization:
          'Only origin and recognized collector features; no HTML, page text, arbitrary paths, queries, headers, form inputs or cookie values.',
        observableFeatures: features,
        fixtureArtifactHash: `sha256:${createHash('sha256').update(projection).digest('hex')}`,
        reviewStatus: candidate.split === 'held-out' ? 'accepted-held-out' : 'accepted-development',
      };
      await writeFile(
        new URL(`../docs/corpus/${candidate.id}.json`, import.meta.url),
        `${JSON.stringify(record, null, 2)}\n`,
        { flag: 'wx' },
      );
      dispositions.push({
        id: candidate.id,
        status: 'collected-pending-independent-review',
        origin: actual.origin,
        artifactHash: record.fixtureArtifactHash,
      });
    } catch (error) {
      dispositions.push({
        id: candidate.id,
        status: 'rejected-deployment',
        reason: String(error).split('\n')[0].slice(0, 160),
      });
    } finally {
      await page.close();
    }
  }
} finally {
  await browser.close();
}
console.log(JSON.stringify({ reservationHash: hash, dispositions }));
