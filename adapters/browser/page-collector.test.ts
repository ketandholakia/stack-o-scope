import { Window } from 'happy-dom';
import { describe, expect, test } from 'vitest';
import { CollectorPayloadSchema } from '@stack-o-scope/shared';
import { collectPageEvidence } from './page-collector.js';

describe('bounded page evidence collection', () => {
  test('emits recognized tokens and marker presence only, never page canaries or arbitrary URLs', () => {
    const window = new Window({ url: 'https://example.test/private/path?canary=url-query-secret' });
    window.document.body.innerHTML = `
      <meta name="generator" content="WordPress 6.5.1">
      <meta name="generator" content="Joomla! - Open Source Content Management">
      <div id="__next" data-reactroot data-secret="DATA_ATTRIBUTE_CANARY" class="wp-block">PAGE_TEXT_CANARY</div>
      <div id="__nuxt">Nuxt root</div>
      <div id="___gatsby">Gatsby root</div>
      <div id="shopify-section-header" class="shopify-section">Shop wrapper</div>
      <input value="FORM_VALUE_CANARY">
      <script src="https://cdn.test/path-secret/jquery-3.7.1.min.js?asset=private"></script>
      <link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/bootstrap@5.3.8/dist/css/bootstrap.min.css?secret=yes">
      <script src="https://cdn.jsdelivr.net/npm/htmx.org@2.0.11/dist/htmx.min.js?token=private"></script>
      <script src="https://www.googletagmanager.com/gtm.js?id=GTM-PRIVATE123"></script>
      <script src="https://www.googletagmanager.com/gtag/js?id=G-PRIVATE123"></script>
      <script src="/wp-content/plugins/woocommerce/assets/js/frontend/woocommerce.js?ver=10.2.0"></script>
      <link rel="stylesheet" href="/wp-content/plugins/woocommerce/assets/css/woocommerce.css?ver=10.2.0">
    `;
    window.document.cookie = 'wordpress_logged_in_user=COOKIE_VALUE_CANARY';
    const payload = collectPageEvidence(
      window.document as unknown as Document,
      window.location.href,
    );
    const parsed = CollectorPayloadSchema.parse(payload);
    const serialized = JSON.stringify(parsed);

    expect(parsed.features).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          source: 'meta',
          key: 'generator',
          value: 'wordpress',
          version: '6.5.1',
        }),
        expect.objectContaining({ source: 'meta', key: 'generator', value: 'joomla' }),
        expect.objectContaining({ source: 'dom', key: 'marker', value: 'nextjs-root' }),
        expect.objectContaining({ source: 'dom', key: 'marker', value: 'nuxt-root' }),
        expect.objectContaining({ source: 'dom', key: 'marker', value: 'gatsby-root' }),
        expect.objectContaining({ source: 'css', key: 'marker', value: 'shopify-section' }),
        expect.objectContaining({
          source: 'script-url',
          key: 'asset',
          value: 'woocommerce-script',
        }),
        expect.objectContaining({
          source: 'resource-url',
          key: 'asset',
          value: 'woocommerce-style',
        }),
        expect.objectContaining({ source: 'html-marker', key: 'marker', value: 'react-root' }),
        expect.objectContaining({ source: 'css', key: 'marker', value: 'wordpress-block' }),
        expect.objectContaining({ source: 'script-url', key: 'asset', value: 'jquery' }),
        expect.objectContaining({
          source: 'resource-url',
          key: 'asset',
          value: 'bootstrap',
          version: '5.3.8',
        }),
        expect.objectContaining({
          source: 'script-url',
          key: 'asset',
          value: 'htmx',
          version: '2.0.11',
        }),
        expect.objectContaining({
          source: 'script-url',
          key: 'asset',
          value: 'google-tag-manager',
        }),
        expect.objectContaining({ source: 'script-url', key: 'asset', value: 'google-tag' }),
        expect.objectContaining({
          source: 'cookie-name',
          key: 'name',
          value: 'wordpress-auth-cookie',
        }),
      ]),
    );
    for (const canary of [
      'PAGE_TEXT_CANARY',
      'FORM_VALUE_CANARY',
      'COOKIE_VALUE_CANARY',
      'DATA_ATTRIBUTE_CANARY',
      'path-secret',
      'url-query-secret',
      'asset=private',
      'secret=yes',
      'jquery-3.7.1',
      '/npm/bootstrap@',
      'GTM-PRIVATE123',
      'G-PRIVATE123',
      'wp-content/plugins/woocommerce/assets',
      'ver=10.2.0',
    ])
      expect(serialized).not.toContain(canary);
    expect(parsed.sources.header).toBe('unavailable');
    expect(parsed.sources['js-global']).toBe('unavailable');
    window.happyDOM.abort();
  });

  test('honors feature/node/time limits and marks truncated sources', () => {
    const window = new Window({ url: 'https://example.test' });
    window.document.body.innerHTML = '<div data-reactroot></div><div data-v-app></div>';
    const result = collectPageEvidence(
      window.document as unknown as Document,
      window.location.href,
      {
        maxNodes: 2,
        maxFeatures: 1,
        maxBytes: 64,
        maxDurationMs: 500,
      },
    );
    expect(result.features.length).toBeLessThanOrEqual(1);
    expect(Object.values(result.sources)).toContain('truncated');
    expect(CollectorPayloadSchema.safeParse(result).success).toBe(true);
    window.happyDOM.abort();
  });

  test('recognizes only fixed-length Drupal session cookie names', () => {
    const window = new Window({ url: 'https://example.test' });
    // sess + 12 hex matched the previous loose pattern and must no longer match.
    window.document.cookie = 'sessabcdefgh=OLD_PATTERN_CANARY';
    window.document.cookie = `SESS${'a'.repeat(32)}=COOKIE_VALUE_CANARY`;
    window.document.cookie = `SSESS${'b'.repeat(32)}=COOKIE_VALUE_CANARY`;
    window.document.cookie = `SESS${'c'.repeat(31)}=TOO_SHORT_CANARY`;
    const result = collectPageEvidence(
      window.document as unknown as Document,
      window.location.href,
    );
    // SESS... and SSESS... dedupe to the single fixed token; loose/short names emit nothing.
    expect(result.features).toEqual([
      { source: 'cookie-name', key: 'name', value: 'drupal-session-cookie' },
    ]);
    expect(JSON.stringify(result)).not.toContain('OLD_PATTERN_CANARY');
    expect(JSON.stringify(result)).not.toContain('TOO_SHORT_CANARY');
    window.happyDOM.abort();
  });

  test('ignores unknown generator strings and oversized URL/meta attributes without retaining them', () => {
    const window = new Window({ url: 'https://example.test' });
    const secret = 'RAW_META_CANARY_' + 'x'.repeat(400);
    window.document.head.innerHTML = `<meta name="generator" content="${secret}">`;
    window.document.body.innerHTML = `<script src="/${'z'.repeat(2200)}?RAW_URL_CANARY"></script>`;
    const result = collectPageEvidence(
      window.document as unknown as Document,
      window.location.href,
    );
    expect(result.features).toEqual([]);
    expect(JSON.stringify(result)).not.toContain('RAW_META_CANARY');
    expect(JSON.stringify(result)).not.toContain('RAW_URL_CANARY');
    expect(result.sources.meta).toBe('truncated');
    expect(result.sources['script-url']).toBe('truncated');
    window.happyDOM.abort();
  });
});
