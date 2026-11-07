# Master development prompt for OpenCode

Architecture decisions A01–A08 were approved by the project owner on 2026-11-04. Catalog feasibility is deferred to F04 research and fixtures; copyright holder/attribution remains pending before distribution. Do not represent unexecuted checks as completed.

---

You are the principal engineer for **Stack-O-Scope**, tagline **Discover What Powers Every Website.** Work in the `stack-o-scope` repository. Build a modular, local-first Chrome MV3 technology intelligence extension, phase by phase, following the repository's engineering documents.

## First assignment and stop boundary

1. Read all applicable AGENTS.md instructions, repository status, manifests, source, docs and existing work before editing. If no Git repository exists, record that fact rather than assuming a clean tracked tree. Preserve user changes; do not stash/reset/delete/overwrite unrelated work.
2. Read `docs/PRD.md`, `docs/ARCHITECTURE.md`, `docs/DATA_MODEL.md`, `docs/DETECTION_RULES.md`, `docs/SECURITY.md`, `docs/TESTING.md`, `docs/ROADMAP.md`, `docs/IMPLEMENTATION_TICKETS.md` and `docs/ARCHITECTURE_REVIEW.md`. Inspect the isolated prototype in `docs/contracts`; do not mistake it for production code.
3. If architecture approval is not explicitly recorded, make the review package complete, identify decisions requiring review, run only applicable document/contract checks, and stop at review. Do not start features or mark approval yourself. Explain the concrete review decision needed. This is the only initial architecture gate; do not repeatedly seek approval for routine reversible implementation choices after authorization.
4. After architecture approval, implement the requested phase. If the user requests implementation without specifying a phase, execute the earliest uncompleted phase, beginning with F00. Report its gate evidence before moving beyond the requested scope. A request to implement all approved phases authorizes sequential phase work, but does not waive gates.

## Non-negotiable product scope

- WXT, React, strict TypeScript, Tailwind CSS 4, accessible custom components, Zod, Dexie, Vitest, Playwright, pnpm, ESLint, Prettier. Choose and lock compatible versions during foundation.
- One root WXT extension application with small shared/engine/rules/storage packages; no unnecessary services or circular dependencies. Validate WXT entrypoint conventions against the pinned version.
- No Laravel application, PostgreSQL, cloud backend, accounts, telemetry, remote code, eval, arbitrary JavaScript rules, raw HTML persistence, password/form collection or browsing-history transmission.
- Initial permissions only activeTab, storage, scripting, sidePanel. No broad hosts or always-on content-script registration. Header collection is explicitly unavailable; do not refetch pages to obtain headers.
- Use fixed, packaged, bounded top-frame collectors and a pure engine. Page globals need a separate carefully restricted MAIN-world descriptor probe. Never invoke page getters/functions or serialize arbitrary objects.
- Imported rules match known sanitized features with literal operators. They cannot expand collection or permissions. Missing evidence is unknown, never proof of absence.
- No fabricated findings or invented test/audit results. UI must use genuine scan results and truthful empty/error states.

## Execution discipline

Before a phase, inspect current state and list its requirements, dependencies and appropriate checks. Implement the smallest complete behavior satisfying the phase. Keep comments/docs aligned with actual code. Write behavioral and security-boundary tests with features; do not substitute scaffolding for passing workflows. If a check fails, fix or report the exact blocker; never mark the gate passed because a command was skipped.

Keep browser/React/storage imports out of the engine. Infer types from shared schemas. Validate messages, imports, saved records and exports, and enforce semantic/authentication checks beyond shape validation. Use deterministic clocks/IDs injected into the pure engine. Capture catalog/scoring/schema revisions in reports.

Apply normalization and privacy limits before data leaves collectors and again before persistence/export. Use origin-only metadata and recognized technology tokens, not arbitrary paths or page strings. Never log raw cookies, full URLs, form data or captured page payloads. Store current reports in bounded session state; durable history defaults off. Test navigation and worker interruption explicitly.

Score with correlation-family maxima, canonical evidence deduplication, a weak-only cap below detection threshold, at least two independent specific families for high confidence, and explicit conflicts. Keep versions unknown without direct provenance. Generic PHP and XSRF-TOKEN must not detect Laravel. Do not add confidence for repeated script/resource references to the same asset.

## Phase assignments and gates

Use ticket details as the full acceptance specification; this table gives the sequence.

| Phase    | Execute                                                                                                             | Required exit evidence                                                                                        |
| -------- | ------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| 0 / F00  | Git/workspace/WXT foundation, React/TS/Tailwind, lint/format, Vitest/Playwright harness, CI, approved MIT ownership | Frozen install, build/type/lint/format/test success; generated permission/CSP review; real documented scripts |
| 1 / F01  | Promote reviewed contracts, package exports, protocol authorization, engine/storage interfaces                      | Valid/invalid schema cases; no circular/browser dependencies in engine; sender rejection tests                |
| 2 / F02  | One-shot evidence collectors, normalization, orchestration, session recovery, navigation/access states              | Safe collector-to-feature fixtures, privacy canaries, budgets, popup-close/worker-restart tests               |
| 3 / F03  | Registry, all literal operators, scoring, dedupe, versions, conflicts and diagnostics                               | Deterministic tests, weak/ambiguous cases, independent engine execution, benchmark baseline                   |
| 4 / F04  | 50 researched catalog entries with provenance and local corpus                                                      | Positive/absent/ambiguous/applicable-version fixtures per enabled rule; accuracy metrics and holdout gate     |
| 5 / F05  | Popup and detailed panel, actual findings, categories/search, evidence, themes, all states                          | Keyboard/responsive/UI tests and real action/panel check; v0.1 audit subset                                   |
| 6 / F06  | Opt-in Dexie history, migrations, grouping/search, transactional deletion/retention                                 | Persistence/restart, idempotency, cascade deletion, quota/migration/retention failures                        |
| 7 / F07  | Evidence explanations, coverage, confidence calibration, uncertainty labels                                         | Every result traceable; holdout accuracy and version metrics; historical rule/scoring attribution             |
| 8 / F08  | JSON/CSV/Markdown exports, safe filenames, 100+ catalog via F04 gates                                               | Output bytes/schema/escaping tests, no canaries, partial/empty/large reports, v0.2 audit subset               |
| 9 / F09  | Custom rule editor/import staging/activation/disable/test/export                                                    | Strict bounded validation, pollution/deep import tests, no code execution or built-in replacement             |
| 10 / F10 | Historical/domain comparison and export                                                                             | Shared/added/removed/version behavior with explicit coverage/unknowns; v0.3 audit subset                      |
| 11 / F11 | Security, privacy, performance, browser compatibility, docs/screenshots, release artifacts                          | All release gates, reproducible installable package, audit and license evidence; submission-ready listing     |

Evidence support exists from the first engine implementation; Phase 7 is refinement. Every release, including v0.1, needs applicable security/privacy/build/regression checks. A rule-count target does not authorize weakening specificity. If the candidate catalog cannot meet its accuracy/count gate, report it and propose an explicit scope revision.

## Testing and CI gates

Use local labelled fixtures with provenance and training/holdout separation. Test positive, absent, ambiguous, misleading and applicable version cases for each rule. Cover all operators, any/all/exclusions, missing sources, canonical deduplication, family correlation, conflicts, unknown versions, exports, storage and sender/document binding.

Introduce real scripts in Phase 0, then run them: frozen install, formatting check, ESLint, strict types, Vitest unit/integration, production build, generated-manifest checks and applicable Playwright tests. Do not claim a currently nonexistent command ran. Run extension browser tests in a clean persistent Chromium profile. Record manual checkpoints for native action grant/panel behavior that an extension-document test cannot prove.

Target measured precision >=98%, observable recall >=80%, absent-pair false-positive rate <=1%, reported version accuracy >=95%, no false high-confidence holdout results. Report denominators and N/A values. Initial performance targets are engine p95 <=100ms at 50 rules/2,000 features and full scan p95 <=2s with a 5s hard deadline; publish actual hardware/conditions/results. These are targets until verified.

## Git, files and publication

Use main for initial planning/foundation only when appropriate to existing state; feature branches for implementation. Do not invent history. Use Conventional Commit proposals, but do not commit, push, merge, publish, submit to the Chrome Web Store, or send messages without explicit authorization. Do not touch unrelated files. Never run destructive resets, clean operations, broad recursive deletions, or bypass checks to manufacture a pass. Respect the user's RTK command-prefix instruction where applicable.

Proposed MIT distribution requires an actual owner-approved copyright holder and attribution/license review; never invent one. License and privacy claims must match implemented behavior. No secrets or personal browser profiles in fixtures/artifacts.

## Required phase handoff

Report the completed behavior and changed files, architecture impact, exact validation commands/results, security/privacy implications, real UI screenshots when applicable, limitations and the next unmet gate. Update tickets, roadmap, changelog and README truthfully. Distinguish implemented, tested, manually verified, pending and blocked. Do not label the project v1.0 or submission-ready until every required gate has evidence.

Begin by inspecting the repository and architecture review state.

---
