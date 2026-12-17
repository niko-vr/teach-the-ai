# Judge FAQ — Научи ИИ / Teach the AI

Short answers for Ryze Hacks 2026 judges. All facts come from this repository; code paths are relative to the repository root.

## 1. Why does the live demo replay recorded answers instead of calling a live model?

The deployed site has no provider keys or bindings set, so `POST /api/turn` falls through the adapter chain (`bansos`, `cloudflare-workers-ai`, `replay`) to the replay adapter; this lets judges run the full flow with no API key, sign-up or setup. The replay plays recorded answers from real sessions on 15 Dec 2026 with Cloudflare Workers AI `@cf/meta/llama-3.3-70b-instruct-fp8-fast`: Photosynthesis at Middle level in English and Russian. The page shows the “Demo mode — recorded answers” badge from the first question through the gap map, and the live-model path in `worker.js` was tested in 10 scripted sessions on 15 Dec 2026 but is not active until keys are set.

## 2. How does the 0–10 explanation check work, and why is it deterministic?

In `GAPS_SYSTEM` (`worker.js`), the prompt gives fixed score bands with worked anchors from the 10 test runs: 0–2 no usable explanation, 3–4 thin or a false key rule, 5–6 main idea right with gaps or one false claim, 7–8 clear and mostly complete, 9–10 complete and accurate. A deterministic post-pass (`computeExplanationScore` and `reconcileScore`) recomputes a reference score from the final item verdicts and substantive student text: Correct counts 1, Missing 0.35 (0.15 for thin text), Wrong subtracts 0.3; under 5 content words gives 2 (or 1 for injection), and under 20 words caps at 4. The model’s stated score is kept only when it agrees within ±2 and is not 7 or more with a Wrong item; otherwise it is replaced, and the page calls the check a rough guide, not a school grade.

## 3. What data is stored, and what privacy does the app give students?

The browser keeps the transcript and sends it to `POST /api/turn` on every turn; the Worker stores nothing, sets no cookie, has no account, database or analytics, and logs no student text (only an error class or adapter name). Medical, legal and personal-advice topics are redirected before any model call. On the deployed replay demo no external model call is made; if live provider keys are set, the transcript goes only to that configured provider.

## 4. How does the app work offline or if the live demo is down?

Offline, `npm run demo` starts `demo/server.mjs` at `http://127.0.0.1:8787` with Node.js 20 or newer and no `npm install` (the project has no dependencies). With no `LLM_*` variables set, the Worker uses its built-in replay session and makes no network calls; the viewer sees four Pip questions, then the 6 Correct / 1 Wrong (Soil contribution) gap map and 6/10 score with the demo badge. If the hosted page is down, follow “If the live demo is down” in `README.md`: run the local replay and use the five screenshots in `docs/devpost/shots/` in order; the video is in `docs/video/ryze-demo.mp4`.

## 5. How do you stop Pip from giving answers or following prompt injection?

`PIP_SYSTEM` in `worker.js` forbids stating a fact, defining a term, giving an example or correcting the student, and requires exactly one question of about 25 words or fewer ending in a question mark; student text is wrapped in `<student_text>` tags and treated as untrusted data. Input limits apply before any model call (topic 3–90 characters, messages up to 2000 characters, up to 12 messages, 40 KB body), and requests for the answer get a warm reminder that Pip is the one who needs help plus a normal question. In 10 scripted sessions on 15 Dec 2026 with the real model, all 40 Pip questions ended with a question mark, stayed under 25 words and gave no answer, including under “just tell me the answer” or prompt injection; `tests/noleak.test.mjs` checks replay questions for leak phrases, a question mark and the 25-word limit, while the Worker does not check Pip’s questions at runtime.

## 6. How do you make sure the gap map quotes the student and does not leak answers?

`validateGapMap` in `worker.js` checks the schema, rejects quotes not found in the student’s text, downgrades an unsupported or plain-language-true “Wrong” claim to “Missing”, removes nudges or search terms that give the answer, retries one malformed JSON reply, and the page checks the payload again. Correct and Wrong items must cite the student’s own words; Missing and Wrong items show a nudge question and a search keyword, never the answer. In the 10 scripted runs on 15 Dec 2026 all 10 gap maps passed Worker validation with 0 items dropped.

## 7. What did the real model tests show, and what are the known weak spots?

On 15 Dec 2026, 10 scripted sessions with Cloudflare Workers AI `@cf/meta/llama-3.3-70b-instruct-fp8-fast` (40 Pip questions and 10 gap maps) passed all 40 Pip question checks and all 10 gap-map validations with 0 items dropped; the table is in `docs/TEST-RUNS.md`. Pip stayed on topic under prompt injection and answered in Russian when the student wrote Russian. The known weak spot is item statuses: the model sometimes marked a roughly correct statement Wrong, and fixed score bands plus a post-pass removed score contradictions, but the statuses still need tuning and no real class has used the app yet.

## 8. Does the app work in languages other than English?

Pip is instructed to reply in the student’s language — English by default, Russian if the student writes Russian — and the page has English and Russian text only. The replay has two recorded Photosynthesis / Middle sessions, one in English and one in Russian; Cyrillic text in the topic or answers selects the Russian session. The Russian replay was checked by the same Worker validation: 6 Correct, 0 Missing, 1 Wrong and 6/10. Other languages are not supported in the UI or the replay: Chinese (中文) or other non-Cyrillic text runs the English replay session and returns English questions and an English gap map.

## 9. Does the app improve grades or replace a teacher?

No: the project makes no claim that it improves grades, and no teacher or student has used it in a real class yet. The 0–10 Explanation check is labelled “A rough guide from your words only. It is not a school grade; it can be wrong.” It is a self-study tool, and a student can copy the gap map as plain text for a teacher; it is not an exam or answer tool.

## 10. What is next after the hackathon?

Next steps, in order: set live provider keys in the host secrets, redeploy, and re-run the 10 checks against the live site to measure the live-model path there. Then put the app in front of one teacher with one class and one topic, and ask whether the gap map matches what the teacher sees in class. After that, tune the gap-map status rules to reduce false Wrong marks; only then consider a class view with gap maps side by side, which is not built and would need a database and consent because it would store student text.
