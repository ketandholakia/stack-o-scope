/** One-shot acquisition; labels are fixed in the hash-locked reservation before navigation. */
import { createHash } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import { chromium } from '@playwright/test';
import { isolatedCollector } from '../adapters/browser/injected-functions.ts';

const reservationBytes = await readFile(
  new URL('../docs/corpus/f04-negative-heldout-reservation.json', import.meta.url),
);
const reservationHash = createHash('sha256').update(reservationBytes).digest('hex');
if (reservationHash !== 'e16babece20b7c27de62dca68285fe6c24c5c1430cd191d4a8aadbe64a763aa2') {
  throw new Error('Reservation differs from the frozen precollection manifest');
}
const reservation = JSON.parse(reservationBytes);
if (reservation.status !== 'frozen-before-collection' || reservation.split !== 'held-out') {
  throw new Error('Reservation is not held-out and frozen');
}
const browserPath = process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH;
if (!browserPath) throw new Error('Specify the Chrome for Testing executable');
const browser = await chromium.launch({ executablePath: browserPath, headless: true });
const disposition = [];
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
        disposition.push({
          id: candidate.id,
          result: 'rejected-deployment',
          reason: 'non-200 or different host',
          status: response?.status(),
          origin: actual.origin,
        });
        continue;
      }
      const payload = await page.evaluate(isolatedCollector);
      const features = payload.features.sort((a, b) =>
        JSON.stringify(a).localeCompare(JSON.stringify(b)),
      );
      const artifact = JSON.stringify({ sources: payload.sources, features });
      const record = {
        id: candidate.id,
        split: 'held-out',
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
          'Preassigned attributed repository license covers code; only fixed recognized features and origin retained, never authored posts or page text.',
        collectedAt: '2026-11-04',
        groundTruthMethod:
          'Preassigned repository deployment/build and absence evidence, independent of collector and detector output',
        groundTruthEvidence: candidate.groundTruthEvidence,
        collectorRevision: 'f04-production-2026-11-04',
        ruleCatalogRevision: 'f04-1-29-enabled',
        sourceAvailability: payload.sources,
        sanitization:
          'Only origin and fixed recognized collector features; no HTML, text, raw paths, queries, form values, headers or cookies.',
        observableFeatures: features,
        fixtureArtifactHash: `sha256:${createHash('sha256').update(artifact).digest('hex')}`,
        reviewStatus: 'accepted-held-out',
      };
      await writeFile(
        new URL(`../docs/corpus/${candidate.id}.json`, import.meta.url),
        `${JSON.stringify(record, null, 2)}\n`,
        { flag: 'wx' },
      );
      disposition.push({
        id: candidate.id,
        result: 'collected-pending-independent-review',
        origin: actual.origin,
      });
    } catch (error) {
      disposition.push({
        id: candidate.id,
        result: 'rejected-deployment',
        reason: String(error).split('\n')[0].slice(0, 160),
      });
    } finally {
      await page.close();
    }
  }
} finally {
  await browser.close();
}
console.log(JSON.stringify({ reservationHash, disposition }));
