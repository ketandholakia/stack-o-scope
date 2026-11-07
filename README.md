# Stack-O-Scope

**Discover What Powers Every Website.**

Stack-O-Scope is a local-first website technology intelligence extension foundation for Chrome. The planned product will explain which technologies are observable on a page, why they matched, and how confident each finding is.

## Current status

Architecture A01–A08 approved by the project owner on 2026-11-04. F00-F03 are implemented; F04 is partial with eight enabled technologies (WordPress, Joomla, jQuery, Bootstrap, Vue, Next.js, Google Tag Manager, Google tag) and does not meet its 50-ID target. The WXT foundation, shared contracts, bounded collection, independent engine, candidate catalog and small synthetic corpus exist. Engine matching remains unwired to scan orchestration/UI; durable history is not implemented. F02 collection is not presented as findings. This is not a product release or security/privacy audit.

Read [the product requirements](docs/PRD.md), [architecture](docs/ARCHITECTURE.md), and [architecture review](docs/ARCHITECTURE_REVIEW.md). [Implementation tickets](docs/IMPLEMENTATION_TICKETS.md) define the remaining work and its acceptance gates.

## Foundation setup and checks

Requirements: Node.js 22.18.0 (see `.nvmrc`) and pnpm 11.21.0. From the repository root:

```powershell
pnpm install --frozen-lockfile
pnpm dev
pnpm format:check
pnpm lint
pnpm typecheck
pnpm typecheck:shared
pnpm typecheck:engine
pnpm check:boundaries
pnpm test
pnpm build
pnpm validate:manifest
pnpm test:e2e
pnpm zip
```

`pnpm test:e2e` builds the extension and tests the packaged popup using Playwright Chromium; install its browser first with `pnpm exec playwright install chromium`. The E2E harness does not verify native Chrome action grants or side-panel opening; those require a manual browser checkpoint. `pnpm zip` packages the WXT build. `pnpm check` includes formatting, lint, package boundary checks, root and independent shared/engine typechecks, unit tests, production build, and generated manifest validation.

The initial generated manifest must contain only `activeTab`, `storage`, `scripting`, and `sidePanel`, no host permissions or registered content scripts, and the restrictive extension-page CSP. `pnpm validate:manifest` enforces these properties and checks the popup/panel output paths.

Copyright holder/attribution remains pending before distribution. No license file or license grant is included. Catalog feasibility is deferred to F04 research and fixtures.

Foundation validation on 2026-11-04 (Windows, Node v26.7.0, pnpm v11.21.0): frozen-lockfile install, formatting, lint, strict typecheck, Vitest, production build, generated manifest checks, and WXT zip packaging passed. The Vitest runner was also verified to report a deliberate failing assertion; that temporary probe was removed. Playwright E2E has not passed: the bounded Chromium install attempt timed out during download/extraction and the test reported the expected executable missing. CI is configured to install Chromium and run E2E, but CI has not yet run. Native Chrome action/panel behavior remains unverified.

F01 validation on 2026-11-04: `pnpm install --frozen-lockfile`, root `pnpm check`, and `pnpm --dir docs/contracts check` passed. Root Vitest reported 26 passing tests (25 contract tests plus the foundation test). The shared and detection-engine packages also typecheck independently with DOM libraries excluded; boundary checks report no forbidden imports or workspace cycles. Chromium E2E and native Chrome action/panel checks remain pending as described above.

F02 validation on 2026-11-04: frozen-lockfile install and root `pnpm check` passed with 40 Vitest tests across 5 files. Happy DOM fixtures and coordinator tests cover safe tokens/canaries, bounded hostile inputs, descriptor getters, source status, supersession, stale navigation, interruption recovery, timeout, permission/restricted errors, and session storage failure. Production WXT build and manifest validation passed; approved permissions and CSP are unchanged. Playwright Chromium installation timed out twice; the E2E run failed because Chromium was unavailable. Actual Chrome injection/world isolation, activeTab grant, native navigation, and side-panel checks remain unverified.

F03 validation (2026-11-04): `rtk proxy pnpm check` passed formatting, lint, boundaries, root/shared/engine typechecks, all 60 Vitest tests across 8 files, production build, and manifest validation. Standalone engine typecheck and its 18 unit tests passed. Collector-to-engine integration uses local Happy DOM fixtures and test-only rules. Benchmark (`pnpm benchmark:engine`): Node v26.7.0, Windows 10.0.26100 x64, 50 rules / 2,000 features, 3 warmups / 11 measured runs, median 22.678 ms / p95 33.463 ms. Production catalog development remains F04. Actual Chromium/native extension checks remain outstanding.

F04 is **incomplete and continuing**: 18 registry IDs include one replacement candidate; 8 are enabled. Current synthetic counts: TP=8, FP=0, FN=0, TN=160; precision/observable recall 100%, FPR 0%; version accuracy 1/1, unknown versions 7/8; coverage 8/50. These samples are too small for broad accuracy claims or to meet release accuracy targets. See `docs/DETECTION_RULES.md` and the F04 ticket for candidate classification and batch details. Chromium verification and scan/UI integration remain outstanding.

## Documentation

| Document                                           | Purpose                                                  |
| -------------------------------------------------- | -------------------------------------------------------- |
| [PRD](docs/PRD.md)                                 | Scope, requirements, release criteria, user journeys     |
| [Architecture](docs/ARCHITECTURE.md)               | Boundaries, planned workspace, scan lifecycle, decisions |
| [Data model](docs/DATA_MODEL.md)                   | Contracts, protocol, persistence, migrations             |
| [Detection rules](docs/DETECTION_RULES.md)         | Restricted matching, confidence, conflicts, catalog plan |
| [Security](docs/SECURITY.md)                       | Permissions, privacy, threats, export safety             |
| [Testing](docs/TESTING.md)                         | Test matrix, corpus, accuracy and release gates          |
| [Roadmap](docs/ROADMAP.md)                         | Twelve gated implementation phases                       |
| [Tickets](docs/IMPLEMENTATION_TICKETS.md)          | Dependencies, concrete tasks and completion criteria     |
| [Review](docs/ARCHITECTURE_REVIEW.md)              | Proposed decisions, risks, approval record               |
| [Master prompt](docs/MASTER_DEVELOPMENT_PROMPT.md) | Detailed implementation specification                    |
| [Sources](docs/SOURCES.md)                         | Official technical references and their implications     |

## Shared contracts

[`packages/shared`](packages/shared/src/index.ts) is authoritative for Zod schemas, inferred types, rule registry validation, privileged UI sender checks, and pure engine/storage interfaces. The old [docs/contracts](docs/contracts/README.md) path is a deprecated compatibility shim; its schemas and tests were promoted and migrated to Vitest. Schema checks are not a privacy audit or a production detector.

## Product commitments

No account, cloud backend, telemetry, remote executable rules, or background browsing surveillance. Core collection, matching, reports, and optional history stay on the device. Missing evidence is shown explicitly; technology guesses are never displayed as confirmed facts.

Initial target: v0.1.0 with 50 independently validated signatures, an independent engine, popup, side panel, evidence, and confidence. The 100+ catalog, history, exports, custom rules, and comparison are staged in the roadmap.

Proposed license: MIT. A license grant must be added with an owner-approved copyright holder before distribution. See [contributing](CONTRIBUTING.md) and [security reporting](SECURITY.md).
