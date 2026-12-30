# Proposal: passive HTTP response-header collection (option 1)

Status: **draft for owner decision. No code, manifest, permission, or privacy-declaration change has been made.** This is the "separate future design" that architecture decision A05 requires before any header access. Approval of this proposal does not approve implementation; a second owner sign-off is needed after the permission and privacy diffs below are reviewed.

## Why

Ten original F04 targets are not enabled because their only observable evidence is in HTTP response headers or in hosting infrastructure: backend frameworks (Laravel, Symfony, Django, Ruby on Rails, ASP.NET, Express) and hosting/CDN entries (Cloudflare, Vercel, Netlify, Amazon CloudFront). Examples of the header tokens that would be needed (to be verified against primary sources before any rule is written):

- `X-Powered-By` (for example PHP or Express),
- `X-AspNet-Version` or `X-Powered-By: ASP.NET`,
- `Server` (for example `cloudflare`, `Vercel`, `Netlify`),
- `Via` or `X-Amz-Cf-Id` (CloudFront).

Cookie-name evidence (for example a framework session cookie name) is already allowed under the current privacy contract, but it is not sufficient for every target and is not a substitute for headers.

## Current constraints this would change

| Constraint | Source | Effect of option 1 |
| --- | --- | --- |
| No host permissions | `wxt.config.ts` permissions are `activeTab`, `storage`, `scripting`, `sidePanel`; `docs/PRIVACY_DECLARATION.md` says "there are no host permissions" | Must change. Header observation needs a `webRequest` permission plus host access for the scanned origin. |
| No network requests | `docs/PRIVACY_DECLARATION.md`; CSP `connect-src 'none'` | Stays unchanged. The design must observe the browser's own responses, not fetch pages itself. |
| A05: headers explicitly unavailable | `docs/ARCHITECTURE_REVIEW.md` | Must be superseded by an owner-approved decision. |
| Collect only sanitized tokens | `AGENTS.md`, `docs/DETECTION_RULES.md` | Stays unchanged. Only an allowlist of header names and recognized value tokens may be retained. No header value, cookie value, or URL path or query string may be persisted. |

## Proposed design

1. **Passive observation only.** Add the `webRequest` permission and use `chrome.webRequest.onHeadersReceived`, filtered to the scanned tab and its main-frame document response. Do not use `fetch` from the extension (that would violate the no-network-request rule).
2. **Recommended host scope: scan-time optional host grant.** Declare `optional_host_permissions` (not install-time host access). At scan time, after the user invokes the scan, request the single scanned origin with `chrome.permissions.request`. Register the `webRequest` listener **only after** the grant is confirmed, scoped to that origin, and remove it when the scan completes, fails, is interrupted, or navigates. Spike evidence (2026-12-07, Chrome for Testing 156): a listener registered before the grant received nothing; one registered after the grant received the main-frame `X-Powered-By` header.
   - The `activeTab` option remains **unverified**. Scripted and CDP simulation could not produce a real toolbar grant, so it needs a manual check before it can be ruled in or out.
   - A broad install-time `<all_urls>` host permission is the least acceptable option and would need a strong justification in the store listing. The spike control showed it works, but it is a permanent collection capability rather than per-scan.
3. **Header allowlist.** Only the named headers above (and any further ones verified against primary sources) are read. Values are matched against fixed token vocabularies in the collector. Unmatched values are discarded in memory.
4. **Lifecycle.** Observation is limited to the single scan job and is removed when the scan completes, fails, is interrupted, or the tab navigates.
5. **Engine.** New evidence kind (for example `header`) in the sanitized collector output. The pure engine treats header evidence like other sanitized features; it adds no collection access. Existing confidence caps and deduplication rules in `docs/DETECTION_RULES.md` apply.

## Permission and privacy diffs (to be produced only after approval)

- `wxt.config.ts`: add `webRequest` and the chosen host scope. The manifest validator (`scripts/validate-manifest.mjs`) must be updated so it fails on any broader host scope than approved.
- `docs/PRIVACY_DECLARATION.md`: state the new permission, the header-name allowlist, that no header value is stored, and that the extension still makes no network requests.
- `docs/PRIVACY_DATA_FLOW_AUDIT.md`: add the header path to the data-flow inventory.
- `docs/ARCHITECTURE_REVIEW.md`: supersede A05 for the approved scope only.
- Store listing and permission justification: needs owner review before any submission.

## Risks and open questions

- **Store review.** `webRequest` with host access is a materially broader permission set than the current one. It may draw extra review and user-facing warnings.
- **Coverage.** Headers can be stripped or set by CDNs and proxies, so absence is not evidence of absence. Detections need the same non-absence caveats as existing rules.
- **Imitation.** Any header can be spoofed by a site owner. Rules must use the existing confidence caps and must not be presented as proof.
- **Accuracy gate.** Adding rules does not automatically satisfy the 50-ID and 4,500-label independent-corpus gates. Those gates stay open until an independent corpus includes header-based samples.
- **Chrome behavior.** Whether MV3 `webRequest` can observe the scanned document under `activeTab` is not verified. A Chrome for Testing spike is required before the permission set is final.

## Recommended next steps (no implementation yet)

1. Owner decision on this proposal, and on the preferred host-scope option.
2. Spike in Chrome for Testing 156: confirm `webRequest` observation under each candidate host scope, and confirm that header values can be read without `extraHeaders` for the named headers.
3. Verify each candidate header token against a primary source and record it in `docs/F04_RESEARCH_LEDGER.md`.
4. Only after 1–3: produce the permission and privacy diffs above for a second owner sign-off.

## Header-token verification (2026-12-07, web search only; not yet in the research ledger)

| Token | Status | Source found |
| --- | --- | --- |
| Express `X-Powered-By` | Default on; disable with `app.disable`. Official guidance calls it a minor deterrent, not a defence. | [Express security best practices](https://expressjs.com/ko/advanced/best-practice-security) |
| ASP.NET `X-AspNet-Version` | Default true; `enableVersionHeader="false"` removes it. Microsoft's API docs confirm the default. | [HttpRuntimeSection.EnableVersionHeader](https://learn.microsoft.com/en-us/dotnet/api/system.web.configuration.httpruntimesection.enableversionheader?view=net-6.0) |
| PHP `X-Powered-By` | Default on via `expose_php`; can be turned off in php.ini. Only secondary sources found for the directive itself. | [PHP security hiding page](https://www.php.net/manual/it/security.hiding.php) (plus secondary sources) |
| Cloudflare `server: cloudflare` | **Partially verified.** The value appears only as a blog example. Cloudflare says the `server` header is protected from modification. | [Cloudflare header format](https://developers.cloudflare.com/rules/transform/response-header-modification/reference/header-format/) |
| Vercel `x-vercel-id` | **Partially verified.** Listed in Vercel's request-headers docs, but a third-party source calls it unofficial. | [Vercel request headers](https://vercel.com/docs/headers/request-headers) |
| Vercel `server: Vercel` | **Unverified.** No documentation found. | — |
| Netlify `server: Netlify` | **Unverified.** Netlify's docs list `Server` as a header that cannot be set, but do not say what value it carries. | [Netlify headers](https://docs.netlify.com/manage/routing/headers/) |
| CloudFront `X-Amz-Cf-Id` | **Verified as a response header** by AWS troubleshooting guidance. | [AWS troubleshooting article](https://aws.amazon.com/developer/application-security-performance/articles/troubleshooting) |
| CloudFront `Via` | **Unverified** as a response header. | — |

Consequences for the design:
- Every framework header is removable by the site owner, so absence is never evidence of absence. This is consistent with the proposal's existing caveats, but the detection rules need to say so explicitly.
- Two of the four hosting tokens (`server: Vercel`, `Via`) have no verified source, so they must not be used in any rule until verified.
- Cookie-name evidence (already allowed) may cover some backend frameworks, so header work should be scoped to the ones that need it.

## Spike result: `activeTab` grant (2026-12-07, Chrome for Testing 156.0.8078.4)

Throwaway extension outside the repository (`webRequest`, `activeTab`, `storage` only; `onHeadersReceived` on `<all_urls>`, `responseHeaders`); local server on `127.0.0.1` returning `X-Powered-By: Express`.

| Run | Manifest | Observed main-frame responses |
| --- | --- | --- |
| A: no grant | `webRequest`, `activeTab`, `storage` | none |
| Control | same plus `host_permissions: <all_urls>` | `x-powered-by: Express` seen |
| B: grant attempt | `webRequest`, `activeTab`, `storage` | none; grant attempt failed |

- Without host access, `webRequest` delivers no events for the page. Option "activeTab grant" does not work as a standalone permission for this observation, which is the outcome the proposal was designed to test.
- The toolbar-style `activeTab` grant could **not** be simulated: CDP `Extensions.triggerAction` returned `Method not allowed`. Run B therefore does not show what happens after a real user gesture. Verifying that requires a manual toolbar click, as in the earlier F05 toolbar verification.
- Conclusion so far: the `activeTab` option is **unverified** and may not be viable. Host access for observation would need a scan-time grant or a broader host permission, which is the second and third options in this proposal.

## Spike result: scan-time host grant (2026-12-07, Chrome for Testing 156.0.8078.4)

Throwaway extension (`webRequest`, `storage`; `optional_host_permissions: <all_urls>`; popup page). The popup called `chrome.permissions.request({ origins: ['http://127.0.0.1/*'] })` through CDP with a synthetic user gesture.

| Step | Result |
| --- | --- |
| A: before any host request | no headers observed |
| `permissions.request` | `granted=false` (the browser's permission prompt was not accepted) |
| `permissions.contains` afterwards | `false` |
| B: reload after the request | no headers observed |

- The grant was **not** given, so this run does not test whether webRequest delivers headers after a scan-time grant. The result only shows that a scripted request does not satisfy the browser's prompt.
- Accepting the prompt is a user action. It must be done by the user in the browser, not by the assistant, so a real test needs a manual run.
- Conclusion: the scan-time option is **unverified**. Its outcome must be confirmed manually before any permission design is chosen.

### Manual run (2026-12-07): user clicked Allow

The user accepted the real host-permission prompt for `http://127.0.0.1/*` in the visible spike browser. Result: `granted=true` and `permissions.contains: true`. After the page was reloaded, **no main-frame responses were observed** by the `webRequest` listener, although the control run with install-time `<all_urls>` observed `X-Powered-By: Express`.

- Not yet explained. Possible causes: the reload was not a new network request for the granted origin; the listener did not pick up the runtime grant; or the storage write was not read in time. Only a fresh navigation after the grant, with more logging in the listener, can separate these.
- Conclusion: the scan-time grant is **granted but not shown to deliver headers** in this run. The option is not yet viable and not ruled out.

### Manual run 2 (2026-12-07): fresh navigation after Allow

The user clicked Allow again. Result: `granted=true`, `permissions.contains: true`, and `permissions.onAdded` fired for `http://127.0.0.1/*`. A new page opened at a fresh URL after the grant produced **no `onHeadersReceived` event at all**, not even a non-matching one. The listener was registered at service-worker start, with an `<all_urls>` filter, before the runtime grant.

- Most likely cause: an already-registered `webRequest` listener does not pick up a host granted at runtime. A test that registers the listener after the grant, or reloads the extension after the grant, would separate this from other causes. That test needs a further user Allow click.
- Conclusion: the scan-time option is **not shown to deliver headers** in this environment. It is not ruled out, and the listener-registration question is the next thing to test.

### Manual run 3 (2026-12-07): listener registered after Allow

The user clicked Allow. The `webRequest` listener was registered inside the `permissions.onAdded` handler, after the grant. A fresh navigation to `127.0.0.1` then produced `onHeadersReceived` for the main frame with `X-Powered-By: Express`, and for the favicon request.

- **Confirmed:** a listener registered after a scan-time host grant receives main-frame response headers. The failure in runs 1–2 was caused by registration before the grant.
- **Caveats:** registration here happened in the same worker lifetime as the grant. A worker restart needs the `permissions.contains` check at startup, which is in the spike but untested. Only one origin and one page were tested. The grant prompt needed a human click, so this cannot be automated in CI.
- **Design implication:** the header listener must be added at scan time, scoped to the granted origin, and removed when the scan ends. Keeping it registered globally would collect headers from pages that were never scanned.
- Still open: the `activeTab` leg (see above), worker-restart behaviour, and the second-order permission and privacy reviews.

## Gates

- Owner approval of this proposal: **approved by the project owner (2026-12-07), as a design direction only.** Host-scope preference: `activeTab` grant chosen for the spike. Implementation, the permission diff and the privacy diff still need a second sign-off.
- Chrome for Testing spike: **run; `activeTab` leg unverified (see result above); control confirms the listener works under host access.**
- Primary-source verification of header tokens: **not run**
- Permission, privacy, and store-listing review: **pending**
