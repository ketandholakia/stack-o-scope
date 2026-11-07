# Product requirements

Status: draft for architecture review. Product version target: v0.1.0. Date: 2026-11-04.

## Purpose and audience

Stack-O-Scope helps developers inspect the observable stack of a website. SEO professionals and agencies are secondary audiences. Its differentiator is accurate, explainable evidence rather than the largest possible list of guesses.

A report answers: which frontend, CMS/backend, infrastructure, analytics, and commerce technologies are visible; whether a version is observable; and which signatures support each conclusion. Browser observations cannot reveal every server technology or prove that a service is actively used.

## Requirements

| ID  | Requirement                                                  | Acceptance                                                                                          |
| --- | ------------------------------------------------------------ | --------------------------------------------------------------------------------------------------- |
| P01 | User-initiated scan of the active HTTP(S) top-level document | No passive scans or site requests; restricted URLs return an actionable state                       |
| P02 | Independent matching engine                                  | Same normalized fixture and rules produce byte-equivalent findings, apart from supplied metadata    |
| P03 | Evidence and confidence per finding                          | Rule ID, sanitized signal, timestamp, score, classification, and uncertainty are inspectable        |
| P04 | Initial 50 validated technologies                            | Every enabled rule passes positive, absent, ambiguous, and applicable version fixtures              |
| P05 | Popup summary                                                | Origin, status, count, category summary, findings, rescan, detail action                            |
| P06 | Detailed side panel                                          | Inventory, search, category filters, evidence, versions, scan metadata, theme control               |
| P07 | Optional local history, v0.2                                 | Opt-in persistence; search/group by hostname; deletion and retention controls                       |
| P08 | Exports, v0.2                                                | Safe JSON, CSV, Markdown output; complete means the sanitized report contract, never raw page data  |
| P09 | Custom rules, v0.3                                           | Strict, declarative, size-limited import; preview and explicit activation; fixture testing          |
| P10 | Comparison, v0.3                                             | Compare two stored reports; shared, added, removed, changed versions and visibility gaps            |
| P11 | Privacy                                                      | No runtime network transmission, registration, telemetry, or complete HTML storage                  |
| P12 | Recoverable failures                                         | Scan remains viewable when storage fails; interrupted or stale scans cannot replace current results |

## Main journeys

1. The user clicks the extension action on a supported page. The popup requests a scan using that temporary access. It shows progress, then actual findings or a truthful empty state.
2. The user opens the detailed report from a direct button gesture. The side panel reads the same scan, supports filters and evidence expansion, and never changes the meaning of uncertainty.
3. After switching sites without granting access, the panel explains that the user must click the extension action on the new page. A panel button does not create fresh site access.
4. In v0.2 the user enables history, inspects saved scans, exports, deletes records, or changes retention. Exports preview their scope.
5. In v0.3 the user imports a rule file into an inactive staging area, sees validation/conflict errors, tests a sanitized fixture, then activates selected rules.

## UI contract

Navigation: Overview, Technologies, Evidence; History in v0.2; Compare and Custom Rules in v0.3; Settings. Unreleased sections must be omitted or explicitly described as unavailable, never populated with sample detections.

Required states: idle, loading, scanning, completed with findings, completed empty, partial, unsupported URL, restricted browser page, access required, navigation invalidated, failed, interrupted, and storage unavailable. A missing optional source such as headers is a capability limitation, not an error; truncated or failed enabled sources make the scan partial.

Use teal accents, navy/dark and neutral/light themes, system fonts, locally bundled icons, subtle card borders, and accessible custom React components. Target a 380px popup, a resizable 320px+ panel, keyboard access, visible focus, labelled controls, non-color confidence labels, and reduced motion. Announce progress through a polite live region. No externally hosted fonts or logos.

## Release scope

v0.1.0: P01-P06, P11-P12. Temporary report state is needed to share popup/panel results; durable history is not enabled. Cookie names and curated global probes may improve evidence; inaccessible sources remain explicit. HTTP response headers are unavailable with the initial permission set.

v0.2.0: P07-P08 and a 100+ validated catalog. v0.3.0: P09-P10 and improved version extraction. v1.0.0: all requirements, full security/privacy review, performance evidence, documentation, and a reviewed Chrome Web Store submission package. Submission and publication are separate authorized actions.

Not in MVP: CLI, web dashboard, API, accounts, paid plans, cloud syncing, Laravel application backend, PostgreSQL, bulk crawling, remote catalog execution, DNS lookup, HttpOnly cookie inspection, iframe traversal, or network header interception.

## Success and constraints

Release accuracy targets are proposed in [TESTING](TESTING.md); publish measured corpus results, not probabilistic interpretations of scores. An unknown version is preferable to an invented version. A missing finding is not proof of absence. 31-48 working days from the original proposal remains a planning range, not a delivery commitment.

No feature implementation begins until the architecture review is recorded. No phase passes merely because its scaffold exists. A release requires working artifacts and the checks assigned in the roadmap.
