# Научи ИИ / Teach the AI

Teach the AI is a learning app for school students: the student explains a school topic in their own words to Pip, a curious AI classmate who only asks short questions, and then gets a map of what they explained correctly, what they skipped and what they got wrong. Pip never gives the answer, so the student has to find it and explain again.

It is for students who study on their own, and for teachers who want to see which ideas did not land before a test. A student can copy the gap map as plain text for a teacher to read. Built for Ryze Hacks 2026, track **AI in Education**.

**Live site: [https://teach.freebuff.site](https://teach.freebuff.site)** — no sign-up, account or API key.

**Judge FAQ:** [docs/devpost/judge-faq.md](docs/devpost/judge-faq.md) — short answers on replay, scoring, privacy, offline use and next steps.

![Gap map for a Photosynthesis session: Correct items quote the student's words, and a Demo mode badge is visible](docs/devpost/shots/04-gaps.png)

The live site currently plays the recorded replay demo. See [What the live site runs](#what-the-live-site-runs).

## How it works

### The lesson loop

1. The student picks a topic (or a suggestion) and a school level: primary, middle or high school.
2. The student explains the topic in their own words. Typing is the main way; where the browser supports the Web Speech API, a microphone button is also shown.
3. Pip asks one short, naive question per turn. Four turns are the default; `PIP_TURNS` allows 3 to 5. Pip never answers, corrects, defines or gives an example, and it stays on the topic. Instructions inside student text are treated as untrusted data.
4. After the last answer the gap map opens. The student can then use **Explain again** (same topic, new session), **New topic**, or **Copy gap map** (plain text). **Watch example** on the start screen plays a recorded session inside the page.

### The gap map

The gap map lists 5 to 8 key ideas of the topic. Each item is marked **Correct**, **Missing** or **Wrong**, with an icon and a word, so colour is never the only signal. Correct and Wrong items show a quote from the student's own words. Missing and Wrong items show a nudge question and a search keyword, not the answer.

It also shows a 0–10 **Explanation check** with a one-line reason. The page calls it a rough guide from the student's words, not a school grade, and says it can be wrong. Fixed score bands set a reference score, and the Worker recomputes the score from the final item verdicts and replaces a contradicting score.

The Worker checks the gap map before it reaches the page: it validates the schema, drops items whose quote is not in the student's text, replaces a nudge that gives the answer, retries one bad JSON reply, and the page checks the payload again. The Worker does not check Pip's questions; `tests/noleak.test.mjs` checks them for leak phrases, a question mark and a 25-word limit.

### The model adapter

`worker.js` tries three adapters in a fixed order. Missing variables make an adapter unavailable, and the chain falls through to the next one:

1. `bansos` — an OpenAI-compatible endpoint, configured from env only: `LLM_BASE_URL`, `LLM_MODEL`, `LLM_API_KEY`, optional `LLM_TIMEOUT_MS`.
2. `cloudflare-workers-ai` — the `AI` binding in `wrangler.jsonc`, or the REST env variables `CLOUDFLARE_AI_BASE_URL`, `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_AI_MODEL`. The model used in the recorded runs is `@cf/meta/llama-3.3-70b-instruct-fp8-fast`.
3. `replay` — recorded real answers in `REPLAY_SESSION`; it is always available and sets `demoMode: true`.

No key or endpoint is stored in code. The app is one Cloudflare Worker (`worker.js`) and one HTML page (`public/index.html`) with inline CSS and JavaScript, deployed through Freebuff Sites. There is no framework, no build step and no runtime dependencies. The browser keeps the transcript and sends it on each turn (`POST /api/turn`). The Worker stores nothing, sets no cookie and logs no student text. Medical, legal and personal-advice topics are redirected before any model call.

### What the live site runs

The deployed site has no provider keys or bindings set, so `POST /api/turn` falls through to the `replay` adapter. The replay plays recorded answers from real sessions on 15 Dec 2026: two Photosynthesis sessions at Middle level, one in English and one in Russian (Cyrillic text in the topic or answers selects the Russian session). The model that produced the recordings was Cloudflare Workers AI `@cf/meta/llama-3.3-70b-instruct-fp8-fast`.

This means three things for a visitor:

- The questions and the gap map are fixed recordings, not generated live. They do not change with your topic; the map is the recorded one (a 6/10 Explanation check in English and in Russian). Pick **Photosynthesis** with **Middle** to see the session the recording matches.
- The page shows a **Demo mode — recorded answers** badge from the first question through the gap map, so recorded answers are never shown as a live model.
- No external model call is made, so the site works with no key, no sign-up and no setup.

The live-model path is in the code and the adapter chain has tests. The real model was tested on 15 Dec 2026 (see [docs/TEST-RUNS.md](docs/TEST-RUNS.md)); it is not active on the live site until keys are set.

## If the live demo is down

1. **Video:** the demo video is in this repository: [`docs/video/ryze-demo.mp4`](docs/video/ryze-demo.mp4) (1:59, 1440×900, no voice, no added captions). It is a browser capture of the live site playing the recorded replay session on the current design. See [`docs/video/README.md`](docs/video/README.md) for the flow, timeline and verification.
2. **Use the five screenshots in this order** and say this is a screenshot walkthrough of the same build, not a live capture:
   - `docs/devpost/shots/01-topic.png` — start screen: Photosynthesis and Middle selected, Start explaining and Watch example.
   - `docs/devpost/shots/02-question.png` — explanation sent, Pip asks “What are chloroplasts?”, demo-mode badge visible.
   - `docs/devpost/shots/03-answer.png` — answer typed in the box, ready to send.
   - `docs/devpost/shots/04-gaps.png` — top of the gap map: Correct items with the student's own quotes.
   - `docs/devpost/shots/05-score.png` — bottom of the gap map: Soil contribution Wrong (quote, nudge, search), Explanation check 6/10, summary and actions.

   The same five images are the gallery in `docs/devpost/shots/`.
3. **Run the offline replay locally with one command** from the repository root:

   ```bash
   npm run demo
   ```

   It needs Node.js 20 or newer. Do not run `npm install`; the project has no dependencies. Open `http://127.0.0.1:8787`. The viewer sees the same app playing the recorded Photosynthesis / Middle session: Pip asks four questions, then the gap map shows 6 Correct, 1 Wrong (Soil contribution) and 6/10, with the “Demo mode — recorded answers” badge. It needs no `LLM_*` environment variables and makes no network calls: with no keys set, the Worker uses its built-in replay session.

**Links:** [live demo](https://teach.freebuff.site) · [source code on GitHub](https://github.com/niko-vr/teach-the-ai).

## Run it locally and run the tests

Node.js is required (CI uses Node 20). There are no dependencies to install: `package.json` has no `dependencies` or `devDependencies`.

```bash
npm run demo   # offline replay demo at http://127.0.0.1:8787; no network, no keys
npm test       # runs tests/validate.test.mjs, tests/adapters.test.mjs and tests/replay.test.mjs
```

`npm run demo` starts `demo/server.mjs`, serves `public/index.html` and answers `POST /api/turn` from the recorded replay. To run the no-leak replay check end to end:

```bash
PORT=8792 node demo/server.mjs                          # terminal 1
BASE=http://127.0.0.1:8792 node tests/noleak.test.mjs   # terminal 2
```

To run the Worker with a live provider, copy `.dev.vars.example` to `.dev.vars` (it is gitignored), fill the provider variables, and run `npx wrangler dev`. Wrangler is not an app dependency.

### CI status

[![CI](https://github.com/niko-vr/teach-the-ai/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/niko-vr/teach-the-ai/actions/workflows/ci.yml)

CI runs on every pull request and on `main`: `npm ci`, `npm test`, the offline replay check, a typecheck step when configured, and a build check (`node --check worker.js` plus staging in `dist/`).

## What we learned and what comes next

In 10 scripted sessions on 15 Dec 2026 (40 Pip questions and 10 gap maps) with the real Cloudflare Workers AI model, Pip never gave an answer. Every question ended with a question mark and stayed under 25 words. Pip kept asking questions when the student said "just tell me the answer" or tried a prompt injection, and it answered in Russian when the student wrote Russian. All 10 gap maps passed Worker validation with 0 items dropped. The full table is in [docs/TEST-RUNS.md](docs/TEST-RUNS.md).

The same runs showed the weak spot: the model sometimes marks a roughly correct statement as **Wrong**, and one 5/10 check looked low for a map with 4 Correct items. Fixed score bands and a score post-pass removed contradictions and produced sensible scores for the 10 runs, but the item statuses still need tuning. No teacher or student has used the app in a real class yet, and the project makes no claim that it improves grades.

Next steps, in order:

1. Set live provider keys in the host secrets, redeploy, and re-run the 10 checks against the live site to measure the live-model path there.
2. Put the app in front of one teacher with one class and one topic, and ask whether the gap map matches what the teacher sees in class.
3. Tune the gap-map status rules to reduce false "Wrong" marks.
4. Only after that, consider a class view with gap maps side by side. That is not built; it would need a database and consent, because it would store student text.

The AI tools, models and APIs used to build and run this project are listed in [docs/AI-TOOLS.md](docs/AI-TOOLS.md).
