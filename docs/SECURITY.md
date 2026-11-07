# Security and privacy design

Status: approved architecture for implementation; not a completed security audit. Architecture decisions A01–A08 were approved on 2026-11-04. Copyright holder/attribution remains pending before distribution.

## Trust boundaries

The website, DOM, MAIN-world globals, collected data, imported JSON, fixtures from third parties, and persisted records are untrusted. Only bundled extension code can request privileged operations. A matching technology is evidence about a page, never an authority to fetch, execute, or change permissions.

| Threat                                  | Required control                                                                           | Verification                                                |
| --------------------------------------- | ------------------------------------------------------------------------------------------ | ----------------------------------------------------------- |
| Hostile page sends extension commands   | No page command bridge; sender ID and exact UI URL checks; strict request schemas          | Reject content-script and foreign sender messages           |
| Spoofed markers or global accessors     | Own-descriptor probes, no getter/function calls; uncertainty and correlation caps          | Spoofed globals and throwing accessors fixtures             |
| Stored/reflected XSS                    | React text rendering, no raw HTML rendering; local assets; safe links only                 | Evidence and rule names containing HTML render as text      |
| Prototype pollution                     | Bounded JSON import, reject reserved keys recursively, strict schemas, Maps for registries | Nested dangerous keys and collision fixtures                |
| Resource exhaustion                     | Byte/count/time budgets, no imported regex, no unbounded traversal                         | Oversized/deep imports, huge DOM, duplicate evidence        |
| Sensitive browsing data leaks           | Tokenized features, origin-only reports, opt-in history, no telemetry/network              | Network and storage inspection with sensitive canary values |
| Worker termination/navigation races     | Persist bounded job state, bind to document, reject stale runs                             | Popup close, worker restart and navigation tests            |
| CSV/Markdown/filename injection         | Separate export escaping and safe filename logic                                           | Formula, link, HTML, control-character and path payloads    |
| Supply-chain or catalog licensing issue | Lockfile, review dependency changes, provenance records and license inventory              | Dependency/license audit and reproducible package review    |

The F02 background listener checks sender ID and exact bundled popup/side-panel URL with the F01 helper and validates strict request schemas. Scan start is accepted only from the popup; the background resolves the active tab itself. This is not a completed authorization audit. Injection targets bind to top-frame Chrome document IDs and results are rechecked against the transient exact tab URL.

## Manifest proposal

Initial required permissions: `activeTab`, `storage`, `scripting`, `sidePanel`. No host_permissions, optional_host_permissions, tabs, cookies, webRequest, debugger, history, downloads, alarms, or webNavigation permission in v0.1. The tabs API itself has operations usable without declaring the tabs permission; verify actual permission needs during foundation rather than adding broad access preemptively.

No content_scripts entry matching all sites. Inject only packaged collectors into a user-authorized HTTP(S) top frame. Reject chrome:, edge:, about:, file:, data:, view-source:, extension pages, and unsupported schemes. Handle injection denial on otherwise HTTP(S) protected pages such as the Chrome Web Store as restricted-page errors. Incognito remains disabled in the initial product.

HTTP response headers require an additional collection design and permissions; they are unavailable by default. Do not issue HEAD/GET requests to reconstruct original headers. A future optional feature needs an explicit architecture decision and user-visible permission flow. See [Chrome webRequest requirements](https://developer.chrome.com/docs/extensions/reference/api/webRequest).

activeTab grants temporary access after an extension action, not unrestricted tab access; navigation can revoke it. A side-panel interaction does not grant access to a new site. See [activeTab documentation](https://developer.chrome.com/docs/extensions/develop/concepts/activeTab). Never retry denied injection through broader permissions automatically.

## Data minimization

Persist origin only: scheme, hostname and nondefault port; never credentials, path, query or fragment. The exact URL is held transiently for navigation checks only. Display hostname/domain grouping without conflating origins. Avoid arbitrary page titles, user text, raw meta values, complete URLs, inline scripts, cookie values, form data, credentials, tokens, and full HTML. Use a fixed reviewed feature vocabulary with recognized public technology/version tokens; validate bounded collector output again before session storage.

In-memory collector inspection is also bounded. DOM attributes/classes are reduced to known marker presence; resource paths are mapped to safe fingerprints. A `document.cookie` read necessarily touches raw text transiently; it is processed only in the isolated collector, reduced to recognized names, bounded to 8 KiB/100 pairs, and never logged, returned, or stored. HttpOnly cookies are not inspected. The MAIN-world probe checks fixed own-property descriptors only; it never reads arbitrary values or invokes getters/functions. Custom rules cannot enable broader collection.

Scans reveal visited origins even after redaction. F02 session records are bounded to five jobs and clear on browser restart; no time-based expiry or durable history is implemented. Durable history defaults off in its later phase. Explain local persistence accurately: IndexedDB is not an encrypted secret vault, and anyone controlling the local browser profile may access it. Do not claim forensic erasure.

## Runtime policy

Use an extension-page CSP at least as restrictive as `script-src 'self'; object-src 'none'; base-uri 'none'; connect-src 'none'`. Build verification must ensure production bundles need no unsafe-eval, inline executable scripts, remote modules, or dev-server URLs. Development HMR exceptions must never enter the release manifest. No eval, Function constructors, dynamic imported code from files/URLs, analytics, remote fonts, update fetching, or runtime outbound requests by core features. Catalog updates ship with extension releases.

External product links are optional explicit user actions, validated as HTTPS, opened with appropriate isolation, and never auto-fetched for favicons/logos. Imported rule metadata cannot inject a link or request. Internal file exports use Blob/object URLs; revoke URLs after download and avoid requesting downloads permission solely for export.

## Export safety

JSON: validated, sanitized report only. CSV: quote fields and double embedded quotes; prefix text starting with spreadsheet formula/control prefixes (`=`, `+`, `-`, `@`, tab, CR, LF, including leading whitespace variants). Markdown: escape structural text, neutralize HTML, and avoid interpolating untrusted link destinations. Filenames: fixed product prefix, allowlisted hostname characters, UTC timestamp and known extension; exclude separators, device names and control characters. Test these transformations on actual exported bytes.

Do not include custom rule source, diagnostics containing unknown content, or full captured snapshots in normal report exports. Export only matched safe evidence with source/rule references. Debug logs are off by default, bounded and code-based, never dumped page payloads.

## Release review

Before v1.0 and each permission increase, inspect the generated manifest, bundled code, dependencies, messaging, collectors, stored rows and export bytes. Record actual audit evidence and unresolved defects; no known high/critical security defects at release. The [testing plan](TESTING.md) owns automated gates. A Chrome Web Store privacy declaration must describe actual implemented behavior, not this proposal. Store submission requires owner authorization.
