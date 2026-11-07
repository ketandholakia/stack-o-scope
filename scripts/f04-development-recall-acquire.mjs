/** One-shot development-only recall collection; preregistration bytes checked before browser navigation. */
import { createHash } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import { chromium } from '@playwright/test';
import { isolatedCollector } from '../adapters/browser/injected-functions.ts';

const supplement = process.argv[2] === '--supplement';
const astroSupplement = process.argv[2] === '--astro-supplement';
if (process.argv[2] && !supplement && !astroSupplement)
  throw new Error('Unknown acquisition option');
const bytes = await readFile(
  new URL(
    astroSupplement
      ? '../docs/corpus/f04-development-recall-astro-supplement.json'
      : supplement
        ? '../docs/corpus/f04-development-recall-supplement.json'
        : '../docs/corpus/f04-development-recall-reservation.json',
    import.meta.url,
  ),
);
const reservationHash = createHash('sha256').update(bytes).digest('hex');
if (
  reservationHash !==
  (astroSupplement
    ? '9a555254e1eff2ee4c8a3956aa4b02d6498b213b4d9f45cb5ce515e34c848c6a'
    : supplement
      ? 'a50455c91d6a64320cae33e38f06d06f82ed1662a59fb0e1426061c23632959a'
      : '391cad12647a28d20351da757e9d2899340d8888ef171134d263a29576102464')
) {
  throw new Error('Development recall reservation changed since freeze');
}
const reservation = JSON.parse(bytes);
if (reservation.status !== 'frozen-before-collection' || reservation.split !== 'development')
  throw new Error('Invalid reservation');
const executablePath = process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH;
if (!executablePath) throw new Error('Chrome for Testing executable required');
const browser = await chromium.launch({ executablePath, headless: true });
const dispositions = [];
try {
  for (const candidate of reservation.candidates) {
    const page = await browser.newPage();
    try {
      const response = await page.goto(candidate.url, {
        waitUntil: 'domcontentloaded',
        timeout: 18000,
      });
      const origin = new URL(page.url()).origin;
      if (response?.status() !== 200 || new URL(page.url()).host !== new URL(candidate.url).host) {
        dispositions.push({
          id: candidate.id,
          disposition: 'rejected',
          reason: 'non-200 or changed host',
          status: response?.status(),
          origin,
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
        split: 'development',
        technologyIds: candidate.positiveTechnologyIds,
        versionTruth: Object.fromEntries(
          candidate.positiveTechnologyIds.map((id) => [id, 'unknown']),
        ),
        sourceUrl: origin,
        registrableDomain: candidate.registrableDomain,
        sourceFamily: candidate.sourceFamily,
        licenseId: candidate.licenseId,
        licenseUrl: candidate.licenseEvidence,
        licenseEvidence:
          'Owner-attributed source/build and MIT code license; only recognized non-text technology features and origin retained.',
        collectedAt: '2026-11-04',
        groundTruthMethod:
          'Preregistered owner-attributed deployment and source build independent of collector/detector output',
        groundTruthEvidence: candidate.groundTruthEvidence,
        collectorRevision: reservation.collectorRevision,
        ruleCatalogRevision: reservation.catalogRevision,
        sourceAvailability: payload.sources,
        sanitization:
          'Only fixed recognized collector features and origin; no HTML, page text, arbitrary URL paths or queries, form inputs, cookies or headers.',
        observableFeatures: features,
        fixtureArtifactHash: `sha256:${createHash('sha256').update(artifact).digest('hex')}`,
        reviewStatus: 'accepted-development',
      };
      await writeFile(
        new URL(`../docs/corpus/${candidate.id}.json`, import.meta.url),
        `${JSON.stringify(record, null, 2)}\n`,
        { flag: 'wx' },
      );
      dispositions.push({
        id: candidate.id,
        disposition: 'collected-pending-source-review',
        origin,
        artifactHash: record.fixtureArtifactHash,
      });
    } catch (error) {
      dispositions.push({
        id: candidate.id,
        disposition: 'rejected',
        reason: String(error).split('\n')[0].slice(0, 160),
      });
    } finally {
      await page.close();
    }
  }
} finally {
  await browser.close();
}
console.log(JSON.stringify({ reservationHash, dispositions }));
