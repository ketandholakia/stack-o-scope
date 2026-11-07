# Contributing

Architecture A01–A08 is approved; F00 and F01 are complete. Read [the review record](docs/ARCHITECTURE_REVIEW.md) and [tickets](docs/IMPLEMENTATION_TICKETS.md) before feature work. [`packages/shared`](packages/shared/src/index.ts) is the authoritative contract package; `docs/contracts` is a deprecated compatibility path. Use the root scripts documented in [README](README.md).

Match changes to a ticket and release. Keep detection logic separate from browser collection and UI; preserve the dependency boundaries in ARCHITECTURE. A signature contribution must include provenance, specificity rationale and positive/absent/ambiguous/applicable-version fixtures. Do not submit real browsing captures, personal data, copied proprietary catalogs or raw page dumps.

Use feature branches after foundation. Conventional Commits are the proposed convention, with examples `feat: add bounded evidence collection`, `fix: deduplicate resource evidence`, and `docs: refine rule format`. There is no existing Git history to derive a prior convention from. Never overwrite or commit unrelated user changes.

A pull request should explain the problem/result, scope, changed areas, architecture impact, actual validation results, security/privacy effects, screenshots for UI, and known limitations. State which checks were not run and why. Use the [PR template](.github/pull_request_template.md). No new permission, network data flow or broader collector field without an explicit documented design change.

During implementation, use strict TypeScript, Zod boundary validation, ESLint and Prettier once configured. Run checks appropriate to the changed behavior and the phase gate. Do not claim tests pass before tools exist or because only scaffolding was added. Keep docs synchronized with real script names and behavior.

MIT is the proposed license; copyright holder/attribution remains pending. No license grant or distribution is authorized until it is resolved. See [security reporting](SECURITY.md) for vulnerabilities.
