# Repository Guidelines

## Current State and Review Boundary

Architecture decisions A01–A08 were approved by the project owner on 2026-11-04. Phases 0–3 are implemented, and F04 has a partial catalog: thirty-eight enabled independently supported technology IDs, not the 50 target. The engine is not yet wired into scan orchestration/UI; durable history and a validated 50-rule catalog do not exist. Read `docs/ARCHITECTURE_REVIEW.md` and `docs/IMPLEMENTATION_TICKETS.md` before phase work; the master prompt is the detailed specification.

## Architecture and Data Boundaries

The root WXT application uses four internal packages: shared contracts, pure detection engine, bundled rules and storage. Their exports and dependency boundaries are enforced by `pnpm check:boundaries`. Keep browser collection, React and persistence out of the engine. Imported rules must remain declarative and cannot expand collector access. Follow `docs/DETECTION_RULES.md` for deduplication, correlated evidence, confidence caps and uncertainty.

Never collect form values or persist raw HTML, cookie values, arbitrary URL paths/query strings or page text. Report only sanitized, recognized technology features and origin metadata. Header collection is unavailable with the approved initial permissions. Do not invent detections to populate UI states; F02 collection is not detection, and F03 is not yet integrated into UI.

## Existing Checks

Root `package.json` defines workspace checks. Use the documented pnpm scripts for build, typechecking, lint, formatting, Vitest, boundaries, manifest validation, and Playwright. `docs/contracts` is a deprecated re-export compatibility path, not a duplicate schema package. Report Chromium injection/E2E and native browser checks as pending unless actually run.

## Workspace and Handoffs

The user's environment may supply an RTK wrapper configuration (an external personal file, not part of this repository) that requires shell commands to be prefixed with `rtk`. If that configuration is present, use `rtk proxy` for tools lacking a native RTK wrapper; if it is absent, run the documented pnpm scripts directly. Preserve unrelated work and never claim unexecuted checks passed. Do not commit, push, merge, publish, submit store listings or send communications without authorization. Update documentation with actual phase results and pending gates; do not equate passing schema tests with a privacy audit.
