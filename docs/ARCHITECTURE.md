# Architecture

Status: A01–A08 approved by the project owner on 2026-11-04. F00 foundation, F01 contracts/boundaries, F02 collection, and the pure F03 detection engine are implemented. The engine is not yet wired into the scan UI; durable persistence remains unimplemented.

## Decisions

| ID  | Proposed decision                                                          | Reason and consequence                                                                                                        |
| --- | -------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| A01 | One root WXT application in a pnpm workspace; four small internal packages | Keep browser entrypoints conventional while giving the pure engine independent imports/tests; no separate deployable services |
| A02 | Strict TypeScript; shared Zod schemas are the public contract              | Infer TypeScript types from validation schemas rather than maintain duplicate shapes                                          |
| A03 | User-triggered, one-shot, top-frame collection                             | Compatible with temporary activeTab access; no always-on content script                                                       |
| A04 | Declarative predicates only; no arbitrary regex in imported rules          | Bound execution and avoid imported code and catastrophic backtracking                                                         |
| A05 | No HTTP-header collector in initial scope                                  | Existing responses cannot be reconstructed through DOM; do not refetch pages or broaden permissions silently                  |
| A06 | Sanitized features cross the page boundary; no raw HTML or cookie values   | Minimize hostile and sensitive input throughout the pipeline                                                                  |
| A07 | Ephemeral session reports first; opt-in IndexedDB history later            | Preserve popup/panel continuity without retaining browsing records by default                                                 |
| A08 | Confidence is a calibrated heuristic                                       | Correlated signals cannot manufacture independent confirmation                                                                |

## Planned layout

```text
entrypoints/
  background.ts
  collector.ts                 # unlisted, packaged isolated-world script
  globals.ts                   # unlisted, packaged main-world probe
  popup/{index.html,main.tsx,App.tsx}
  sidepanel/{index.html,main.tsx,App.tsx}
adapters/browser/              # injection, permissions, normalization boundary
packages/
  shared/src/                  # schemas and transport-safe types, no browser imports
  detection-engine/src/        # matching, scoring, versions, diagnostics
  detection-rules/src/         # bundled catalog and provenance
  storage/src/                 # Dexie schemas, repositories, migrations
components/{ui,technology,evidence,reports}/
features/{scanning,history,comparison,export,settings,custom-rules}/
public/{icons,logos}/
tests/{fixtures,integration,e2e,benchmarks}/
docs/
.github/workflows/
package.json
pnpm-workspace.yaml
wxt.config.ts
tsconfig.json
eslint.config.js
```

Only `packages/*` become workspace libraries. The root extension consumes their declared exports. `shared` depends on Zod; engine depends on shared; rules depend on shared; storage depends on shared (Dexie is deferred until F06); root depends on all four. Engine must never import rules, storage, React, DOM, Chrome APIs, or ambient time/randomness. Root passes the rule registry and explicit clock/run metadata to the engine. Avoid public imports through another package's private source paths. F01 adds independent shared/engine TypeScript projects, restricted globals/import linting, and a dependency/export graph check.

WXT 0.20.11 production build verified `popup.html`, `sidepanel.html`, and `background.js`. The background serializes bundled, self-contained functions through `chrome.scripting.executeScript` into explicit isolated/MAIN worlds and top-frame document IDs. No content script is registered in the manifest. These choices follow [WXT scripting](https://wxt.dev/guide/essentials/scripting) and [Chrome injection](https://developer.chrome.com/docs/extensions/reference/api/scripting).

## Scan lifecycle

```mermaid
sequenceDiagram
  actor User
  participant UI as Popup / panel
  participant BG as Background worker
  participant Page as Packaged collectors
  participant Engine as Pure engine
  participant Store as Session / optional history
  User->>UI: Click popup scan button
  UI->>BG: Validated scan request
  BG->>BG: Resolve tab, origin, run ID and access
  BG->>Store: Write pending job
  BG->>Page: Inject bounded top-frame collectors
  Page-->>BG: Untrusted, minimized evidence
  BG->>BG: Validate, normalize, verify document identity
  Note over BG,Engine: F03 engine exists; background/UI integration is deferred; collection remains a distinct state
  BG->>Store: Persist bounded sanitized collection
  BG-->>UI: Request acknowledgement / status
  UI->>BG: Retrieve status/report by run ID
```

The worker owns scans even if the popup closes. `scan.start` acknowledges a run ID before collection; the UI polls `scan.get` and can reconnect. Register listeners at worker top level. Persist at most five bounded job/collection records in `chrome.storage.session`; do not rely on global variables or long-lived ports to keep the worker alive. On worker startup, pending jobs without a live task become interrupted; do not re-inject automatically. Storage failures leave only an in-worker status and are surfaced as a warning. Chrome workers can terminate, so recovery is explicit. See [worker lifecycle](https://developer.chrome.com/docs/extensions/develop/concepts/service-workers/lifecycle).

Bind each scan to tab ID, Chrome document ID, and the exact transient start URL (the path/query is not persisted or returned). Execute collectors only against that top-frame document and recheck the current URL/document before accepting results. On a new scan supersede the old job for that tab; late results cannot overwrite the newest run. Navigation during collection invalidates the run. The panel is read-only and never requests a fresh activeTab grant.

## Collection

Collect accessible DOM marker presence, bounded known meta-generator tokens, script/style/resource URL fingerprints, allowlisted CSS markers, cookie names, and curated global descriptors. Top frame only. No arbitrary selectors or globals from imports. Do not read input/textarea values, text content, page titles, inline script bodies, arbitrary `data-*` values, or complete markup. HTML signatures mean known marker presence mapped to safe tokens, not an HTML dump.

An isolated-world script cannot directly read page JavaScript globals; use a separately packaged MAIN-world probe with fixed property paths. Prefer own-property descriptors; do not invoke accessors or functions or serialize objects. MAIN-world results are spoofable, untrusted data even when returned by executeScript, and never authorize extension actions. See [Chrome content script isolation](https://developer.chrome.com/docs/extensions/develop/concepts/content-scripts).

Implemented initial budgets: 500ms synchronous collection checked during traversal, 2s total collector deadline; at most 10,000 visited nodes, 500 resource references, 100 cookie pairs/8KiB cookie string, 2,000 features, bounded attribute/meta input, and 256KiB normalized evidence. Background preflights object shape, own data descriptors, item count and byte totals before rebuilding and validating features. Stop and mark truncated; do not pretend collection was complete. These are initial limits, not performance measurements.

Each source records available, unavailable, truncated, or failed. Header evidence is unavailable. Cookie text is read only in the isolated collector, locally reduced to recognized cookie-name tokens under byte/count bounds, and never returned or persisted; HttpOnly cookies are invisible. The fixed MAIN-world probe checks only own descriptors for a fixed global-name allowlist, never invokes getters/functions, and its result is untrusted. Cross-origin iframe data, closed shadow roots, blocked globals, and opaque resources are unknown, not absent technologies. F02 returns `collected` state only; there is no successful zero-detection report until F03.

## Platform and interface

Planned stack: WXT, React, strict TypeScript, Tailwind CSS 4 via its Vite plugin, Zod 4, Dexie, Vitest, Playwright, pnpm, ESLint flat config, and Prettier. Pin compatible versions and package manager during foundation; the contract prototype does not establish extension versions. [Tailwind's Vite integration](https://tailwindcss.com/docs/installation/using-vite) supports the proposed styling route.

Target Chrome MV3, minimum Chrome 116. F02 does not open the panel or start scans from it; the popup is the only scan trigger. The panel reads current status and cannot grant activeTab access. Native side-panel opening remains unverified. See [activeTab](https://developer.chrome.com/docs/extensions/develop/concepts/activeTab) and [side panel API](https://developer.chrome.com/docs/extensions/reference/api/sidePanel).

## Failure boundaries

Collection failure yields a safe failed status or an explicitly partial collection. F03 produces deterministic reports from explicit JSON inputs but is not yet called by F02 scan orchestration or displayed by the UI. Session storage failure leaves a temporary in-worker collection and a visible warning; worker loss may then lose it. Never label an empty failed scan as a successful zero-detection report. Schema version mismatch is a recoverable validation error, not coerced into compatibility.

Open issues and review sign-off are in [ARCHITECTURE_REVIEW](ARCHITECTURE_REVIEW.md). Storage and messaging details are in [DATA_MODEL](DATA_MODEL.md).
