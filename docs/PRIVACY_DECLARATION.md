# Chrome Web Store privacy declaration — DRAFT (pending owner review; not submitted)

Status: draft, 2026-11-10. Every statement below describes **implemented behavior** verified by the privacy data-flow audit (`PRIVACY_DATA_FLOW_AUDIT.md`) and automated tests. Do not submit this declaration without owner review and a completed release audit.

## Single purpose

Stack-O-Scope inspects the page in the tab a user explicitly scans and explains which website technologies are observable in it, with matched evidence and confidence. It performs no other function.

## Data collection and transmission

- **The extension makes no network requests.** No fetch/XHR/WebSocket/beacon calls exist in source or the shipped bundle; the content security policy blocks extension-page connections (`connect-src 'none'`); there are no host permissions and no external messaging endpoints.
- **Nothing leaves the device.** All data shown or saved stays local.

## Data the extension reads (only on an explicit user scan of the active tab)

- Sanitized technology signals from the top frame of the scanned page: fixed token vocabulary for recognized asset filenames, generator metadata, marker attributes/classes, cookie **names** (never values), and presence of a fixed allowlist of JavaScript global descriptors (values never read).
- The page's origin (scheme, hostname, port) — never paths, query strings, fragments, or credentials.

## Data the extension stores

- **Session storage (memory, cleared on browser exit, never synced):** up to five recent scan jobs with validated reports — used to show results and recover interrupted scans. Present regardless of settings because it powers the visible report.
- **IndexedDB history (off by default):** when the user enables "Save scan reports", validated reports (origin + matched sanitized evidence) are stored locally with a 30-day/500-scan retention policy. Incognito tabs are never saved. Clearing history removes scan-owned rows; "Reset all data" removes everything.
- **Chrome storage local:** a small settings record (theme, history on/off, retention bounds). The UI theme preference lives in the extension page's localStorage.
- **No cookies are set, read for value, or transmitted. No analytics, telemetry, logging, or account systems exist.**

## Data sharing

None. There is no server, no third-party code with network capability, and no export path other than files the user explicitly downloads to their own device.

## User controls

Scan only on explicit click; delete single saved scans; clear history (keeps settings); reset all data; disable and delete custom rules; export their own data locally.

## Certifications

- No data sold to third parties.
- No data used for unrelated purposes, creditworthiness, or lending.
- Data used only for the single purpose above, on the device.
