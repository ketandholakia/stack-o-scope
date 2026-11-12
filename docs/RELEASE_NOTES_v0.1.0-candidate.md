# Release notes — v0.1.0 candidate (DRAFT — not a release)

Status: draft, 2026-11-10. This document is a packaging artifact of the F11 audit pass. **This is not a published release, a store submission, or a sign-off.** Store submission, publication, pushing/merging, and communications require explicit owner authorization. The proposed MIT license has **no owner-approved copyright holder** yet and no license grant is included, so the package cannot lawfully be distributed as-is.

## What is implemented (F00–F10, all with automated evidence)

- **Bounded, privacy-limited evidence collection** (top frame only; fixed token vocabulary; no form values, cookie values, URL paths/queries or page text; HttpOnly cookies invisible).
- **Pure detection engine** with correlation-family scoring, confidence caps, conflicted statuses, deterministic output, and per-detection score explanations.
- **Bundled catalog**: 39 registry IDs, 38 enabled (independently supported subset smaller — see gates below).
- **Popup + side panel**: scan initiation from the popup only; report views with matched-evidence detail, filters, themes; side panel views for Scan, History, Rules, Compare.
- **Opt-in durable history** (Dexie, off by default; incognito never writes; retention 30 days/500 scans; transactional save/cascade/delete; clear-vs-reset distinction).
- **Custom rules**: bounded JSON import (256KiB/8KiB/depth/dangerous-key limits), staged-disabled imports, merged-registry activation gate, JSON-text editor with revision bumps, export as data. No code execution surface.
- **Exports**: JSON/CSV/Markdown of a single report and Markdown/JSON comparison exports — schema-validated content, escaping and filename allowlisting, local blob downloads only.
- **Comparison**: client-side, by stable technology ID, unknown versions stay unknown, unequal coverage never claims removal.

## Validation evidence (automated)

- `pnpm check` full chain — exit 0, 2026-11-10: format, lint, package boundaries, three typechecks, **186 Vitest tests / 24 files**, production build, extended manifest validation (MV3, exact permissions, CSP, no web-accessible resources/external connectivity/content scripts, icons, version-from-package.json).
- Chromium E2E — **10/10 passed**, 2026-11-10, Chrome for Testing 156.0.8078.4, Windows 10.0.26100 x64: popup/panel truthful empty states, activeTab denial path, real collector worlds → registry → engine → session, MV3 worker restart recovery, history RPC over real IndexedDB, off-mode database absence, custom-rule import/activation/export/collision-refusal, history/compare view empty states.
- Privacy data-flow audit — `docs/PRIVACY_DATA_FLOW_AUDIT.md` (updated 2026-11-10 for F06–F10 surfaces): no network APIs, no external messaging, one object-URL site with guaranteed revoke, no page-data logging.
- Engine benchmark — Node v26.13.0, win32 x64: 50 rules / 2,000 features, median 36.37 ms, p95 87.2 ms.
- Package — `.output/stack-o-scope-0.1.0-chrome.zip`, SHA-256 `1e7e6a5d477ae765990326710914fff4b9ea43bfb87de22011e2f2d4b1107459`, 16 files, no sourcemaps/dev assets/keys/telemetry; the unpacked build tree was byte-identical across consecutive builds (the zip embeds timestamps, so its hash changes per rebuild — unpacked-tree reproducibility is the recorded claim).

## Gates NOT met (blocks release candidacy)

- **Catalog**: 38/50 enabled IDs (v0.1 target); 100+ for v0.2. Independent-corpus held-out recall 3/10 vs the 0.80 target; version truths unknown (N/A). Calibration blocked on F04's corpus expansion.
- **Manual browser matrix**: only Chrome for Testing 156.0.8078.4 automated; branded Chrome 157, Edge, other Chromium, native toolbar-granted multi-scan flow, and native accessibility across the four panel views remain pending.
- **Owner actions blocked**: MIT copyright holder + license grant; private security-reporting channel; store privacy declaration review and submission authorization.

## Pending items (from the tickets)

Active granted-collector interruption; browser restart/matrix; native accessibility; real two-scan native history/compare flow; F04 catalog batches and corpus expansion.
