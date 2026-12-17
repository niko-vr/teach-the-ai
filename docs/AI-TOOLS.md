# AI tools, models and APIs used

This file lists what the project actually uses. Nothing here is guessed.

## 1. Runtime model (inside the app)

| Item | Value |
| --- | --- |
| Model used for the 15 Dec 2026 live runs and replay recording | **Cloudflare Workers AI `@cf/meta/llama-3.3-70b-instruct-fp8-fast`** |
| Adapter chain (in order) | 1. **bansos** (OpenAI-compatible, `LLM_BASE_URL`, `LLM_MODEL`, `LLM_API_KEY`, 8 s timeout). 2. **Cloudflare Workers AI** (`AI` binding in `wrangler.jsonc`; or REST with `CLOUDFLARE_AI_BASE_URL`, `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_AI_MODEL` from env). 3. **replay demo** (recorded real answers, always available offline, marked `demoMode`). |
| Adapter code | `createBansosAdapter()`, `createWorkersAiAdapter()` and `createReplayAdapter()` in `worker.js`. `resolveAdapters(env)` returns them in that fixed order. Missing env variables make an adapter unavailable and the chain falls through to the next one. No key or endpoint is stored in code. |
| Real provider used in the 15 Dec 2026 live run records | Cloudflare Workers AI `@cf/meta/llama-3.3-70b-instruct-fp8-fast`. `LLM_API_KEY` for bansos was not set in this workspace, so bansos reported itself unavailable. |
| Real provider used on the live site | The live site is https://teach.freebuff.site. It has no provider keys set, so it serves the recorded replay demo and marks it with the demo badge. |
| Provider attempts observed on 15 Dec 2026 | `@cf/meta/llama-3.1-8b-instruct` -> HTTP 410 (deprecated 30 May 2026). `@cf/deepseek-ai/deepseek-v4.1-flash-1017` -> HTTP 403 (not available on the Workers Free plan). `@cf/google/gemma-4-26b-a4b-it` and `@cf/qwen/qwen3.8-27b` returned reasoning tokens with empty `content` at the tested token cap. `@cf/meta/llama-3.3-70b-instruct-fp8-fast` answered cleanly and was used. |
| Replay demo data | `REPLAY_SESSION` in `worker.js`, recorded from real Cloudflare Workers AI answers on 15 Dec 2026 (English and Russian photosynthesis sessions). The page's "Watch example" embeds the same recorded sessions. |
| System prompts | `PIP_SYSTEM` (one naive question per turn) and `GAPS_SYSTEM` (strict JSON gap map with fixed 0–10 score bands and worked examples) in `worker.js`. `validateGapMap()` recomputes the score from the model's own item verdicts and corrects a contradicting score. |
| Requests per turn | One POST to `/api/turn` from the browser; the Worker makes one adapter call. If both real adapters are unavailable or fail, the Worker returns the recorded replay answer with `demoMode: true`. |
| Provider-specific code | Only inside the adapter functions in `worker.js`. |

To use a real provider, set the variables in Freebuff Sites -> Secrets (or local `.dev.vars`, which is gitignored). No code change is needed. Missing variables make that adapter unavailable; the replay demo remains available as the last resort.

## 2. Coding agent

| Item | Value |
| --- | --- |
| Coding agent | Freebuff coding agent ("Buffy"), running in a cloud workspace. |
| Agent model | The model name is not exposed to this workspace, so it cannot be stated here. The agent wrote the code, prompts, docs and tests. |
| Code copied from other projects | None. All code in this repository was written in this session. |

## 3. Images, icons, fonts, voice

| Item | Value |
| --- | --- |
| Generated images | None. |
| Pip illustration and status icons | Hand-written inline SVG in `public/index.html`. No icon library, no external image request. |
| Favicon | Inline `data:` SVG in the page `<head>`. |
| Fonts | System font stack only (`ui-sans-serif`, `system-ui`, `Segoe UI`, …). No web font, no CDN. |
| Voice input | The browser Web Speech API (`SpeechRecognition` / `webkitSpeechRecognition`). Recognition is done by the browser and its speech service, not by this app; audio is not sent to our Worker and is not stored. The mic button hides when the API is unavailable, and typing always works. |
| Text generation in docs | Written by the coding agent. No other AI tool was used for the README or this file. |

## 4. Runtime platforms and services

| Item | Value |
| --- | --- |
| Hosting | Cloudflare Workers + Workers Static Assets, deployed through Freebuff Sites. Live site: https://teach.freebuff.site. |
| Local dev | `wrangler dev` (Wrangler 4.x, run with `npx`; not a dependency of the app). |
| Offline replay demo | `npm run demo` (`node demo/server.mjs`) serves the page and `/api/turn` with recorded real model answers. No network calls, no keys. |
| Database / storage | None. No D1, no R2, no KV, no cookies, no localStorage. The transcript lives in page memory only. |
| Analytics / trackers | None in the app. Edge note: the production Cloudflare edge injects a Cloudflare Web Analytics beacon script (`static.cloudflareinsights.com`) into browser responses; the page CSP (`script-src 'unsafe-inline'`) blocks it before it loads, so no analytics code runs and one CSP console error appears. The repository contains no analytics code. |
| Outbound requests from the page | Only `POST /api/turn` to the same origin. |

## 5. Libraries and licences

| Library | Version | Licence | Use |
| --- | --- | --- | --- |
| None bundled | — | — | The app has no runtime dependencies. `package.json` has no `dependencies` or `devDependencies`. |

Tooling used to develop and check the repo, not shipped to users:

| Tool | Licence | Use |
| --- | --- | --- |
| Wrangler (via `npx`) | MIT / Apache-2.0 | Local Worker dev server and deploy config. |
| Node.js | MIT | Running `tests/validate.test.mjs`, `tests/adapters.test.mjs` and the offline demo server. |
| Playwright (in the Freebuff browser preview) | Apache-2.0 | Clicking through the deployed live site during acceptance runs. |

The Web Speech API, Cloudflare Workers, Cloudflare Workers AI and the browser itself are platform features, not bundled libraries. Their terms belong to their vendors.
