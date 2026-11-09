# Dependency and license inventory

Generated 2026-11-10 by `node scripts/license-inventory.mjs` (production runtime closure of the root package and the four workspace packages; dev-only tooling excluded). Lockfile: `pnpm-lock.yaml`.

| Package   | Version | License    | Repository                                |
| --------- | ------- | ---------- | ----------------------------------------- |
| dexie     | 4.4.7   | Apache-2.0 | https://github.com/dexie/Dexie.js.git     |
| react     | 19.2.0  | MIT        | https://github.com/facebook/react.git     |
| react-dom | 19.2.0  | MIT        | https://github.com/facebook/react.git     |
| scheduler | 0.27.0  | MIT        | https://github.com/facebook/react.git     |
| zod       | 4.6.7   | MIT        | git+https://github.com/colinhacks/zod.git |

First-party workspace packages (`@stack-o-scope/*`) are excluded from the table; they are the product itself.

## Notes

- The only runtime dependency added since the Phase 0 foundation is `dexie` (F06, 2026-11-09). Everything else predates it.
- All licenses are permissive. **Apache-2.0 (dexie) requires license/notice attribution in any distributed package** — an owner action before any store submission (recorded in the F11 audit as a pending item alongside MIT ownership).
- Dependency review is part of the release review per `docs/SECURITY.md` ("Lockfile, review dependency changes, provenance records and license inventory").
