# Data model and contracts

Status: F01 contracts, F02 collection, and the standalone F03 engine are implemented. Shared schemas live in [`packages/shared`](../packages/shared/src/index.ts); `docs/contracts/contracts.ts` is a deprecated re-export shim. F03 engine integration into scan orchestration/UI and F06 durable persistence are not implemented.

## Core models

| Model              | Key fields and invariants                                                                                                                           |
| ------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| Technology         | Stable slug ID, display name, one primary category; categories do not imply products                                                                |
| EvidenceFeature    | Unique ID, source, canonical key, sanitized value/token, observedAt; optional strict numeric version                                                |
| EvidenceSnapshot   | Schema version, scan ID, origin only, capture time, source status for every source, bounded unique features                                         |
| DetectionRule      | Stable ID, revision, technology metadata, enabled flag, positive conditions, optional exclusions/conflicts; strict declarative structure            |
| Detection          | Technology, score, level, observed/inferred/conflicted status, supporting rule and feature IDs, detectedAt, optional evidenced version              |
| ScanReport         | Versioned scan envelope, origin, duration, complete/partial status, capabilities, findings, matched evidence only, rule revisions, safe diagnostics |
| Settings           | Theme, opt-in history, retention days and maximum scan count; no browsing payload                                                                   |
| ScanJob            | Run ID, tab/document binding, requestedAt, queued/running/collected/failed/interrupted/superseded status; no full URL persistence                   |
| EvidenceCollection | Collection status, bounded evidence snapshot, source coverage and collection diagnostics; not a detection report                                    |

Categories: frontend, javascript, css, cms, backend, ecommerce, analytics, hosting, web-server, security. Keep IDs independent from labels. Versions are optional observations, never inferred from an unrelated dependency or asset hash. Capture package versions, rule revisions, catalog version and report schema version separately; they evolve independently.

## Protocol v1

Requests are strict discriminated objects with the literal `PROTOCOL_VERSION` and requestId. Implemented request/response shapes cover the operations below:

| Operation     | Caller                     | Payload                                               | Result                                 |
| ------------- | -------------------------- | ----------------------------------------------------- | -------------------------------------- |
| scan.start    | Popup explicit button only | no tab/origin payload; background resolves active tab | Run ID, accepted status                |
| scan.get      | Trusted extension UI       | scanId                                                | Queued/running/collected/failed status |
| report.latest | Trusted extension UI       | active tab ID                                         | Latest run status or empty             |

History/settings/custom-rule RPC shapes are added with their feature phases; they cannot be sent through an untyped catch-all message. The history and settings shapes are implemented (`history.list/get/delete/clear/resetAll`, `settings.get/update` in [`packages/shared/src/contracts.ts`](../packages/shared/src/contracts.ts), handled in [`adapters/browser/history-rpc.ts`](../adapters/browser/history-rpc.ts)); custom-rule RPC is implemented (`customRule.preview/import/list/setEnabled/save/delete/export` in [packages/shared/src/contracts.ts](../packages/shared/src/contracts.ts), handled by [adapters/browser/custom-rule-rpc.ts](../adapters/browser/custom-rule-rpc.ts); imports are staged disabled and activated only through a merged-registry gate). Error codes: UNSUPPORTED_URL, RESTRICTED_PAGE, ACCESS_REQUIRED, NAVIGATED, COLLECTOR_TIMEOUT, INTERRUPTED, VALIDATION_FAILED, STORAGE_UNAVAILABLE, INTERNAL_ERROR. Never serialize raw Error objects, URLs, stack traces, or page values into user-visible errors.

The background listener calls `isAuthorizedExtensionUiSender` and validates every request. It accepts only the production extension ID and exact `popup.html` or `sidepanel.html` URLs. `scan.start` is handled only for a popup sender; the active tab is resolved by the background and the payload tab ID is ignored. No externally_connectable bridge. Collectors return through `executeScript` results, not a page-controlled scan command channel.

Shared schemas validate envelope shapes, collection/source status consistency, report/evidence/version cross-references, rule source/key compatibility, registry technology metadata, duplicate rule IDs, and known conflict references. The background validates collector results again after descriptor/count/byte preflight. Schema-valid does not mean trusted. The source/key vocabulary is explicit; header has no permitted key because header collection is unavailable.

## Storage ownership

F02 uses `chrome.storage.session` for at most five run jobs and sanitized current evidence collections; session data clears at browser restart. It does not implement a time-based expiry policy or durable history. If session storage fails, the current worker can serve a bounded in-memory result and marks storage warning; worker termination then loses that result. These records remain sensitive local browsing metadata.

Dexie database `stack-o-scope`, introduced for v0.2 history; schema version 1 is **implemented as specified below** (2026-11-09) in [`packages/storage`](../packages/storage/src/db.ts) with transactional save/cascade/prune, idempotent saves, and a never-delete-on-migration-failure policy; the history RPC and browsing UI are deferred to the F07 follow-up. Dexie provides versioned stores and transactional operations; implementation must test migrations and deletion behavior. See [Dexie design](https://dexie.org/docs/Tutorial/Design).

| Table        | Planned primary key / indexes                             | Payload                                                                      |
| ------------ | --------------------------------------------------------- | ---------------------------------------------------------------------------- |
| scans        | `id, origin, hostname, capturedAt, [hostname+capturedAt]` | Metadata, status, catalog/schema versions, source capabilities               |
| technologies | `id, category`                                            | Referenced catalog metadata, including custom technology snapshots           |
| detections   | `id, scanId, technologyId, [scanId+technologyId]`         | Scan-owned finding, confidence, rule IDs, metadata snapshot                  |
| evidence     | `id, scanId, detectionId`                                 | Scan-owned sanitized matched evidence; evidence copied per finding if shared |
| customRules  | `id, technologyId, enabled, updatedAt`                    | Validated rule and revision, inactive import by default                      |

Settings remain in Chrome storage rather than duplicating a Dexie settings table. Bundled rules are compiled assets, not an editable database. `technologies` is a convenience catalog cache; each finding includes immutable name/category/rule snapshots so past reports remain readable after catalog changes.

Save scan, detections and evidence atomically. Unique report IDs make retries idempotent. Cascade-delete all scan-owned rows transactionally; maintain catalog cache separately. Clear history leaves settings and custom rules intact; provide a distinct reset-all-data action for all stores and session reports. No hidden tombstones.

History defaults off. When enabled, proposed retention is 30 days or 500 scans, whichever removes older records first; 1-365 days configurable. Prune on save and history open, without adding alarms permission. Explain that deletion occurs at next activity, not at a guaranteed wall-clock deadline. Incognito is not supported initially and must not write normal-profile history. On quota/open/transaction failure show storage unavailable and continue to expose the live report where possible.

## Serialization and comparison

JSON exports use the report envelope, not database rows (implemented 2026-11-09 alongside CSV and Markdown builders in `src/export/`; CSV one row per matched evidence citation with SECURITY.md escaping, Markdown fixed-structure with escaped values and no data-derived links). The engine projects its input snapshot to matched features only in its output report; unreported observations are not exported. Dates are UTC ISO strings. Canonical ordering: category, technology ID, rule ID, feature ID. Compare stable technology IDs; treat versions missing on either side as unknown. A lower-coverage scan must not label a disappearance as confirmed removal. Implemented (2026-11-09) as a pure client-side comparison (`src/compare/`) over archived reports with Markdown/JSON export; no comparison data is persisted or sent. Store scan status, sources, catalog and custom-rule revisions with comparison metadata so differences are interpretable.

Migrations are forward-only and fixture-tested; incompatible future schema imports are rejected. Do not delete a database to recover from a migration error. Keep a documented backup/export path for supported existing schemas.
