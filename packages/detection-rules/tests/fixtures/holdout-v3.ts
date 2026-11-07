/** Fresh independent evaluation set authored after the frozen v2 Bootstrap false positive. */
import type { HoldoutCase } from './holdout-v2.js';

export const holdoutV3: readonly HoldoutCase[] = [
  {
    name: 'WordPress institutional news page',
    markup:
      '<!doctype html><html><head><title>Research bulletin</title><meta name="generator" content="WordPress 6.8.3"></head><body><header>Institute</header><article><h1>Research bulletin</h1></article></body></html>',
    expected: ['wordpress'],
    kind: 'positive',
    expectedVersions: { wordpress: '6.8.3' },
  },
  {
    name: 'Joomla events listing',
    markup:
      '<!doctype html><html><head><meta name="generator" content="Joomla! - Open Source Content Management"><title>Public events</title></head><body><nav>Calendar</nav><main><h1>Public events</h1></main></body></html>',
    expected: ['joomla'],
    kind: 'positive',
  },
  {
    name: 'jQuery loaded from its project download host',
    markup:
      '<!doctype html><html><head><title>Help desk</title></head><body><main>Frequently asked questions</main><script src="https://code.jquery.com/jquery-3.7.2.min.js"></script></body></html>',
    expected: ['jquery'],
    kind: 'positive',
  },
  {
    name: 'Bootstrap official jsDelivr stylesheet convention',
    markup:
      '<!doctype html><html><head><title>Starter page</title><link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/bootstrap@5.3.8/dist/css/bootstrap.min.css"></head><body><main>Starter page</main></body></html>',
    expected: ['bootstrap'],
    kind: 'positive',
    expectedVersions: { bootstrap: '5.3.8' },
  },
  {
    name: 'Vue-mounted product configurator',
    markup:
      '<!doctype html><html><head><title>Configurator</title></head><body><main><div data-v-app><h1>Configurator</h1><button>Preview</button></div></main></body></html>',
    expected: ['vue'],
    kind: 'positive',
  },
  {
    name: 'Next Pages Router article shell',
    markup:
      '<!doctype html><html><head><title>Article</title><script src="/_next/static/chunks/pages/article-4e61f.js"></script></head><body><div id="__next"><article><h1>Article</h1></article></div></body></html>',
    expected: ['nextjs'],
    kind: 'positive',
  },
  {
    name: 'GTM container on a campaign landing page',
    markup:
      '<!doctype html><html><head><title>Campaign</title><script src="https://www.googletagmanager.com/gtm.js?id=GTM-Q7W8E9"></script></head><body><main>Campaign information</main></body></html>',
    expected: ['google-tag-manager'],
    kind: 'positive',
  },
  {
    name: 'Google tag configured with an Ads destination identifier',
    markup:
      '<!doctype html><html><head><title>Appointment service</title><script src="https://www.googletagmanager.com/gtag/js?id=AW-987654321"></script></head><body><main>Appointment service</main></body></html>',
    expected: ['google-tag'],
    kind: 'positive',
  },
  {
    name: 'WordPress publication with Bootstrap and jQuery assets',
    markup:
      '<!doctype html><html><head><meta name="generator" content="WordPress 6.8.4"><link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/bootstrap@5.3.8/dist/css/bootstrap.min.css"></head><body><article>Publication</article><script src="/static/jquery-3.7.2.min.js"></script></body></html>',
    expected: ['wordpress', 'jquery', 'bootstrap'],
    kind: 'mixed',
    expectedVersions: { wordpress: '6.8.4', bootstrap: '5.3.8' },
  },
  {
    name: 'Vue customer dashboard with shared vendor assets',
    markup:
      '<!doctype html><html><head><link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/bootstrap@5.3.8/dist/css/bootstrap.min.css"></head><body><div data-v-app><h1>Customer dashboard</h1></div><script src="/vendor/jquery-3.7.2.min.js"></script></body></html>',
    expected: ['vue', 'jquery', 'bootstrap'],
    kind: 'mixed',
    expectedVersions: { bootstrap: '5.3.8' },
  },
  {
    name: 'plain public-information article mentioning technology names',
    markup:
      '<!doctype html><html><head><title>Web platform overview</title><meta name="description" content="WordPress Joomla and Bootstrap history"></head><body><main><p>Vue, Next.js, jQuery, React, Shopify and Google Tag Manager are examples discussed here.</p></main></body></html>',
    expected: [],
    kind: 'absent',
  },
  {
    name: 'generic stylesheet basename on an unrelated asset origin',
    markup:
      '<!doctype html><html><head><link rel="stylesheet" href="https://assets.example.test/css/bootstrap.min.css"></head><body><main>Partner theme assets</main></body></html>',
    expected: [],
    kind: 'misleading',
  },
  {
    name: 'Bootstrap package URL with unsupported prerelease spelling',
    markup:
      '<!doctype html><html><head><link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/bootstrap@5.4.0-beta/dist/css/bootstrap.min.css"></head><body><main>Preview</main></body></html>',
    expected: [],
    kind: 'misleading',
  },
  {
    name: 'package JavaScript bundle is not the Bootstrap stylesheet signature',
    markup:
      '<!doctype html><html><head></head><body><script src="https://cdn.jsdelivr.net/npm/bootstrap@5.3.8/dist/js/bootstrap.bundle.min.js"></script></body></html>',
    expected: [],
    kind: 'misleading',
  },
  {
    name: 'description text and invalid Google vendor hosts',
    markup:
      '<!doctype html><html><head><meta name="description" content="Google tag and GTM setup guide"></head><body><script src="https://www.googletagmanager.com.evil.test/gtm.js?id=GTM-FAKE"></script><script src="https://google-tagmanager.com/gtag/js?id=G-FAKE"></script></body></html>',
    expected: [],
    kind: 'misleading',
  },
  {
    name: 'framework terms and noncanonical Joomla generator in prose',
    markup:
      '<!doctype html><html><head><meta name="generator" content="Joomla! Community Management"></head><body><main><p>Next.js, Vue, and Angular are compared.</p></main></body></html>',
    expected: [],
    kind: 'misleading',
  },
  {
    name: 'similar script names and root IDs do not match framework signatures',
    markup:
      '<!doctype html><html><head><script src="/static/jqueryish-3.7.2.min.js"></script></head><body><div id="nextjs"></div><div data-v-app-copy></div><main>Plain document</main></body></html>',
    expected: [],
    kind: 'misleading',
  },
  {
    name: 'Google loaders under unrelated paths are not recognized',
    markup:
      '<!doctype html><html><head><script src="https://www.googletagmanager.com/gtm-preview.js?id=GTM-123"></script><script src="https://www.googletagmanager.com/gtag/preview.js?id=G-123"></script></head><body><main>Example documentation</main></body></html>',
    expected: [],
    kind: 'misleading',
  },
  {
    name: 'empty page remains absent',
    markup: '<!doctype html><html><head><title>Blank</title></head><body></body></html>',
    expected: [],
    kind: 'absent',
  },
  {
    name: 'mixed text only without browser-observable assets',
    markup:
      '<!doctype html><html><head><title>Architecture notes</title></head><body><h1>Architecture notes</h1><p>WordPress with Vue, Next.js, Bootstrap and Google tag.</p></body></html>',
    expected: [],
    kind: 'absent',
  },
] as const satisfies readonly HoldoutCase[];
