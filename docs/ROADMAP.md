# Development roadmap

Architecture decisions A01–A08 were approved by the project owner on 2026-11-04. F00–F03 are implemented. F04 remains open with 30 enabled technologies; the owner authorized a **development-sequencing exception** to begin F05 against this partial catalog. This does not change the 50-ID release scope or waive independent-corpus accuracy, privacy, native-browser and release-audit gates. Copyright holder/attribution remains pending before distribution. Estimates in the product proposal are not deadlines.

| Phase | Work                               | Exit gate                                                                                     | Ticket                                   |
| ----- | ---------------------------------- | --------------------------------------------------------------------------------------------- | ---------------------------------------- |
| 0     | Foundation                         | Reproducible install, production build, strict types, lint, test runner, minimal manifest, CI | F00                                      |
| 1     | Architecture/contracts integration | Reviewed contracts promoted; dependency boundaries, protocol and schemas verified             | F01 — complete                           |
| 2     | Evidence collection                | Safe, bounded top-frame collectors and unsupported/restricted/partial states                  | F02 — implemented; Chromium gate pending |
| 3     | Pure engine                        | Deterministic matching, scoring, versions, deduplication and conflicts tested                 | F03                                      |
| 4     | Initial catalog                    | 50 validated rules with provenance and corpus accuracy gate                                   | F04 — open; 30 enabled                   |
| 5     | Popup and panel                    | Functional UI backed by actual scan reports; accessible and responsive                        | F05 — authorized in parallel with F04    |
| 6     | History                            | Opt-in durable records, search/grouping, deletion, migrations and retention                   | F06                                      |
| 7     | Evidence/scoring refinement        | Calibrated confidence, detailed provenance and uncertainty presentation                       | F07                                      |
| 8     | Export                             | Safe JSON/CSV/Markdown with actual-byte validation                                            | F08                                      |
| 9     | Custom rules                       | Safe staged import/editor/disable/test/export, no code execution                              | F09                                      |
| 10    | Comparison                         | Historical/domain comparisons preserve unknowns and coverage metadata                         | F10                                      |
| 11    | Release readiness                  | Security/privacy/performance/regression audit, package and documentation                      | F11                                      |

## Releases

- **v0.1.0 foundation:** Phases 0-5 plus the evidence/scoring basics from Phase 7. A release audit subset of F11 is mandatory even for this first release. 50 validated rules, functional popup/panel and explainable results are required.
- **v0.2.0 productivity:** Phases 6-8 and expansion to at least 100 validated technologies. F04 corpus gates apply to every new rule. Repeat the relevant release audit.
- **v0.3.0 advanced:** Phases 9-10, numeric version handling improvements and comparison exports. Repeat import/export security and storage migration checks.
- **v1.0.0 stable:** All requirements and full Phase 11 evidence. Minimum 100 validated technologies, independently usable engine, history, exports, custom rules, comparison, themes, audited submission-ready package.

Evidence support is part of engine work from the start; Phase 7 improves calibration and detail rather than delaying explainability until after UI. Session report sharing in Phase 2 is orchestration support, not automatic durable history. Phase gates refer to completed behavior, not file count.

Owner sequencing decision (2026-11-04): F05 may use the current production registry to develop and validate actual collection → detection → report → UI behavior while F04's baseline metrics, held-out misses and research remain intact. F05 completion is **not** F04 completion and is not authorization to ship 29 IDs. No F06/F08/F09/F10 functionality is included in this exception.

F05 development implementation now connects collection to the production engine and UI; automated checks pass, but successful toolbar-granted production scanning, manual native panel UX, privacy review and all F04/release gates are still pending. See the F05 checkpoint in `IMPLEMENTATION_TICKETS.md` for exact automated versus manual scope.

Future CLI, cloud, API, teams and agency reporting need separate product/security decisions. Do not introduce backend infrastructure in anticipation of them.
