# Stack-O-Scope

**Discover What Powers Every Website.**

Stack-O-Scope is a local-first website technology intelligence extension foundation for Chrome. The planned product will explain which technologies are observable on a page, why they matched, and how confident each finding is.

## Current status

All foundation and feature phases F00–F10 are implemented with automated evidence (as of 2026-11-10): bounded collection, pure engine with score explanations, bundled catalog of 40 IDs (40 enabled — the 50-ID target is unmet), popup/side-panel UI with Scan/History/Rules/Compare views, opt-in Dexie history, custom-rule import/activation/export, JSON/CSV/Markdown exports with safe local downloads, and client-side scan comparison. The F11 release-audit pass is documented (manifest/CSP/permissions inspection, privacy data-flow audit across all surfaces, dependency license inventory, byte-identical double-build, packaged zip with checksum). **Release candidacy is not claimed**: accuracy gates are unmet (independent held-out recall 3/10 vs 0.80), the MIT copyright holder and a private security-reporting channel are owner-blocking items, and the native browser matrix beyond Chrome for Testing 156.0.8078.4 remains pending. See [release notes draft](docs/RELEASE_NOTES_v0.1.0-candidate.md) and the F11 record in [implementation tickets](docs/IMPLEMENTATION_TICKETS.md).

Read [the product requirements](docs/PRD.md), [architecture](docs/ARCHITECTURE.md), and [architecture review](docs/ARCHITECTURE_REVIEW.md). [Implementation tickets](docs/IMPLEMENTATION_TICKETS.md) define the remaining work and its acceptance gates.

## Known limitations

- **Top frame only.** Collection inspects the top frame; iframes and shadow DOM are not scanned.
- **One-shot scans.** Evidence is collected once, at click time; nothing monitors the page afterwards, and navigation invalidates the previous result.
- **Low-confidence filename matches.** `react`, `vue`, and `angular` script basenames and `/wp-includes/` paths are matched by filename only and stay low confidence; they can be present without the technology or spoofed by it.
- **HttpOnly cookies are invisible.** Only `document.cookie` names are observable, so HttpOnly cookies (including the real `wordpress_logged_in_*` auth cookie) are never seen; matching that name is best-effort and its absence is never evidence.
- **No HTTP headers.** The approved initial permissions do not include header access; server/framework signals that only appear in headers cannot be observed.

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

Validation evidence is dated in [implementation tickets](docs/IMPLEMENTATION_TICKETS.md) (F00–F11 records), [testing](docs/TESTING.md) (release-audit evidence 2026-11-10), and the [F05 native verification checkpoint](docs/F05_NATIVE_VERIFICATION.md). Playwright E2E runs against Chrome for Testing 156.0.8078.4 (branded Chrome no longer supports command-line extension loading); the executable is provided via `PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH`. CI is configured but has not yet run.

Copyright holder/attribution remains pending before distribution. No license file or license grant is included. Catalog expansion to the 50-ID release target is deferred to F04 (29 enabled today).

## Documentation

| Document                                                   | Purpose                                                  |
| ---------------------------------------------------------- | -------------------------------------------------------- |
| [PRD](docs/PRD.md)                                         | Scope, requirements, release criteria, user journeys     |
| [Architecture](docs/ARCHITECTURE.md)                       | Boundaries, planned workspace, scan lifecycle, decisions |
| [Data model](docs/DATA_MODEL.md)                           | Contracts, protocol, persistence, migrations             |
| [Detection rules](docs/DETECTION_RULES.md)                 | Restricted matching, confidence, conflicts, catalog plan |
| [Security](docs/SECURITY.md)                               | Permissions, privacy, threats, export safety             |
| [Privacy data-flow audit](docs/PRIVACY_DATA_FLOW_AUDIT.md) | Stage-by-stage scan-path privacy review and limits       |
| [Testing](docs/TESTING.md)                                 | Test matrix, corpus, accuracy and release gates          |
| [Roadmap](docs/ROADMAP.md)                                 | Twelve gated implementation phases                       |
| [Tickets](docs/IMPLEMENTATION_TICKETS.md)                  | Dependencies, concrete tasks and completion criteria     |
| [Review](docs/ARCHITECTURE_REVIEW.md)                      | Proposed decisions, risks, approval record               |
| [Master prompt](docs/MASTER_DEVELOPMENT_PROMPT.md)         | Detailed implementation specification                    |
| [Sources](docs/SOURCES.md)                                 | Official technical references and their implications     |

## Shared contracts

[`packages/shared`](packages/shared/src/index.ts) is authoritative for Zod schemas, inferred types, rule registry validation, privileged UI sender checks, and pure engine/storage interfaces. The old [docs/contracts](docs/contracts/README.md) path is a deprecated compatibility shim; its schemas and tests were promoted and migrated to Vitest. Schema checks are not a privacy audit or a production detector.

## Product commitments

No account, cloud backend, telemetry, remote executable rules, or background browsing surveillance. Core collection, matching, reports, and optional history stay on the device. Missing evidence is shown explicitly; technology guesses are never displayed as confirmed facts.

Initial target: v0.1.0 with 50 independently validated signatures, an independent engine, popup, side panel, evidence, and confidence. The 100+ catalog, history, exports, custom rules, and comparison are staged in the roadmap.

Proposed license: MIT. A license grant must be added with an owner-approved copyright holder before distribution. See [contributing](CONTRIBUTING.md) and [security reporting](SECURITY.md).
