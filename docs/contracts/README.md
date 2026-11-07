# Contract compatibility path

The contract prototype has been promoted to [`packages/shared`](../../packages/shared/src/index.ts). `contracts.ts` is only a deprecated re-export shim; there is no second schema definition here. Contract tests are maintained as Vitest tests at `packages/shared/tests/contracts.test.ts`.

The promoted package owns the Zod schemas, inferred TypeScript types, pure engine and storage interfaces, registry validation, and the privileged-sender helper. This compatibility directory does not define or maintain schemas.

## Checks

From the repository root, with Node.js and the pinned pnpm workspace toolchain:

```powershell
rtk proxy pnpm install --frozen-lockfile
rtk proxy pnpm typecheck:shared
rtk proxy pnpm test
```

The compatibility package's `check` script delegates to the root package. The authoritative test runner is Vitest. F01 validation results are recorded in the root README and architecture review. The old isolated contract lockfile remains for historical reproducibility; install and validation use the root workspace lockfile.

## Limits

Schema validation is not sanitization, and the sender helper does not itself enforce browser document identity or call-site authorization. Literal token syntax cannot prove a string is public or safe. Runtime collector allowlists and reviewed normalizers must guarantee token provenance. Import readers still need byte/depth limits and recursive reserved-key rejection before registry ingestion. Document identity, scoring, execution budgets, collection, actual redaction, persistence, and exports remain unimplemented.

The contract uses a restricted numeric version grammar and a small protocol. Add history/custom-rule operation contracts during their feature phases, without untyped fallback messages. Update the shared package, tests, and data-model documentation together when a reviewed architecture decision changes.
