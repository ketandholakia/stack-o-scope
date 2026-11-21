import {
  MAX_EVIDENCE_BYTES,
  MAX_EVIDENCE_FEATURES,
  type CollectedFeature,
  type EvidenceSource,
  type EvidenceSourceStatus,
} from '@stack-o-scope/shared';

type Source = EvidenceSource;
type SourceStatus = EvidenceSourceStatus;

const MAX_NODES = 10_000;
const MAX_RESOURCES = 500;
const MAX_COOKIE_PAIRS = 100;
const MAX_COOKIE_BYTES = 8 * 1024;
const MAX_ATTRIBUTE_CHARS = 2_048;
const MAX_META_CHARS = 320;
const MAX_COLLECT_MS = 500;

const ROOT_IDS: Readonly<Record<string, string>> = {
  __next: 'nextjs-root',
  __nuxt: 'nuxt-root',
  ___gatsby: 'gatsby-root',
  wpadminbar: 'wordpress-admin-bar',
};
const PRESENCE_ATTRIBUTES: ReadonlyArray<readonly [string, string]> = [
  ['data-reactroot', 'react-root'],
  ['data-v-app', 'vue-root'],
  ['ng-version', 'angular-root'],
];
const CSS_MARKERS: ReadonlyArray<readonly [string, string]> = [
  ['wp-block', 'wordpress-block'],
  ['shopify-section', 'shopify-section'],
];
const GENERATORS: ReadonlyArray<readonly [RegExp, string]> = [
  [/^wordpress(?:\s+([0-9]+(?:\.[0-9]+){0,3}))?$/i, 'wordpress'],
  [/^drupal(?:\s+([0-9]+(?:\.[0-9]+){0,3}))?(?:\s+\(https:\/\/www\.drupal\.org\))?$/i, 'drupal'],
  [
    /^joomla(?:!\s*-\s*open source content management|!?)(?:\s+([0-9]+(?:\.[0-9]+){0,3}))?$/i,
    'joomla',
  ],
  [/^ghost(?:\s+([0-9]+(?:\.[0-9]+){0,3}))?$/i, 'ghost'],
  [/^webflow(?:\s+([0-9]+(?:\.[0-9]+){0,3}))?$/i, 'webflow'],
  [/^squarespace(?:\s+([0-9]+(?:\.[0-9]+){0,3}))?$/i, 'squarespace'],
  [/^wix\.com website builder$/i, 'wix'],
  [/^typo3(?: cms)?(?:\s+([0-9]+(?:\.[0-9]+){0,3}))?$/i, 'typo3'],
];

export interface CollectorBudget {
  readonly maxNodes?: number;
  readonly maxResources?: number;
  readonly maxFeatures?: number;
  readonly maxBytes?: number;
  readonly maxDurationMs?: number;
}

export interface PageCollectorPayload {
  readonly sources: Record<Source, SourceStatus>;
  readonly features: CollectedFeature[];
}

function markIncomplete(
  sources: Record<Source, SourceStatus>,
  source: Source,
  status: 'failed' | 'truncated',
) {
  if (sources[source] !== 'failed') sources[source] = status;
}

function generatorToken(content: string): { value: string; version?: string } | undefined {
  for (const [pattern, value] of GENERATORS) {
    const match = pattern.exec(content.trim());
    if (match) return match[1] ? { value, version: match[1] } : { value };
  }
  return undefined;
}

function assetToken(
  rawUrl: string,
  documentUrl: string,
  kind: 'script' | 'stylesheet',
): { value: string; version?: string } | undefined {
  if (rawUrl.length > MAX_ATTRIBUTE_CHARS) return undefined;
  try {
    const url = new URL(rawUrl, documentUrl);
    const path = url.pathname.toLowerCase();
    if (
      kind === 'script' &&
      /\/wp-content\/plugins\/woocommerce\/assets\/js\/frontend\/woocommerce(?:\.min)?\.js$/.test(
        path,
      )
    )
      return { value: 'woocommerce-script' };
    if (
      kind === 'stylesheet' &&
      /\/wp-content\/plugins\/woocommerce\/assets\/css\/woocommerce(?:\.min)?\.css$/.test(path)
    )
      return { value: 'woocommerce-style' };
    if (url.hostname === 'www.googletagmanager.com' && path === '/gtag/js')
      return { value: 'google-tag' };
    if (url.hostname === 'www.googletagmanager.com' && path === '/gtm.js')
      return { value: 'google-tag-manager' };
    if (
      kind === 'script' &&
      url.hostname === 'static.cloudflareinsights.com' &&
      path === '/beacon.min.js'
    )
      return { value: 'cloudflare-web-analytics' };
    if (url.hostname === 'plausible.io' && /^\/js\/pa-[a-z0-9]+\.js$/.test(path))
      return { value: 'plausible' };
    if (kind === 'script' && url.hostname === 'cdn.usefathom.com' && path === '/script.js')
      return { value: 'fathom' };
    const d3 =
      kind === 'script' && url.hostname === 'cdn.jsdelivr.net'
        ? /^\/npm\/d3@([0-9]+)(?:\/\+esm|\/dist\/d3(?:\.min)?\.js)?$/.exec(path)
        : null;
    if (d3?.[1]) return { value: 'd3', version: d3[1] };
    const alpine =
      kind === 'script' && url.hostname === 'cdn.jsdelivr.net'
        ? /^\/npm\/alpinejs@([0-9]+(?:\.[0-9]+){0,2})\/dist\/cdn(?:\.min)?\.js$/.exec(path)
        : null;
    if (alpine?.[1]) return { value: 'alpinejs', version: alpine[1] };
    const chartjs =
      kind === 'script' && url.hostname === 'cdn.jsdelivr.net'
        ? /^\/npm\/chart\.js(?:@([0-9]+(?:\.[0-9]+){0,2}))?\/dist\/chart\.umd(?:\.min)?\.js$/.exec(
            path,
          )
        : null;
    if (chartjs) return { value: 'chartjs', ...(chartjs[1] ? { version: chartjs[1] } : {}) };
    const bulma =
      kind === 'stylesheet' && url.hostname === 'cdn.jsdelivr.net'
        ? /^\/npm\/bulma@([0-9]+(?:\.[0-9]+){0,2})\/css\/bulma(?:\.min)?\.css$/.exec(path)
        : null;
    if (bulma?.[1]) return { value: 'bulma', version: bulma[1] };
    if (kind === 'stylesheet') {
      if (/(?:^|\/)materialize(?:\.min)?\.css$/.test(path)) return { value: 'materialize' };
      if (/(?:^|\/)uikit(?:\.min)?\.css$/.test(path)) return { value: 'uikit' };
      if (/(?:^|\/)foundation(?:\.min)?\.css$/.test(path)) return { value: 'foundation' };
    }
    if (/(?:^|\/)react(?:-dom)?(?:\.production)?(?:\.min)?\.js$/.test(path))
      return { value: 'react' };
    if (/(?:^|\/)vue(?:\.runtime(?:\.global)?(?:\.prod)?)?(?:\.min)?\.js$/.test(path))
      return { value: 'vue' };
    if (/(?:^|\/)angular(?:\.min)?\.js$/.test(path)) return { value: 'angular' };
    if (/(?:^|\/)jquery(?:-[0-9]+(?:\.[0-9]+){0,2})?(?:\.min)?\.js$/.test(path))
      return { value: 'jquery' };
    if (/(?:^|\/)lodash(?:\.min)?\.js$/.test(path)) return { value: 'lodash' };
    if (/(?:^|\/)three(?:\.module)?(?:\.min)?\.js$/.test(path)) return { value: 'three' };
    if (path.includes('/_next/static/')) return { value: 'nextjs' };
    if (path.includes('/_nuxt/')) return { value: 'nuxt' };
    if (path.includes('/wp-includes/')) return { value: 'wordpress' };
    if (url.hostname === 'cdn.shopify.com' && path.includes('/shopify/'))
      return { value: 'shopify' };
    const bootstrap =
      url.hostname === 'cdn.jsdelivr.net'
        ? /^\/npm\/bootstrap@([0-9]+(?:\.[0-9]+){0,3})\/dist\/css\/bootstrap(?:\.min)?\.css$/.exec(
            path,
          )
        : null;
    if (bootstrap?.[1]) return { value: 'bootstrap', version: bootstrap[1] };
    const htmx =
      kind === 'script' && url.hostname === 'cdn.jsdelivr.net'
        ? /^\/npm\/htmx\.org@([0-9]+(?:\.[0-9]+){0,3})\/dist\/htmx(?:\.min)?\.js$/.exec(path)
        : null;
    if (htmx?.[1]) return { value: 'htmx', version: htmx[1] };
  } catch {
    return undefined;
  }
  return undefined;
}

function recognizedCookie(name: string): string | undefined {
  const lower = name.toLowerCase();
  // wordpress_logged_in_* is HttpOnly, so it never appears in document.cookie; this match
  // is best-effort for non-HttpOnly mirrors and no rule may treat its absence as evidence.
  if (lower.startsWith('wordpress_logged_in_')) return 'wordpress-auth-cookie';
  if (lower.startsWith('wp-settings-')) return 'wordpress-settings-cookie';
  if (lower === 'wordpress_test_cookie') return 'wordpress-test-cookie';
  // Drupal session cookies are "sess" plus exactly 32 hex characters (optionally with a
  // leading "s"); a fixed-length match avoids false positives on arbitrary short sess* names.
  if (/^s?sess[a-f0-9]{32}$/i.test(name)) return 'drupal-session-cookie';
  return undefined;
}

/** Collects only allowlisted tokens and marker presence. Never emits page strings or URLs. */
export function collectPageEvidence(
  document: Document,
  documentUrl: string,
  budget: CollectorBudget = {},
): PageCollectorPayload {
  const maxNodes = budget.maxNodes ?? MAX_NODES;
  const maxResources = budget.maxResources ?? MAX_RESOURCES;
  const maxFeatures = Math.min(budget.maxFeatures ?? MAX_EVIDENCE_FEATURES, MAX_EVIDENCE_FEATURES);
  const maxBytes = Math.min(budget.maxBytes ?? MAX_EVIDENCE_BYTES, MAX_EVIDENCE_BYTES);
  const maxDurationMs = budget.maxDurationMs ?? MAX_COLLECT_MS;
  const pagePerformance = document.defaultView?.performance;
  const now = () => pagePerformance?.now() ?? performance.now();
  const startedAt = now();
  const sources: Record<Source, SourceStatus> = {
    dom: 'available',
    'js-global': 'unavailable',
    'script-url': 'available',
    meta: 'available',
    'html-marker': 'available',
    header: 'unavailable',
    'cookie-name': 'available',
    'resource-url': 'available',
    css: 'available',
  };
  const features: CollectedFeature[] = [];
  const seen = new Set<string>();
  let serializedBytes = 0;
  let visitedNodes = 0;
  let resources = 0;
  let exceeded = false;

  const add = (feature: CollectedFeature): boolean => {
    const identity = `${feature.source}\u0000${feature.key}\u0000${feature.value}\u0000${feature.version ?? ''}`;
    if (seen.has(identity)) return true;
    const bytes =
      feature.source.length +
      feature.key.length +
      feature.value.length +
      (feature.version?.length ?? 0) +
      48;
    if (features.length >= maxFeatures || serializedBytes + bytes > maxBytes) {
      markIncomplete(sources, feature.source, 'truncated');
      exceeded = true;
      return false;
    }
    seen.add(identity);
    serializedBytes += bytes;
    features.push(feature);
    return true;
  };

  const incompleteTraversal = (status: 'failed' | 'truncated') => {
    for (const source of [
      'dom',
      'html-marker',
      'meta',
      'script-url',
      'resource-url',
      'css',
    ] as const)
      markIncomplete(sources, source, status);
  };
  try {
    const root = document.documentElement;
    if (!root) throw new Error('document-root-unavailable');
    const walker = document.createTreeWalker(
      root,
      document.defaultView?.NodeFilter.SHOW_ELEMENT ?? 1,
    );
    for (let node: Node | null = root; node; node = walker.nextNode()) {
      if (exceeded) break;
      if (++visitedNodes > maxNodes || now() - startedAt > maxDurationMs) {
        incompleteTraversal('truncated');
        break;
      }
      const element = node as Element;
      const id = element.getAttribute('id');
      if (
        element.tagName === 'FORM' &&
        element.getAttribute('data-role') === 'tocart-form' &&
        element.hasAttribute('data-mage-init') &&
        !add({ source: 'html-marker', key: 'marker', value: 'magento-add-to-cart' })
      )
        break;
      if (
        id &&
        id.length <= 80 &&
        Object.hasOwn(ROOT_IDS, id) &&
        !add({ source: 'dom', key: 'marker', value: ROOT_IDS[id]! })
      )
        break;

      for (const [attribute, token] of PRESENCE_ATTRIBUTES) {
        if (
          element.hasAttribute(attribute) &&
          !add({ source: 'html-marker', key: 'marker', value: token })
        )
          break;
      }
      if (exceeded) break;

      for (const [className, token] of CSS_MARKERS) {
        if (
          element.classList.contains(className) &&
          (token !== 'shopify-section' ||
            (id?.startsWith('shopify-section-') && id.length > 'shopify-section-'.length)) &&
          !add({ source: 'css', key: 'marker', value: token })
        )
          break;
      }
      if (exceeded) break;

      if (
        element.tagName === 'ASTRO-ISLAND' &&
        element.hasAttribute('component-url') &&
        element.hasAttribute('client') &&
        !add({ source: 'html-marker', key: 'marker', value: 'astro-island' })
      )
        break;

      if (element.tagName === 'META') {
        const name = element.getAttribute('name');
        if (name && name.length <= 32 && name.toLowerCase() === 'generator') {
          const content = element.getAttribute('content');
          if (content && content.length > MAX_META_CHARS) {
            markIncomplete(sources, 'meta', 'truncated');
          } else if (content) {
            const token = generatorToken(content);
            if (token && !add({ source: 'meta', key: 'generator', ...token })) break;
          }
        }
      }

      const sourceAttribute = element.tagName === 'SCRIPT' ? 'src' : undefined;
      const isStylesheet =
        element.tagName === 'LINK' && (element as HTMLLinkElement).relList.contains('stylesheet');
      const resourceAttribute = isStylesheet ? 'href' : undefined;
      const attribute = sourceAttribute ?? resourceAttribute;
      if (attribute) {
        const source: Source = sourceAttribute ? 'script-url' : 'resource-url';
        if (++resources > maxResources) {
          markIncomplete(sources, source, 'truncated');
          exceeded = true;
          break;
        }
        const rawUrl = element.getAttribute(attribute);
        if (rawUrl && rawUrl.length > MAX_ATTRIBUTE_CHARS) {
          markIncomplete(sources, source, 'truncated');
        } else if (rawUrl) {
          const token = assetToken(rawUrl, documentUrl, sourceAttribute ? 'script' : 'stylesheet');
          if (token && !add({ source, key: 'asset', ...token })) break;
          // Product-specific Umami signal. Never read the website ID value.
          if (
            sourceAttribute &&
            element.hasAttribute('data-website-id') &&
            !add({ source: 'script-url', key: 'asset', value: 'umami' })
          )
            break;
        }
      }
    }
    if (exceeded) incompleteTraversal('truncated');
  } catch {
    incompleteTraversal('failed');
  }

  try {
    const cookieText = document.cookie;
    if (cookieText.length > MAX_COOKIE_BYTES) {
      markIncomplete(sources, 'cookie-name', 'truncated');
    } else {
      const pairs = cookieText.split(';', MAX_COOKIE_PAIRS + 1);
      if (pairs.length > MAX_COOKIE_PAIRS) markIncomplete(sources, 'cookie-name', 'truncated');
      for (const pair of pairs.slice(0, MAX_COOKIE_PAIRS)) {
        const delimiter = pair.indexOf('=');
        if (delimiter <= 0) continue;
        const token = recognizedCookie(pair.slice(0, delimiter).trim());
        if (token && !add({ source: 'cookie-name', key: 'name', value: token })) break;
      }
    }
  } catch {
    markIncomplete(sources, 'cookie-name', 'failed');
  }

  return { sources, features };
}

export const collectorLimits = {
  maxNodes: MAX_NODES,
  maxResources: MAX_RESOURCES,
  maxCookiePairs: MAX_COOKIE_PAIRS,
  maxCookieBytes: MAX_COOKIE_BYTES,
  maxAttributeChars: MAX_ATTRIBUTE_CHARS,
  maxDurationMs: MAX_COLLECT_MS,
} as const;
