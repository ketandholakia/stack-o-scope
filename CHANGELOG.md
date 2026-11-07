# Changelog

## Unreleased

- Recorded owner approval of architecture decisions A01–A08 and completed the Phase 0 foundation: pnpm workspace, WXT MV3 popup/side-panel shells, tooling, manifest validation, and CI.
- Completed F01 by promoting schemas to `@stack-o-scope/shared`, migrating contract tests to Vitest, defining typed engine/storage boundaries, adding source-key and registry validation, and enforcing workspace boundaries.
- Implemented F02 user-triggered evidence collection: bounded isolated-world DOM/resource features, fixed MAIN-world global descriptors, background revalidation, per-tab/document-bound scan jobs, bounded session state/recovery, and popup-only scan initiation. Detection matching and durable history remain out of scope.
- Implemented the standalone F03 deterministic detection engine with strict registry validation, literal predicates, correlation-family scoring, evidence/version provenance, conflicts, and bounded diagnostics. Rules in tests are fixtures only; there is no production catalog or scan-UI integration.
- Added a partial F04 bundled catalog: WordPress, jQuery and Bootstrap enabled; 13 candidate rules disabled; local end-to-end fixture corpus and explicit metrics. The 50-technology exit criterion remains unmet; catalog matching is not wired into scan orchestration/UI.
- Continued F04 with first-party Vue and Next.js runtime signatures, then safe Google Tag Manager and Google tag script tokens (exact hostname/path, query data discarded). Google tag is not mislabeled as Google Analytics. Current catalog has 7 enabled of 50; F04 and Chromium verification remain open.
- Enabled Joomla from its primary core generator default and HTML head renderer output; collector recognizes the canonical phrase without inventing a version. Current catalog has 8 enabled of 50; F04 remains open.
- Added local setup and validation commands. Evidence collection is implemented; detection matching and a validated catalog are not.
- Copyright holder/attribution remains pending before distribution; catalog feasibility is deferred to F04.
- Added product requirements, architecture, data model, security and testing plans.
- Defined proposed detection semantics, confidence rules and initial catalog research targets.
- Added a gated roadmap, implementation tickets, architecture review record and master development prompt.
- Added isolated TypeScript/Zod draft contracts and validation checks.

No detection features, validated catalog, Chrome extension release or security audit have been delivered. v0.1.0 remains a target.
