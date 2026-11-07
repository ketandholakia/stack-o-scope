# F05 owner handoff — production toolbar and native-panel verification

**Status:** instructions and local fixture verified; **all successful toolbar/native results below are pending owner observation**. This handoff is not a privacy audit or release approval. Do not use `chrome.scripting.executeScript`, a test injector, direct extension-tab popup, seeded reports, or a debug-port/worker-console scan in place of a genuine extension-toolbar invocation. No extension permissions or F04 signatures change.

Preparation checks in the accessible development environment: `rtk proxy node scripts/f05-manual-fixture.mjs` started successfully; HTTP GETs to the fixture and `/plain` returned 200 with the expected marker/no-marker HTML and `default-src 'none'` CSP. The fixture script SHA-256 after formatting is `d17450c0fa5e971e6f9906eb9a0e2cbe3098986479bcc981e2f0f82777d0c79f`. `rtk proxy pnpm check` passed (format/lint/boundaries/typechecks, **89 Vitest tests**, build and manifest validation), and Playwright with Chrome for Testing 156.0.8078.4 passed **4/4 automated E2E tests**. The **post-build** manifest/background hashes are those recorded below. These checks verify runnable inputs and the existing automated coverage only; **no owner toolbar action, successful production scan, native findings, or successful-scan privacy gate has been verified**.

## Exact build and fixture

- Unpacked extension directory: `D:\ketan\github\stack-o-scope\.output\chrome-mv3` (the directory containing `manifest.json`; **not** the repository root). It is the existing WXT Chrome MV3 production build, manifest version `0.1.0`, with `activeTab`, `storage`, `scripting`, `sidePanel`, and no host permissions. At preparation time, SHA-256 `.output/chrome-mv3/manifest.json` = `78a10fd2ec0b771382a4d26e0e8406a9644aecd456c60edd0b935f8886f5a192`; `.output/chrome-mv3/background.js` = `d591f55183b0df78ff385c8b24c4965da2f682028ce243b504c93700e175866f`. Chrome may assign a different extension ID on another profile; record the actual ID from `chrome://extensions`. **If either hash changes, stop and report the new hash before testing**. Git has no `HEAD`; the source workspace is untracked and these file hashes identify the tested build, not a commit.
- In a PowerShell terminal at `D:\ketan\github\stack-o-scope`, run `node .\scripts\f05-manual-fixture.mjs` (Node 20+). Keep this terminal open. It listens only on `127.0.0.1:43871`; stop it with Ctrl+C when finished. No npm install, network service, browser debugger, or agent session is required. If `EADDRINUSE` occurs, stop the other local listener on port 43871; do not scan an unknown listener.
- Fixture URL: **`http://127.0.0.1:43871/fixture/URL_PATH_PRIVATE_CANARY?private=URL_QUERY_PRIVATE_CANARY`**. Plain navigation target: `http://127.0.0.1:43871/plain`. The fixture is a _synthetic marker page_, not actual WordPress/Bootstrap/Fathom execution. Its CSP prevents external scripts/styles from loading, but the extension can observe their HTML attributes. Keep the canary-containing URL and any page screenshot private; sanitize before sharing.
- To check the build locally before opening Chrome, run in PowerShell:

  ```powershell
  Get-FileHash .\.output\chrome-mv3\manifest.json, .\.output\chrome-mv3\background.js -Algorithm SHA256 | Format-Table Path,Hash -Wrap
  ```

Expected from this fixture's **current production rules** (not a claim of real website technology): exactly three recognized findings if collection succeeds, each with `observed` status:

| Finding (category)             | Expected matched evidence in report                      | Expected version, confidence   |
| ------------------------------ | -------------------------------------------------------- | ------------------------------ |
| WordPress (`cms`)              | Metadata / `generator` = `wordpress`; source `meta`      | `6.7.1`; `60/100`, **medium**  |
| Fathom Analytics (`analytics`) | Scripts / `asset` = `fathom`; source `script-url`        | **unknown**; `55/100`, **low** |
| Bootstrap (`css`)              | Resources / `asset` = `bootstrap`; source `resource-url` | `5.3.8`; `50/100`, **low**     |

The page also presents a WordPress admin-bar marker and `wordpress_test_cookie`; their recognized _collector tokens_ need not appear in the **matched-evidence-only report** because this catalog matches WordPress through its metadata rule. Source availability should show **Headers unavailable** (no header permission), not claim headers collected. A source marked `unavailable` alone does **not** make the report partial; `partial` requires a source marked `failed` or `truncated`. If the fixture reports partial, record the actual failed/truncated source and diagnostics rather than inventing one. The three expected findings, versions and scores are predictions from the frozen production rules; a discrepancy is a test result, not permission to edit F04.

## Owner steps (ordinary local Chrome UI only)

1. Start the fixture server and verify its printed URL matches the URL above. Use a **fresh Chrome profile**; avoid any other extension with host access. In ordinary Chrome, open `chrome://extensions`, switch on **Developer mode**, click **Load unpacked**, and select the exact build directory above. Check that Stack-O-Scope is enabled, version `0.1.0`; record Chrome version (`chrome://version`), OS, extension ID and build hashes. Do not use a test extension or grant site access through a test-only permission path.
2. Pin Stack-O-Scope via Chrome's Extensions (puzzle-piece) menu. Visit the fixture URL in a normal HTTP tab. Confirm the address bar shows `127.0.0.1:43871` and the fixture page shows its privacy-test input. **Click the pinned extension toolbar icon on this tab**; the small popup must open from the Chrome toolbar. Record whether Chrome shows an access/permission prompt and how it resolves. A popup opened by typing `chrome-extension://.../popup.html` does not count.
3. In that toolbar popup, click **Scan this tab** once and wait for `REPORT READY` or `PARTIAL REPORT`. Record any failure/error text instead of substituting an injected scan. Record the visible `RUN` prefix, origin hostname, report status, three findings, versions, scores and source statuses. Capture a **toolbar-popup screenshot**, accurately labeled, without sharing the fixture URL/canary outside the private evidence set.
4. While the fixture tab is active, click **Open side panel** **inside the genuine toolbar popup**. Confirm Chrome opens its **native side panel**, not a `sidepanel.html` browser tab. Its read-only report must have the same `RUN` prefix, origin, status, three findings, versions, confidence/status, evidence, and source availability as the popup. Capture a screenshot of the **actual native panel** and label it as such. If Chrome closes the popup when the panel opens, reopen it from the toolbar for comparison; do not click Scan again just to compare.
5. In popup and native panel, expand **Matched evidence** for each finding; compare the safe tokens in the table, version signal on WordPress/Bootstrap, rule revisions, and `Headers unavailable`. Try searching `WordPress`, then `not-a-technology`; check result counts and empty-filter message. Clear search and choose `cms`, `analytics`, then `css` categories (one matching result each), then **All categories** (three). Try **Light**, **Dark**, and **System** appearance; note truncation, scroll and readability at popup width and the native panel's available width.
6. With the native panel open, check keyboard Tab/Shift+Tab order through Appearance, search, category, evidence summaries and any other interactive control; keyboard activation, visible focus outlines, focus after popup-to-panel transition, and screen-reader status announcements if available. Close the **native panel with Chrome's panel close button**, reopen through the extension's real popup, and confirm the report remains consistent without a new scan. Report anything unreachable or with missing focus.
7. **Before navigating**, inspect session storage using the safe summary snippet below and record its result (do not paste the full raw report or cookie). Then click the fixture's **Navigate to the plain page** link. The previously completed report must no longer appear as a current finding: verify popup/panel state is `NAVIGATED`/failed or an appropriately empty current-tab state, and that storage no longer contains a completed report for the old document. Do **not** call a result from a stale document current. Return to the fixture using the link and rescan through a **new toolbar invocation** if additional checks are needed; a navigation may revoke the prior `activeTab` grant.
8. For denial, use a **separate fresh profile** or a tab for which the extension has not received a toolbar grant. Capture the `ACCESS_REQUIRED` state only if reproducible without inadvertently granting it by invoking the toolbar; do not use denial as a substitute for steps 2–4. Record unsupported/failed/empty states if naturally observed. Do not deliberately alter permissions, code or collection to fabricate a partial or storage-failure state.

### Storage and privacy inspection after a successful scan

In the genuine popup, right-click an empty area and choose **Inspect** to open _that popup's_ DevTools. In its Console, run the following **read-only** summary. It does not trigger collection, write storage or print raw URL paths/cookie values. Run it **before** step 7 and, if possible, again after navigation. The console may need the usual DevTools paste confirmation. Keep raw storage private if diagnosing a failure.

```js
const f05 = await (async () => {
  const all = await chrome.storage.session.get(null);
  const session = all['scan-session-v1'];
  const completed = session?.jobs?.find((job) => job.state === 'completed');
  const report = completed?.report;
  const raw = JSON.stringify(all);
  const canaries = [
    'URL_PATH_PRIVATE_CANARY',
    'URL_QUERY_PRIVATE_CANARY',
    'COOKIE_PRIVATE_CANARY',
    'FORM_PRIVATE_CANARY',
    'PAGE_TEXT_PRIVATE_CANARY',
    'FATHOM_PRIVATE_CANARY',
  ];
  return {
    storageKeys: Object.keys(all),
    jobStates: session?.jobs?.map(({ state, code }) => ({ state, code })) ?? [],
    scanIdMatches: !!completed && completed.scanId === report?.snapshot?.scanId,
    runPrefix: completed?.scanId?.slice(0, 12),
    origin: report?.snapshot?.origin,
    status: report?.status,
    findings: report?.detections?.map(
      ({ technology, confidence, confidenceLevel, status, version }) => ({
        id: technology.id,
        confidence,
        confidenceLevel,
        status,
        version: version?.value ?? 'unknown',
      }),
    ),
    sources: report?.snapshot?.sources,
    matchedFeatures: report?.snapshot?.features?.map(({ source, key, value, version }) => ({
      source,
      key,
      value,
      version: version ?? 'unknown',
    })),
    canaryHits: canaries.filter((canary) => raw.includes(canary)),
    rawHtmlPresent: /<!doctype|<html|<body/i.test(raw),
  };
})();
console.log(f05);
```

Expected: one `completed` job with the same report/scan ID and origin `http://127.0.0.1:43871`, only the three **matched** safe evidence features, `canaryHits: []`, and `rawHtmlPresent: false`. Session jobs can include older failed entries if the same profile was reused; record them separately. If storage is unavailable or the UI shows a storage warning, mark retention **unverified**, not passed. Inspect `chrome.storage.local` separately for unexpected durable report data if privacy review requires it; the theme preference is stored in extension-page `localStorage`, not evidence history. Verify no canary is rendered in popup/panel (the deliberate fixture URL is visible in Chrome's address bar, not extension output). In Chrome DevTools Network, distinguish fixture page requests from **extension-initiated** requests: blocked stylesheet/script attempts, if any, are page-originated and do not prove extension transmission. Do not claim the privacy gate passed from this checklist alone; collected transient payload, messaging/logs, network initiators, retention, and export (not in F05) need their own full audit.

## Return the completed checklist and failures

For each item mark **passed / failed / unverified** and attach private, accurately labeled screenshots plus the safe storage summary: (1) build hash/browser/profile/extension ID; (2) real toolbar click/grant and successful pipeline; (3) popup report and native panel same run; (4) findings, evidence, confidence, versions and sources; (5) search/categories/theme; (6) navigation invalidation; (7) keyboard/focus/open-close; (8) denied/empty/error states observed; (9) retained/displayed/transmitted canaries and remaining privacy gaps. For a failure include exact step, page URL **origin only**, expected versus actual state, displayed error/code, run prefix, browser version, reproduction steps, and screenshot; do not share full canary URL, cookie/form values, raw HTML, or an unrestricted storage dump. Note that scripted unit/Playwright checks and old extension-tab preview screenshots **do not** satisfy these owner-native cells.

**Please return the completed checklist and any errors.** Until that evidence arrives, F05 native verification and the privacy/release gates remain open; F04 remains at 29/50 enabled IDs with its independent corpus and held-out gates intact.
