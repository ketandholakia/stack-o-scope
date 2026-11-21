# Detection rules and confidence

Status: format version 1. F04 remains incomplete. The bundled registry contains 40 IDs: 40 enabled (WordPress, Joomla, Drupal, Ghost, jQuery, Bootstrap, Vue, Next.js, Angular, React, Backbone.js, Lodash, Three.js, Materialize, UIkit, Foundation, Squarespace, Google Tag Manager, Google tag, Nuxt, Shopify, WooCommerce, Webflow, Wix, Astro, Gatsby, htmx, PrestaShop, Matomo, TYPO3, Magento, Remix, D3, Plausible, Alpine.js, Chart.js, Bulma, Fathom, Umami, and Cloudflare Web Analytics) and 1 disabled research candidate (Squarespace). It does not meet the 50-technology release target; see [`packages/detection-rules/src/index.ts`](../packages/detection-rules/src/index.ts) and the [F04 research ledger](F04_RESEARCH_LEDGER.md) for rules, provenance, and dispositions.

## Rule format

Rules describe technology metadata and predicates over normalized features. The initial operators are `exists`, `equals`, `includes`, `startsWith`, and `endsWith`, with explicit case sensitivity. Predicates match a named source and canonical key. Keys are safe, fixed feature names, not selectors or code. Values are bounded literal strings. No regex, functions, imports, executable expressions, network requests, arbitrary object paths, or dynamic DOM queries.

The Zod contracts in [`packages/shared`](../packages/shared/src/contracts.ts) validate rule shapes and the fixed source/key compatibility vocabulary. `RuleRegistrySchema` additionally checks duplicate rule IDs, technology metadata consistency, and conflicts against known technology IDs. The pure F03 engine validates the registry before matching. Rules cannot expand collection. Each enabled rule has primary-source evidence for the precise observable convention and source/license status recorded in the catalog. Google Tag Manager and Google tag use the existing `script-url/asset` schema and emit fixed tokens after exact hostname/path matching; query parameters, including container/measurement IDs, are discarded. Disabled candidates are not production detections.

```json
{
  "schemaVersion": 1,
  "id": "wordpress-generator",
  "revision": 1,
  "enabled": true,
  "technology": { "id": "wordpress", "name": "WordPress", "category": "cms" },
  "require": "all",
  "conditions": [
    {
      "id": "generator",
      "source": "meta",
      "key": "generator",
      "operator": "equals",
      "value": "wordpress",
      "caseSensitive": false,
      "strength": "specific",
      "weight": 60
    }
  ],
  "exclude": [],
  "conflictsWith": []
}
```

This is an illustrative draft, not a claim of a validated rule. A lone generator token remains medium confidence because pages can spoof it. A version comes only from a normalizer that recognizes a bounded generator product/version grammar; no rule-supplied version regex.

`require=all` needs all positive conditions; `any` needs at least one. Exclusions disqualify the rule when matched; missing sources do not satisfy conditions or exclusions. Exclusions on unavailable sources produce a diagnostic about incomplete evaluation. Match literal text only after canonical normalization; do not broadly lowercase case-sensitive global paths or DOM names.

## Collection features and privacy

Built-in collectors map known site markers into feature keys and safe tokens. URL matching uses parsed URLs transiently, drops credentials/query/fragment, then maps known hostname/path patterns to a canonical technology asset token. Never store arbitrary URL paths, which may contain identifiers. Generator content is parsed only for recognized product/version tokens. Cookies expose names only. Class/attribute/global markers are presence features. Unrecognized values are discarded.

Cookie-name recognition is deliberately narrow. `wordpress_logged_in_*` is HttpOnly and never appears in `document.cookie`; matching that name is best-effort for non-HttpOnly mirrors and its absence is never treated as evidence by any rule. Drupal session cookies must match the fixed-length `/^s?sess[a-f0-9]{32}$/i` shape (the earlier loose `sess` + 8-hex pattern produced false positives and was removed in favor of the documented core format).

The MAIN-world global probe inspects a fixed descriptor allowlist only: `React`, `ReactDOM`, `Vue`, `ng`, `jQuery`, `Shopify`, `Backbone`, `THREE`, `prestashop`, `_paq`, `umami`, `__NEXT_DATA__`, `__NUXT__`, `__remixContext`, `__remixRouteModules`. `$` is deliberately absent: too many unrelated libraries alias it, so a `$` descriptor alone is not a jQuery signal. jQuery sets both names, so `jQuery` alone still feeds any `jquery-global` predicate. The background marks the `js-global` source available only when the probe returns a payload whose entries are exactly `{source:'js-global', key:'descriptor', value:<token>}`; a throw, missing result, or malformed shape is reported as a failed source, never as silent availability.

Imported rules can combine these safe features and match known tokens. They cannot request arbitrary raw HTML, form values, inline scripts, page text, or custom CSS selectors. Extending observable features requires a reviewed collector/catalog update. This restriction deliberately limits custom signature coverage in exchange for predictable data collection.

## Scoring contract

Scores are heuristic indicators, not probabilities. Evaluate rules, then merge matching evidence by technology ID. Canonical evidence identity is `(source, key, value)`; repeated nodes, duplicate predicates, and multiple rules using the same observation must not add weight repeatedly.

1. Group observations by correlation family: script/resource URLs share `assets`; DOM/CSS/HTML markers share `markup`; remaining families are meta, js-global, cookie-name, header.
2. For each technology and family, take the maximum matched condition weight across qualifying rules, never the sum. Weak signals weigh 1-20; technology-specific signals weigh 1-75. A rule cannot invent family names.
3. Add family maxima and cap at 100. If there is no specific signal, cap at 29 and exclude from findings. If fewer than two families contain specific signals, cap at 84. Thus one strong signal can produce medium confidence but cannot produce high confidence.
4. Score 0-29 is insufficient (diagnostics only); 30-59 is low; 60-84 medium; 85-100 high. Only high, non-conflicted results can carry the UI label “strong evidence”; none proves the underlying implementation.
5. Conflicting technologies retain their evidence with status conflicted and score capped at 59. Known stacks can coexist; do not mark React/Next.js or WordPress/WooCommerce conflicting by default.

Sort outputs deterministically. Inject the timestamp and run ID into matching; do not call Date.now or generate random IDs inside the pure engine. Diagnostics use bounded structured codes, not raw captured payloads. Store the contributing rule IDs and feature IDs for every result.

Examples: generic PHP plus XSRF-TOKEN is weak-only and cannot report Laravel. A React-named asset and the same URL in resource timings count once in `assets`. Two independent WordPress-specific signals from metadata and markup can qualify as high when their combined weights reach 85. This policy must be calibrated on the labelled corpus before production claims.

## Versions and contradictions

Only consume normalized versions directly attached to matched `meta/generator`, `script-url/asset`, or `resource-url/asset` features. Do not execute getters to obtain a version. Prerelease and nonnumeric strings remain unknown in format v1. Attach supporting feature IDs to each version candidate. If versions disagree, omit the single detection version and emit a structured `versionConflicts` entry listing candidates; entries cap displayed candidates at 16 and include total `candidateCount` plus an `overflow` flag. Never choose the highest silently.

No inferred dependency gets an observed detection. A framework suggesting React is at most an inferred finding, must have supporting evidence, and follows the same confidence gates. Initial catalog should prefer direct observations instead of implication graphs.

## Catalog scope and rejected candidates

The original 50 were research candidates, not validated signatures. The registry contains 40 IDs, 40 enabled; Google tag replaces the unsuitable Google Analytics label. All registered candidates are enabled. Svelte's conditional scoped-style hash signature is rejected; Ember remains unresolved with no enabled rule. Other unimplemented candidates remain under research: Tailwind CSS, Foundation, Materialize, UIkit; Laravel, Symfony, Django, Ruby on Rails, ASP.NET, Express; Cloudflare, Vercel, Netlify, Amazon CloudFront. Google Analytics itself is not detected because Google's gtag.js supports multiple products. Counts are never grounds to enable a weak rule. Detection reports now carry a per-detection `explanation` (correlation-family maxima with winning rule/condition and applied confidence caps) emitted by the engine so every displayed score is traceable.

### Candidate observability classification (current review)

1. **Enabled with reviewed evidence:** WordPress, Joomla, Drupal, Ghost, jQuery, Bootstrap, Vue, Next.js, Angular, React, Backbone.js, Lodash, Three.js, Materialize, UIkit, Foundation, Squarespace, Google Tag Manager, Google tag, Nuxt, Shopify, WooCommerce, Webflow, Wix, Astro, Gatsby, htmx, PrestaShop, Matomo, TYPO3, Magento, Remix, D3, Plausible, Alpine.js, Chart.js, Bulma, Fathom Analytics, Umami, and Cloudflare Web Analytics. New additions accept exact documented assets or product-specific attributes and do not claim successful execution/use. Fathom's site ID and Umami's website ID are not read. Other signatures and limitations are detailed in the ledger.
2. **Disabled/rejected or unresolved:** Webflow, Squarespace, Wix, and React remain disabled (Ghost was enabled 2026-11-10 via core-renderer verification); Svelte is rejected for the conditional CSS hash candidate and Ember remains unresolved. See [F04_RESEARCH_LEDGER.md](F04_RESEARCH_LEDGER.md). Google Analytics is replaced by Google tag: official `gtag.js` supports multiple products, so it cannot support a Google Analytics finding.
3. **Too ambiguous or inaccessible under current permissions:** backend frameworks and hosting/CDN labels cannot be inferred from generic cookies, utility classes, page text, or third-party CDN use. Without approved header access, server/framework signatures often cannot be observed; CDN assets do not prove site hosting. Replacement candidates should be directly browser-observable client technologies (for example, independently validated library artifacts), not substitute generic clues.

| Category    | Original target | Current candidates                                                                      |
| ----------- | --------------- | --------------------------------------------------------------------------------------- |
| Frontend    | 10              | Vue*, Next.js*, Nuxt*, Astro*, Gatsby*, Angular*, Remix*, React*                        |
| JavaScript  | 8               | jQuery*, htmx*, D3*, Alpine.js*, Chart.js*, Backbone.js*                                |
| CMS         | 8               | WordPress*, Joomla*, Drupal*, Ghost*; four candidates disabled                          |
| CSS         | 6               | Bootstrap*, Bulma*, Materialize*, UIkit*, Foundation\*                                  |
| Backend     | 6               | None enabled; inaccessible/ambiguous                                                    |
| E-commerce  | 4               | Shopify*, WooCommerce*, PrestaShop*, Magento*                                           |
| Analytics   | 4               | Google Tag Manager*, Google tag* (GA replacement), Matomo*, Plausible*, Fathom*, Umami* |
| Hosting/CDN | 4               | None implemented                                                                        |
| Total       | 50              | 40 enabled; F04 incomplete                                                              |

Backend/hosting candidates are especially constrained without headers. A generic CSRF cookie, build hash, `server` hint, utility class, or use of a provider CDN is not proof of framework/hosting. Model a CDN as a CDN observation, not the site's hosting location. Do not detect Tailwind solely from ordinary class names. If 50 sound rules cannot be validated, keep v0.1 unreleased and revise scope explicitly.

Each enabled rule needs provenance (original authored signature, primary source, source/license status, date, rationale), positive, absent, misleading/ambiguous, collector-emission, and applicable version fixtures. Current authored calibration, frozen, and fresh holdout sets are smoke/regression tests only, not independent accuracy data. V2 retains its historical Bootstrap basename false positive. Fresh v5-v13 each score TP=1/FP=0/FN=0/TN=116 against the 40 enabled IDs; v14-v16 each TP=3/FP=0/FN=0/TN=153; v17 (Alpine.js, Chart.js, Bulma; 12 cases) TP=9/FP=0/FN=0/TN=459; v18 (Fathom) and v19 (Umami), each four authored cases, score TP=3/FP=0/FN=0/TN=137; v20 (Cloudflare Web Analytics, 5 cases, full enabled list) TP=1/FP=0/FN=0/TN=199; v21 (Ghost, 9 cases, full enabled list) TP=3/FP=0/FN=0/TN=357. v22 (Lodash, Three.js, Webflow, Wix, 9 cases, full enabled list) TP=4/FP=0/FN=0/TN=329. Positive-only calibration has 40 fixtures (40/0/0/1482); expanded authored metrics have 42 fixtures (40 positives, 2 absent; 40/0/0/1568), with 10/40 reported versions correct (version accuracy 1.0 — the Squarespace fixture reports 7.1 correctly; the Webflow fixture reports 1.0 against no documented version) and 30/40 detections version-unknown. Backbone and Three.js descriptor detection is version-unknown by design; Lodash is filename-based (the shared `_` global is not probed — Underscore claims it). Backbone detection is version-unknown by design (the descriptor probe never reads values). These are not independent-corpus results. [F04_INDEPENDENT_CORPUS.md](F04_INDEPENDENT_CORPUS.md) records one qualified development example, zero held-out, and the open sample/domain gates. Preserve frozen historical scores; exploratory tuning does not promote authored holdouts to independent evidence. Undefined metrics are N/A. Disabled candidate provenance entries are research leads only and do not imply source validation. Do not copy proprietary detection catalogs without license review. **Final assessment (2026-11-13): the 50-ID gate is structurally unreachable under the approved architecture.** The remaining 12 undetected technologies require either header access (backend frameworks), infrastructure inference (hosting/CDN), class-name scanning (CSS utility frameworks), or primary evidence that does not exist (Ember AMD loader, Squarespace vendor-site silence). No further F04 batches are planned.

## Import controls (v0.3)

Use a `{schemaVersion:1,rules:[...]}` envelope, maximum 256KiB UTF-8, 100 rules, 16 positive/exclusion predicates each, and 8KiB per rule. Reject dangerous keys (`__proto__`, `prototype`, `constructor`) at every nesting level before parsing into application objects. Parse JSON only; enforce depth/size before traversal; strict schemas reject unknown fields. Stage imports disabled. Preview collisions; never replace a built-in rule in place. Export selected rules as data. Custom rules never elevate privileges or trigger automatic scans. Implemented (2026-11-09): the bounded reader enforces byte size, JSON syntax, recursive dangerous-key rejection before any application object is built, depth and per-rule 8KiB limits; imports stage disabled and activate only when the merged registry (bundled + enabled custom rules) validates, so built-in rule IDs can never be overwritten and disabled rules cannot match.
