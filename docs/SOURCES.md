# Technical references

Consulted official documentation on 2026-11-04. These references establish platform constraints, not evidence that the planned extension works. Recheck APIs against pinned versions during implementation.

| Reference                                                                                                          | Design implication                                                                 |
| ------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------- |
| [WXT entrypoints](https://wxt.dev/guide/essentials/entrypoints)                                                    | Root shallow entrypoints; popup/sidepanel index.html conventions; unlisted scripts |
| [WXT scripting](https://wxt.dev/guide/essentials/scripting)                                                        | Controlled packaged-script injection; verify generated script path                 |
| [WXT content scripts](https://wxt.dev/guide/essentials/content-scripts)                                            | Context invalidation and bounded cleanup                                           |
| [Chrome activeTab](https://developer.chrome.com/docs/extensions/develop/concepts/activeTab)                        | Temporary action-initiated tab access, revoked across origins                      |
| [Chrome scripting](https://developer.chrome.com/docs/extensions/reference/api/scripting)                           | Scripting permission plus site access; packaged scripts and execution worlds       |
| [Chrome content scripts](https://developer.chrome.com/docs/extensions/develop/concepts/content-scripts)            | Isolated page globals and messaging boundaries                                     |
| [Chrome side panel](https://developer.chrome.com/docs/extensions/reference/api/sidePanel)                          | sidePanel permission and gesture-sensitive open flow                               |
| [Chrome worker lifecycle](https://developer.chrome.com/docs/extensions/develop/concepts/service-workers/lifecycle) | Persist recoverable state; globals are not durable                                 |
| [Chrome webRequest](https://developer.chrome.com/docs/extensions/reference/api/webRequest)                         | Header observation requires its own permission/access design                       |
| [Tailwind Vite installation](https://tailwindcss.com/docs/installation/using-vite)                                 | Tailwind 4 plugin integrated via WXT's Vite configuration                          |
| [Zod API](https://zod.dev/api)                                                                                     | Strict discriminated schemas and refinements in the contract prototype             |
| [Dexie design](https://dexie.org/docs/Tutorial/Design)                                                             | Versioned IndexedDB stores and transactions                                        |
| [Playwright Chrome extensions](https://playwright.dev/docs/chrome-extensions)                                      | Persistent Chromium profile and extension harness constraints                      |

Interpretations such as opting out of header collection, opt-in history, feature tokenization, and confidence family caps are Stack-O-Scope design proposals, not requirements imposed by these libraries.
