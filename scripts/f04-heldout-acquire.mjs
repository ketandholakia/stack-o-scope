/** One-shot held-out acquisition. Do not use its observations to change catalog rules. */
import { createHash } from 'node:crypto';
import { writeFile } from 'node:fs/promises';
import { chromium } from '@playwright/test';
import { isolatedCollector } from '../adapters/browser/injected-functions.ts';

const browserPath = process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH;
if (!browserPath) throw new Error('Chrome for Testing executable must be specified');
// Domains and independently established labels fixed before any of these pages were collected.
const candidates = [
  {
    id: 'f04-hold-0001',
    url: 'https://arash.codes',
    domain: 'arash.codes',
    family: 'arashnrim-website-source-and-deployment',
    ids: ['astro'],
    license: 'MIT',
    repo: 'https://github.com/arashnrim/website',
    licensePath: 'LICENSE.md',
    truth: ['README.md', 'package.json'],
    evidence:
      'Author identifies this as the deployed Astro personal website; package manifest declares Astro and build script.',
  },
  {
    id: 'f04-hold-0002',
    url: 'https://v4.brittanychiang.com',
    domain: 'brittanychiang.com',
    family: 'bchiang7-v4-source-and-deployment',
    ids: ['gatsby'],
    license: 'MIT',
    repo: 'https://github.com/bchiang7/v4',
    truth: ['README.md', 'package.json'],
    evidence:
      'The v4 repository homepage points to the separate v4 deployment; README attributes its Gatsby build.',
  },
  {
    id: 'f04-hold-0003',
    url: 'https://octopus-app-ukjl6.ondigitalocean.app',
    domain: 'octopus-app-ukjl6.ondigitalocean.app',
    family: 'jennifert-nextjs-site-source-and-deployment',
    ids: ['nextjs'],
    license: 'MIT',
    repo: 'https://github.com/jennifert/nextjs-site',
    truth: ['README.md', 'package.json'],
    evidence:
      'Repository homepage assigns this DigitalOcean deployment; README and manifest identify Next.js static build. No CC BY-NC-SA content retained.',
  },
  {
    id: 'f04-hold-0004',
    url: 'https://ecapture.cc',
    domain: 'ecapture.cc',
    family: 'gojue-ecapture-site-source-and-deployment',
    ids: ['vue'],
    license: 'MIT',
    repo: 'https://github.com/gojue/ecapture.cc',
    branch: 'master',
    truth: ['README.md', 'package.json'],
    evidence:
      'Official site README identifies this domain and VitePress/Vue 3 build; manifest confirms dependency.',
  },
  {
    id: 'f04-hold-0005',
    url: 'https://30daysof.github.io/astro-starlight-ghpages/',
    domain: '30daysof.github.io',
    family: '30daysof-starlight-source-and-deployment',
    ids: ['astro'],
    license: 'MIT',
    repo: 'https://github.com/30DaysOf/astro-starlight-ghpages',
    truth: ['README.md', 'website/package.json'],
    evidence:
      'Repository README explicitly links its own GitHub Pages deployment and documents its Astro Starlight build; license covers source, no prose copied.',
  },
];
const browser = await chromium.launch({ executablePath: browserPath, headless: true });
const summary = [];
try {
  for (const candidate of candidates) {
    const page = await browser.newPage();
    try {
      const response = await page.goto(candidate.url, {
        waitUntil: 'domcontentloaded',
        timeout: 18000,
      });
      const actual = new URL(page.url());
      if (response?.status() !== 200 || actual.host !== new URL(candidate.url).host) {
        summary.push({
          id: candidate.id,
          disposition: 'rejected',
          reason: 'non-200 or redirected outside assigned host',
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
        technologyIds: candidate.ids,
        versionTruth: Object.fromEntries(candidate.ids.map((id) => [id, 'unknown'])),
        sourceUrl: new URL(candidate.url).origin,
        registrableDomain: candidate.domain,
        sourceFamily: candidate.family,
        licenseId: candidate.license,
        licenseUrl: `${candidate.repo}/blob/${candidate.branch ?? 'main'}/${candidate.licensePath ?? 'LICENSE'}`,
        licenseEvidence: `${candidate.evidence} Repository code is MIT licensed; only origin and sanitized features retained.`,
        collectedAt: '2026-11-04',
        groundTruthMethod:
          'Preassigned repository deployment and source/build attribution, independent of collector output',
        groundTruthEvidence: candidate.truth.map(
          (name) => `${candidate.repo}/blob/${candidate.branch ?? 'main'}/${name}`,
        ),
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
      summary.push({ id: candidate.id, disposition: 'accepted-held-out', origin: actual.origin });
    } catch (error) {
      summary.push({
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
console.log(JSON.stringify(summary));
