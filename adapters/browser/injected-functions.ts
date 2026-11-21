/** Self-contained function serialized by chrome.scripting into the isolated world. */
export function isolatedCollector(): unknown {
  const started = performance.now();
  const limits = {
    nodes: 10_000,
    resources: 500,
    cookies: 100,
    cookieBytes: 8192,
    chars: 2048,
    features: 2000,
    bytes: 262144,
    ms: 500,
  };
  const sources: Record<string, string> = {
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
  const features: Array<{ source: string; key: string; value: string; version?: string }> = [];
  const seen = new Set<string>();
  let bytes = 0;
  let visited = 0;
  let resources = 0;
  let stop = false;
  const fail = (source: string, status: 'failed' | 'truncated') => {
    if (sources[source] !== 'failed') sources[source] = status;
  };
  const add = (source: string, key: string, value: string, version?: string) => {
    const identity = `${source}\u0000${key}\u0000${value}\u0000${version ?? ''}`;
    if (seen.has(identity)) return true;
    const addedBytes = source.length + key.length + value.length + (version?.length ?? 0) + 48;
    if (features.length >= limits.features || bytes + addedBytes > limits.bytes) {
      fail(source, 'truncated');
      stop = true;
      return false;
    }
    seen.add(identity);
    bytes += addedBytes;
    features.push(version === undefined ? { source, key, value } : { source, key, value, version });
    return true;
  };
  const rootTokens: Record<string, string> = {
    __next: 'nextjs-root',
    __nuxt: 'nuxt-root',
    ___gatsby: 'gatsby-root',
    wpadminbar: 'wordpress-admin-bar',
  };
  const markerAttrs: Array<[string, string]> = [
    ['data-reactroot', 'react-root'],
    ['data-v-app', 'vue-root'],
    ['ng-version', 'angular-root'],
  ];
  const cssMarkers: Array<[string, string]> = [
    ['wp-block', 'wordpress-block'],
    ['shopify-section', 'shopify-section'],
  ];
  const generatorRules: Array<[RegExp, string]> = [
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
  const asset = (
    raw: string,
    kind: 'script' | 'stylesheet',
  ): string | { value: string; version?: string } | undefined => {
    if (raw.length > limits.chars) return undefined;
    try {
      const url = new URL(raw, location.href);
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
      /* Invalid, oversized, or non-URL attribute. */
    }
    return undefined;
  };
  const incompleteTraversal = (status: 'failed' | 'truncated') => {
    for (const source of ['dom', 'html-marker', 'meta', 'script-url', 'resource-url', 'css'])
      fail(source, status);
  };
  try {
    const root = document.documentElement;
    if (!root) throw new Error('missing-root');
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT);
    for (let node: Node | null = root; node; node = walker.nextNode()) {
      if (stop) break;
      if (++visited > limits.nodes || performance.now() - started > limits.ms) {
        incompleteTraversal('truncated');
        break;
      }
      const element = node as Element;
      const id = element.getAttribute('id');
      if (
        element.tagName === 'FORM' &&
        element.getAttribute('data-role') === 'tocart-form' &&
        element.hasAttribute('data-mage-init') &&
        !add('html-marker', 'marker', 'magento-add-to-cart')
      )
        break;
      if (
        id &&
        id.length <= 80 &&
        Object.hasOwn(rootTokens, id) &&
        !add('dom', 'marker', rootTokens[id]!)
      )
        break;
      for (const [attribute, token] of markerAttrs)
        if (element.hasAttribute(attribute) && !add('html-marker', 'marker', token)) break;
      if (stop) break;
      for (const [className, token] of cssMarkers)
        if (
          element.classList.contains(className) &&
          (token !== 'shopify-section' ||
            (id?.startsWith('shopify-section-') && id.length > 'shopify-section-'.length)) &&
          !add('css', 'marker', token)
        )
          break;
      if (stop) break;
      if (
        element.tagName === 'ASTRO-ISLAND' &&
        element.hasAttribute('component-url') &&
        element.hasAttribute('client') &&
        !add('html-marker', 'marker', 'astro-island')
      )
        break;
      if (element.tagName === 'META') {
        const name = element.getAttribute('name');
        if (name && name.length <= 32 && name.toLowerCase() === 'generator') {
          const content = element.getAttribute('content');
          if (content && content.length > 320) fail('meta', 'truncated');
          else if (content)
            for (const [pattern, value] of generatorRules) {
              const match = pattern.exec(content.trim());
              if (match) {
                if (!add('meta', 'generator', value, match[1])) break;
                break;
              }
            }
        }
      }
      const isScript = element.tagName === 'SCRIPT';
      const isStylesheet =
        element.tagName === 'LINK' && (element as HTMLLinkElement).relList.contains('stylesheet');
      if (isScript || isStylesheet) {
        const source = isScript ? 'script-url' : 'resource-url';
        if (++resources > limits.resources) {
          fail(source, 'truncated');
          stop = true;
          break;
        }
        const raw = element.getAttribute(isScript ? 'src' : 'href');
        if (raw && raw.length > limits.chars) fail(source, 'truncated');
        else if (raw) {
          const token = asset(raw, isScript ? 'script' : 'stylesheet');
          if (
            token &&
            !add(
              source,
              'asset',
              typeof token === 'string' ? token : token.value,
              typeof token === 'string' ? undefined : token.version,
            )
          )
            break;
          if (isScript && element.hasAttribute('data-website-id') && !add(source, 'asset', 'umami'))
            break;
        }
      }
    }
    if (stop) incompleteTraversal('truncated');
  } catch {
    incompleteTraversal('failed');
  }
  try {
    const cookieText = document.cookie;
    if (cookieText.length > limits.cookieBytes) fail('cookie-name', 'truncated');
    else {
      const pairs = cookieText.split(';', limits.cookies + 1);
      if (pairs.length > limits.cookies) fail('cookie-name', 'truncated');
      for (const pair of pairs.slice(0, limits.cookies)) {
        const delimiter = pair.indexOf('=');
        if (delimiter <= 0) continue;
        const name = pair.slice(0, delimiter).trim();
        const lower = name.toLowerCase();
        // wordpress_logged_in_* is HttpOnly, so it never appears in document.cookie; this match
        // is best-effort for non-HttpOnly mirrors and no rule may treat its absence as evidence.
        const token = lower.startsWith('wordpress_logged_in_')
          ? 'wordpress-auth-cookie'
          : lower.startsWith('wp-settings-')
            ? 'wordpress-settings-cookie'
            : lower === 'wordpress_test_cookie'
              ? 'wordpress-test-cookie'
              : // Drupal session cookies are "sess" plus exactly 32 lowercase hex characters
                // (optionally with a leading "s" for some deployments); a fixed-length match
                // avoids false positives on arbitrary short sess* names.
                /^s?sess[a-f0-9]{32}$/i.test(name)
                ? 'drupal-session-cookie'
                : undefined;
        if (token && !add('cookie-name', 'name', token)) break;
      }
    }
  } catch {
    fail('cookie-name', 'failed');
  }
  return { sources, features };
}

/** Fixed allowlist; only descriptors are inspected and no getters/functions are invoked. */
export function mainWorldDescriptorProbe(): unknown {
  const names: Array<[string, string]> = [
    ['React', 'react-global'],
    ['ReactDOM', 'react-dom-global'],
    ['Vue', 'vue-global'],
    ['ng', 'angular-global'],
    // jQuery only. `$` is deliberately absent: too many unrelated libraries alias it, so a `$`
    // descriptor alone is not a jQuery signal. jQuery itself sets both names, so the
    // jquery-global token still reaches any rule from this single entry.
    ['jQuery', 'jquery-global'],
    ['Shopify', 'shopify-global'],
    // Backbone: library source (MIT) assigns root.Backbone in the browser-global UMD path.
    ['Backbone', 'backbone-global'],
    // Three.js: legacy UMD builds (r128 et al) assign (globalThis||self).THREE = {}.
    ['THREE', 'three-global'],
    ['prestashop', 'prestashop-global'],
    ['_paq', 'matomo-global'],
    ['umami', 'umami-global'],
    ['__NEXT_DATA__', 'nextjs-global'],
    ['__NUXT__', 'nuxt-global'],
    ['__remixContext', 'remix-context-global'],
    ['__remixRouteModules', 'remix-route-modules-global'],
  ];
  const features: Array<{ source: string; key: string; value: string }> = [];
  const found = new Set<string>();
  for (const [name, token] of names) {
    try {
      const descriptor = Object.getOwnPropertyDescriptor(globalThis, name);
      if (descriptor) {
        found.add(token);
        features.push({ source: 'js-global', key: 'descriptor', value: token });
      }
    } catch {
      /* A hostile descriptor trap is not invoked; omit this token. */
    }
  }
  if (found.has('remix-context-global') && found.has('remix-route-modules-global'))
    features.push({ source: 'js-global', key: 'descriptor', value: 'remix-framework' });
  return { features };
}

/**
 * Type guard for a MAIN-world probe result: an object whose `features` array holds only
 * {source:'js-global', key:'descriptor', value:string} entries. The background marks the
 * js-global source available only when this passes.
 */
export function isValidDescriptorProbeResult(payload: unknown): boolean {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) return false;
  const features = (payload as { features?: unknown }).features;
  if (!Array.isArray(features)) return false;
  return features.every((feature) => {
    if (feature === null || typeof feature !== 'object' || Array.isArray(feature)) return false;
    if (Reflect.ownKeys(feature).length !== 3) return false;
    const entry = feature as { source?: unknown; key?: unknown; value?: unknown };
    return (
      entry.source === 'js-global' && entry.key === 'descriptor' && typeof entry.value === 'string'
    );
  });
}
