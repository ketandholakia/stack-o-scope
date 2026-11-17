# Architecture review record

Prepared: 2026-11-04. Status: **A01–A08 approved; Phases 0–3 implemented**.

## Owner sequencing exception (2026-11-04)

The project owner authorized **starting F05 against the existing 29-technology production catalog while F04 remains open**. This is a development-order change, not an approval to reduce the release catalog to 29 IDs or an acceptance of F04's accuracy, independent corpus, privacy or native-browser gates. Keep historical F04 results, original and additional misses and frozen held-out evaluation intact; do not turn missing evidence into absence or report UI matches that the engine did not produce. The F05 UI can validate integration and access flows but cannot assert release readiness. No F06 history, exports, comparison or custom-rule editing is authorized by this exception. A01–A08 are unchanged.

F05 implementation consequence: the F02 session job may now hold a schema-validated `completed` engine report containing only matched evidence; the worker checks tab/document identity before returning it and replaces stale reports with a safe `NAVIGATED` state. The side panel remains read-only; popup starts a one-time scan and opens the panel on a direct click. Session reports are not durable history. The build retains the minimal manifest permissions and no host permissions. Automated Chromium panel-target opening and test-harness collection/matching do not establish successful _production_ toolbar-granted collection or manual native panel UX. No F04 corpus records, detector predicates or scoring thresholds were changed.

## Release audit (2026-11-10)

F11 executed as an audit-and-packaging pass over the completed feature phases (F00–F10; F04 catalog work remains open at 38 enabled IDs. Final F04 assessment (2026-11-13): the 50-ID gate is structurally unreachable under the approved architecture — no further F04 batches are planned after the Ghost (2026-11-10), Backbone.js (2026-11-11), Lodash/Three.js/Webflow/Wix (2026-11-11), and React (2026-11-11) batches). Inspected and verified: generated manifest (MV3, version from package.json, exactly `activeTab`/`storage`/`scripting`/`sidePanel`, no host/optional-host permissions, no content scripts, no web-accessible resources, no external connectivity, no devtools page, CSP `script-src 'self'; object-src 'none'; base-uri 'none'; connect-src 'none'` — all now asserted by `scripts/validate-manifest.mjs`); message authorization (hostile-page commands cannot reach handlers — sender gates with parsed popup check; no externally_connectable); data flow (privacy audit extended to history/settings/custom-rules/exports/comparison — no network APIs, one object-URL site with revoke, no page-data logging; IndexedDB opt-in and lazily created); imports/exports (byte-level escaping/filename/round-trip tests); worker behavior (MV3 restart recovery E2E); dependencies (5 production packages, all permissive — dexie Apache-2.0 needs distribution attribution).

Packaging: two consecutive builds byte-identical; `.output/stack-o-scope-0.1.0-chrome.zip` SHA-256 `1e7e6a5d477ae765990326710914fff4b9ea43bfb87de22011e2f2d4b1107459` (188,288 bytes, 16 files, no sourcemaps/dev assets/keys/telemetry). Validation: full `pnpm check` exit 0 (186 Vitest tests) and **10/10 E2E** on Chrome for Testing 156.0.8078.4, Windows 10.0.26100 x64, 2026-11-10.

Explicitly **not** claimable after this audit: release candidacy (accuracy gates unmet — F04 at 29/50 IDs, held-out recall 3/10 vs 0.80; calibration blocked on corpus), submission-readiness (no MIT copyright holder/license grant, no private security-reporting channel, store declaration draft pending owner review), native browser matrix beyond Chrome for Testing (branded Chrome/Edge/other Chromium, native toolbar flow, native accessibility). Prior stale artifacts (`.output` zip of 2026-11-04; root `stack-o-scope.zip` of 2026-11-08 with unrecorded provenance) are superseded/unverified and were not deleted.

## Scan reliability follow-up (2026-11-07)

Completed/collected jobs now transition to failure or supersession using only job identity, timestamps, warning and terminal code; invalidated report/evidence and document metadata are discarded. This keeps session jobs schema-valid and allows subsequent reports to persist. Scan ownership is rechecked after both asynchronous document-identity checks, preventing a superseded or navigated scan from publishing a late report.

Both the production serialized collector and fixture collector inspect `document.documentElement` within the existing node/time budgets. Resource, feature and byte exhaustion that halts traversal marks all six unfinished traversal-dependent sources truncated; traversal exceptions mark them failed. Independent cookie collection still runs and retains its own status; headers and JS globals remain unavailable in the isolated collector. No collection access, detector predicates/scoring, declarative rules or frozen corpus records changed. No F06 functionality was added.

Validation: before fixes, the focused regressions reproduced all four defects (16 failing cases). After fixes and additional budget coverage, all 39 focused browser-adapter tests passed. `rtk proxy pnpm check` passed formatting, lint, boundaries, root/shared/engine typechecks, **111 Vitest tests**, production build and manifest validation. The first check caught an extra argument in the new test harness; it was corrected before the passing run. The existing Playwright suite passed **4/4** on Chrome for Testing 156.0.8078.4 (cached revision 1248, not the runner's matched revision 1187). An initial invocation failed to set the executable override and all four tests failed to launch because revision 1187 is absent; the corrected override produced the passing run.

Collector regressions invoke actual production code locally with happy-dom; Chromium success still uses the existing test-only injection harness. Production denial without a toolbar grant and automated panel-target opening passed. Successful production toolbar-granted scan/report display, actual MV3 worker restart/recovery, manual native UI/accessibility, privacy/security audit and release checks remain pending. F04 remains incomplete at 29 enabled IDs. **Recommended next task: verify a production toolbar-granted scan and actual worker restart before expanding features.**

Later verification (2026-11-07): a real production queued scan survived an explicit CDP worker stop/start and was recovered as `interrupted / INTERRUPTED` by a fresh worker execution. The diagnostic global marker disappeared even though Chrome reused the target ID. Added a reproducible Playwright test; root check passed **111 tests** and full Chromium E2E passed **5/5**. This verifies forced MV3 execution restart/recovery, not natural idle/event-driven wake or a granted running collector. Native toolbar verification remains blocked by the Computer Use window-binding error and the long-lived test browser's `unsupportedDeveloperExtension` disable reason; no permissions or security settings were changed. See [exact evidence and limits](F05_NATIVE_VERIFICATION.md#2026-11-07-worker-restart-and-toolbar-attempt). Next task remains a real toolbar-granted production scan in an interactive browser that permits the unpacked extension.

Successful user-assisted toolbar follow-up (2026-11-07): the user invoked the actual extension action and Scan button on a controlled localhost fixture. The production worker persisted a complete WordPress 6.7.1/Vue report without storage warning. An agent-driven repeat click in the real popup reused that grant and persisted a second report, discarding the superseded job's report. The native side panel rendered the same genuine findings; actual page navigation removed the report from session storage and refreshed the panel to `NAVIGATED`. Completed session JSON and rendered report text contained none of the controlled raw-data canaries. [Exact scan IDs, screenshots and remaining audit limits](F05_NATIVE_VERIFICATION.md#2026-11-07-successful-user-invoked-toolbar-scan). Basic production activeTab success is now verified; natural worker wake, broad native accessibility/browser matrix, full privacy/security and F04/F11 gates remain open. No permission or production-code changes in this verification follow-up.

Natural lifecycle follow-up (2026-11-07): observed two unforced idle suspensions about 30 seconds after closing polling extension views, with no worker debugger attached. Ordinary controlled-tab navigation woke a new production worker target; terminal session state survived unchanged and RPC returned the correct prior navigation failure. A genuine scan then completed/persisted with the existing toolbar grant and no storage warning. After a second natural idle, reopening the trusted UI woke another worker target and restored that completed report unchanged. [Lifecycle timestamps and evidence](F05_NATIVE_VERIFICATION.md#2026-11-07-natural-idle-suspension-and-event-wake). Natural idle and these event-driven wake paths are now verified in Chrome for Testing 156.0.8078.4; running-collector interruption, browser process restart/matrix and the broader native/privacy/security/F04/F11 gates remain open.

## Repository inspection

The target directory was empty, including hidden files. No Git metadata, history, package manifests, build scripts, licenses, application source, or existing user work was found. The supplied agent instruction referenced `C:\Users\Admin\.codex\RTK.md`; it requires shell commands to use RTK. No repository/ancestor AGENTS.md was found during inspection. Git, Node and pnpm were available; version details for the contract check belong to its README and this delivery report.

## Review package

Read PRD, ARCHITECTURE, DATA_MODEL, DETECTION_RULES, SECURITY, TESTING and the contract prototype. Review release staging against ROADMAP and ticket dependencies. The master prompt carries these requirements into later implementation.

| Review item                             | Proposed resolution                                                               | State                                 |
| --------------------------------------- | --------------------------------------------------------------------------------- | ------------------------------------- |
| Root app versus many app packages       | Single WXT app, four internal packages                                            | Approved A01                          |
| Fresh site access from persistent panel | Require extension action invocation; reuse existing grants only                   | Approved A03                          |
| HTTP headers with minimal permissions   | Explicitly unavailable; separate future design                                    | Approved A05                          |
| Raw HTML and arbitrary custom selectors | Canonical feature vocabulary; no raw data collection extension through imports    | Approved A06                          |
| Retention/privacy                       | Session reports; durable history opt-in, 30 days/500 records                      | Approved A07                          |
| Imported rule regex                     | Literal operators only, bounded known-feature matching                            | Approved A04                          |
| Confidence/conflicts                    | Family maxima, weak cap, high-evidence gate, conflict cap                         | Approved A08                          |
| Backend catalog feasibility             | Validate candidates, replace unsupported rules explicitly; do not weaken gate     | Deferred to F04 research and fixtures |
| License ownership                       | MIT proposed; copyright holder must be supplied before license grant/distribution | Pending before distribution           |

## Risks to resolve in implementation

- Collector allowlist may limit headless CMS/backend coverage; marketing must describe observability honestly.
- MAIN-world globals and DOM can be spoofed; evidence scores cannot establish certainty.
- Chrome action/panel grants, document identity, worker recovery and generated WXT paths require actual browser tests.
- Resource limits, false-positive thresholds and release timeline are targets until measurements exist.
- Structured validation cannot by itself enforce data minimization, runtime sender authentication or data provenance. The F01 sender helper is not yet wired to a privileged message listener. Contract tests are not a privacy/security audit.

## Sign-off

Owner/reviewer: **project owner (approval provided in chat)**. Review date: **2026-11-04**. Decision: **A01–A08 approved; F00 and F01 authorized**. Requested amendments: **none**.

The owner explicitly approved proposed decisions A01–A08 on 2026-11-04, authorized F00, and subsequently directed F01. Catalog feasibility is deferred to F04 research and fixtures. Copyright holder/attribution remains pending before distribution; no license grant is made here. Later implementation may revise decisions through a short documented change with impact and validation evidence.

## Planning validation

On 2026-11-04, the isolated contract package passed strict TypeScript checking and all 21 Node contract tests. Checked using Node v26.7.0, pnpm v11.21.0, TypeScript 5.9.3 and Zod 4.6.7 on Windows. The lockfile records the resolved dependencies. These checks validate draft contract behavior only.

## Phase 0 results (2026-11-04)

- Initialized Git on `main`; no commit was created.
- Environment: Windows, Node v26.7.0, pnpm v11.21.0. Workspace pins WXT 0.20.11, React 19.2.0, Tailwind CSS 4.1.17, TypeScript 5.9.3, Vitest 3.2.4, Playwright 1.55.0, ESLint 10.14.0 and Prettier 3.6.2.
- Passed: `rtk proxy pnpm install --frozen-lockfile`; `rtk proxy pnpm check` (format, lint, typecheck, unit tests, production build and manifest validation); `rtk proxy pnpm zip`.
- Vitest executed one foundation assertion successfully. A temporary intentional failing assertion was also observed to fail the runner and was removed.
- WXT generated `popup.html` and `sidepanel.html`; manifest validation passed for MV3, the exact initial permission set, no host permissions/content scripts, and the declared restrictive CSP.
- Playwright E2E remains **not passed**: the Playwright browser download timed out during installation, and the local test consequently reported the missing Chromium executable. CI config installs Chromium and runs the E2E suite, but CI has not run in this delivery. Native action invocation and side-panel behavior were not manually checked.
- No detection, collection, storage, or catalog behavior was implemented. Catalog feasibility remains deferred to F04 research and fixtures. Copyright holder/attribution remains pending before distribution; no license grant was added. No security/privacy audit is claimed.

## Phase 1 results (2026-11-04)

- Promoted the prototype schemas into `packages/shared`; the previous `docs/contracts/contracts.ts` is a deprecated re-export shim and the old Node test file was migrated to Vitest.
- Passed F01 contract tests for valid/invalid schema shapes, report/evidence/version references, score/confidence consistency, unsupported schema/protocol versions, source/key compatibility, registry duplicate IDs/metadata/conflict references, and exact popup/side-panel sender authorization. Root Vitest result: 26 tests passed across 2 files.
- Added typed pure `DetectionEngine` and `ScanRepository` interfaces only; no matching or persistence implementation was added.
- Shared and engine independently typecheck with ES-only library definitions. Lint restrictions and `pnpm check:boundaries` validate declared/public exports, dependency allowlists, cross-package imports, and an acyclic workspace dependency graph. No forbidden engine/shared imports or cycles found.
- Passed after F01 changes: `rtk proxy pnpm install --frozen-lockfile`; `rtk proxy pnpm check`; and `rtk proxy pnpm --dir docs/contracts check` (compatibility path delegated to the shared typecheck and 25 contract tests). Root check passed formatting, lint, boundary graph, root/shared/engine typechecks, all 26 Vitest tests, production build, and manifest validation.
- The Phase 0 Playwright browser-install/E2E limitation and native Chrome action/panel checks remain pending; no CI run is claimed. Copyright attribution remains pending before distribution.

## Phase 2 results (2026-11-04)

- Added popup-explicit scan start, typed `scan.get`/`report.latest`, worker-owned orchestration, per-tab supersession, Chrome top-frame `documentId` injection, transient exact-URL recheck, and startup recovery to `interrupted`. The side panel only reads status and does not request a new activeTab grant.
- Packaged self-contained injection functions run in the isolated world and MAIN world. The isolated collector emits allowlisted marker/generator/asset/cookie-name tokens only; the MAIN probe inspects a fixed set of own descriptors without invoking getters/functions. Header collection is `unavailable`.
- Added output shape/own-data-descriptor/count/byte preflight and strict background schema validation. Session state is capped at five jobs; successful collection is represented as `collected`, never as a zero-detection report. Session storage failure is surfaced as a warning while the worker remains alive.
- Added local happy-dom collector fixtures/canaries, hostile accessor checks, budget tests, and coordinator tests for stale navigation, supersession, interruption, timeout, restricted/access-required sources, partial sources, and storage failure.
- Passed `rtk proxy pnpm install --frozen-lockfile` and final F02 `rtk proxy pnpm check`: formatting, lint, package-boundary checks, root/shared/engine typechecks, 40 Vitest tests across five files, production WXT build, and generated manifest validation. The manifest still has exactly `activeTab`, `storage`, `scripting`, `sidePanel`, no host permissions/content scripts, and unchanged restrictive CSP.
- Bounded Playwright Chromium installation was attempted twice and timed out at download/extraction. `rtk proxy pnpm exec playwright test` consequently failed because the Chromium executable was absent. Actual Chromium injection, MAIN/isolated-world behavior, navigation, activeTab grant, and native side-panel behavior remain unverified. No CI run or privacy audit is claimed; attribution remains pending before distribution.

## Phase 3 results (2026-11-04)

- Implemented an independent deterministic engine at `packages/detection-engine`: strict registry/snapshot/context validation, bounded literal operators, any/all/exclusions, unavailable-source handling, canonical evidence deduplication, family-max scoring, weak-only suppression, independent-family high-confidence gate, and 59-point conflict cap.
- Findings contain only matched evidence and contributing rule revisions. Version extraction accepts directly attached normalized versions only from supported generator/asset features; version disagreements remain structured candidates, capped at 16 displayed candidates with total count and overflow metadata. Technology conflicts are explicit and retain evidence. The engine has no browser, DOM, React, storage, network, time or random dependencies.
- Added 18 engine tests, a collector-to-engine local fixture, and an executable benchmark. Final measured result: Node v26.7.0, Windows 10.0.26100 x64, 50 rules / 2,000 input features, 3 warmups / 11 runs, median 22.678 ms and p95 33.463 ms. This is a fixture baseline, not a production performance guarantee.
- Final root `pnpm check` passed formatting, lint, package boundaries, root/shared/engine typechecks, 60 tests across 8 files, production build and manifest validation. Independent engine typecheck and its 18 unit tests also passed.
- F03 does not add a validated production catalog, connect detection to scan orchestration/UI, or establish browser runtime behavior. Actual Chromium injection/world isolation/navigation/activeTab/side-panel checks remain pending. No privacy audit or CI run is claimed; attribution remains pending before distribution.

## Phase 4 results (2026-11-04; incomplete; research continuing)

- Added a declarative bundled registry with 18 IDs covering 17 original target candidates plus Google tag as a replacement for the ambiguous Google Analytics label. Eight are enabled: WordPress, Joomla, jQuery, Bootstrap, Vue, Next.js, Google Tag Manager, and Google tag. Provenance, source/license notes, specificity rationale and limitations are in the registry.
- Ten rules that use existing collector vocabulary remain disabled (React, Angular, Nuxt, Drupal, Ghost, Webflow, Squarespace, Wix, TYPO3, Shopify); the collector feature being available does not substitute for exact primary-source evidence. Thirty-two original candidates remain unimplemented/unreviewed; Google tag replaces Google Analytics because the official `gtag.js` source is product-agnostic.
- Joomla was enabled from primary Joomla core: `Document` sets the default generator to `Joomla! - Open Source Content Management`, and `MetasRenderer` emits it as `meta name=generator`. The exact phrase is tokenized as Joomla; no version is inferred.
- GTM and Google tag add no schema vocabulary: the real and serialized collectors recognize only exact host/path pairs for `gtm.js` and `gtag/js`, output fixed asset tokens, and discard all query values (including IDs). Google tag is not labeled Google Analytics because Google's official docs say it supports multiple products. Collector privacy/schema tests and collector-to-engine fixtures cover positive, wrong-host/path, misleading and absent cases.
- Local authored fixtures exercise actual `collectPageEvidence` -> CollectorPayloadSchema -> evidence snapshot normalization -> production registry -> engine. Calibration positives: TP=8 FP=0 FN=0 TN=56; separate absent cases add 16 TN. Holdout: 11 fixtures, TP=0 FP=0 FN=0 TN=88; zero false-high findings. Combined: TP=8 FP=0 FN=0 TN=160; precision 100%, observable recall 100%, FPR 0%. Versions: 1/1 reported correct; unknown versions 7/8 detections (87.5%). Coverage is 8/50. Every enabled ID has one positive, two separate absent and eleven misleading/absent fixtures.
- These are small hand-authored synthetic cases and not broad accuracy evidence. Nominal fixture ratios are not considered target achievement because the corpus is not representative. The 50-ID F04 gate remains unmet; continue F04 without scope reduction. No permissions or collection budgets were expanded.
- Final root `pnpm check` after this catalog batch passed formatting, lint, boundaries, all typechecks, 67 tests across 9 files, production build, and manifest validation.
- F03 remains unwired to scan orchestration/UI. Actual Chromium injection, world isolation, navigation, activeTab and side-panel checks remain pending. No privacy audit or broad real-world accuracy claim is made.
