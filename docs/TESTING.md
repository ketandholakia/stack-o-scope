# Testing strategy

Status: product gates. F00-F04 candidate catalog/corpus checks are implemented; F04 remains incomplete at 8 independently supported enabled technologies versus a target of 50. Actual results and the Playwright browser-install limitation are recorded in the README and [architecture review](ARCHITECTURE_REVIEW.md). Small authored fixtures do not replace field accuracy evidence, actual Chromium injection checks, or a privacy audit.

## Layers

| Layer                | Tool introduced during implementation           | Required coverage                                                                                                                      |
| -------------------- | ----------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| Contracts            | Vitest (prototype uses Node test runner)        | Invalid shapes, bounds, cross-references, score/level consistency, version provenance                                                  |
| Engine               | Vitest                                          | Every operator, missing sources, rule any/all, exclusions, correlation, duplicate evidence, deterministic sorting, conflicts, versions |
| Rule corpus          | Vitest data-driven cases                        | Every enabled rule: positive, absent, misleading/ambiguous, applicable version cases                                                   |
| Collectors           | Vitest happy-dom fixtures plus real Chromium    | Minimized features, bounded traversal, privacy canaries, oversized/hostile values, source status, isolated/MAIN world boundaries       |
| Storage              | Vitest + fake-indexeddb and browser integration | Atomic save, idempotent retry, cascade delete, retention, migrations, quota failure                                                    |
| Integration          | Vitest                                          | Evidence to engine to serialized report; rules validation; export; protocol errors                                                     |
| UI/browser           | Playwright persistent Chromium                  | Built extension, popup/panel flows, real IndexedDB, focus and failure states                                                           |
| Security/performance | Dedicated integration and benchmark cases       | Privacy canaries, no runtime outbound traffic, resource limits, stale jobs                                                             |

Meaningful tests must exercise behavior or a security boundary. Avoid screenshots as a substitute for detection assertions, or tests merely asserting implementation constants. Tests and fixtures accompany each feature, not only Phase 11.

## Fixture corpus

Use local deterministic HTTP fixtures, never public websites as the release gate. Live smoke checks may supplement but cannot replace repeatable tests. Store fixture provenance, license, expected technology IDs/versions, expected nonmatches, expected source availability, and the reason each signature is specific. Keep calibration and holdout sets separate and versioned.

Required groups: React, WordPress, plain HTML, mixed frameworks, obsolete markers, misleading product names in text/URLs, generic PHP/CSRF cookies, repeated assets in multiple APIs, conflicting versions, inaccessible headers/cookies, query/path canaries, foreign frames, huge DOM, malicious property descriptors, and no available sources. Never include real credentials, account pages, or personal browsing captures.

Per-rule positives must contain the actual observable signal, not only a fixture JSON that copies a rule pattern. Include DOM-to-feature integration coverage so a signature cannot pass while its collector never emits its key. Version fixtures include malformed, unsupported prerelease, and conflicting versions. Ensure plain HTML always produces zero findings.

## Accuracy gate

The following are proposed release targets, not achieved measurements: precision >=98% across reported findings, recall >=80% over technologies labelled as browser-observable by supported sources, false-positive rate <=1% over labelled absent technology/fixture pairs, and >=95% accuracy for reported versions. Publish counts and per-technology results with denominators; small samples must be disclosed. No false high-confidence finding in the holdout corpus. Do not change labels to reach thresholds.

Precision = TP/(TP+FP); recall = TP/(TP+FN); false-positive rate = FP/(FP+TN); version accuracy = correct reported versions/all reported versions. Track unknown-version rate separately. Unsupported/missing evidence is reported as coverage, not silently removed from the metrics. For zero denominators report N/A. Corpus coverage counts enabled technologies with all mandatory cases, independent of aggregate accuracy.

## Browser workflows

1. Load built MV3 extension in a clean persistent Chromium profile; open popup through its extension URL for component flow tests, plus test actual action invocation manually for activeTab behavior.
2. Invoke the extension on local React and WordPress fixtures; inspect evidence, confidence, category filters and search; plain HTML produces a truthful empty state.
3. Open panel through a real button gesture, confirm same report and responsive layout. Browser side-panel chrome may need a manual checkpoint; testing its extension document alone does not prove native panel opening.
4. Navigate/switch documents during a scan; panel remains read-only and stale results are rejected. Verify access-required and restricted-page states. Test Chrome restricted pages manually where automation cannot reproduce action invocation accurately.
5. Close popup mid-scan and restart worker; status recovers or becomes interrupted. Double-scan results cannot overwrite a newer run. F02 does not automatically retry.
6. In v0.2 enable history; reload, group/search, delete one, clear all, prune retention, deny storage, export each format and validate bytes/schema.
7. In v0.3 import valid and invalid rules, keep staged imports inactive, reject nested pollution keys and excessive input, edit/disable/export rules, test fixtures and compare stored scans with unequal coverage.
8. Inspect stored data, report exports, logs and extension/page network activity with canary tokens in credentials, URL paths/query, HTML, cookies and input values. Canary values must never persist or export; distinguish fixture page requests from extension-initiated requests.

Playwright extension tests require a persistent Chromium context; use its supported bundled Chromium route and record browser version. Headed/Xvfb runs may be needed for extension surface checks. Follow [Playwright's extension testing guidance](https://playwright.dev/docs/chrome-extensions). Never reuse a personal browser profile for automation.

## Performance and automation

Establish a repeatable baseline on recorded hardware: pure matching target p95 <=100ms for 50 rules/2,000 normalized features; full scan target <=2s p95 excluding user interaction, hard deadline 5s. Publish sample size, warm/cold conditions and actual values. Verify byte/count caps before materializing payloads, cancellation and partial results. Treat budgets as initial targets to validate, not promises.

Phase 0 CI must install with a frozen pnpm lockfile, check formatting, lint, strict types, unit tests, production build, and generated-manifest permissions/CSP; use independent checks where practical. Later add integration, corpus metrics, dependency/license audit and critical E2E. Commands become real package scripts before being documented as available.

Release requires zero type/lint errors, passing unit/integration/critical E2E, all enabled rules' required fixtures, accuracy results, tested migration paths, successful reproducible build/package, manifest/privacy audit, and no known high/critical vulnerabilities. Manual browser check results must name OS/browser/version and date; unexecuted checks remain pending. Attach evidence to [release ticket F11](IMPLEMENTATION_TICKETS.md#f11--release-audit-and-packaging).
