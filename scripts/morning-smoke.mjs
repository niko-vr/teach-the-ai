#!/usr/bin/env node
// Morning smoke check for Ryze Hacks submission day.
//
// Run from the repository root, with no dependencies installed:
//   node scripts/morning-smoke.mjs
//
// Checks:
//   1. https://teach.freebuff.site/ returns HTTP 200.
//   2. SHA-256 of the served page matches public/index.html on main.
//   3. The offline replay demo (demo/server.mjs, no provider env) asks four
//      Pip questions, then opens the gap map with the expected 6/10 score.
//
// Prints one PASS or FAIL line per check. Exit code 0 if all pass, 1 if any fail.
// Node.js 20+ (built-in fetch, crypto, child_process; no npm packages).

import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import net from 'node:net';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const LIVE_URL = process.env.SMOKE_URL || 'https://teach.freebuff.site/';
const MAIN_RAW_URL = 'https://raw.githubusercontent.com/niko-vr/teach-the-ai/main/public/index.html';
const REQUEST_TIMEOUT_MS = 15000;

// Expected replay gap map for the English Photosynthesis / Middle session.
const EXPECTED_SCORE = 6;
const EXPECTED_ITEMS = 7;
const EXPECTED_CORRECT = 6;
const EXPECTED_MISSING = 0;
const EXPECTED_WRONG = 1;
const EXPECTED_WRONG_CONCEPT = 'Soil contribution';

// The same five student messages the page sends for the recorded session:
// one explanation, then four answers to Pip's four questions.
const SESSION = {
  topic: 'Photosynthesis',
  level: 'middle',
  student: [
    'Photosynthesis is how plants make their own food. They take in sunlight, carbon dioxide and water. The sunlight is the energy that powers it. Inside the leaves there are tiny green parts called chloroplasts. The plant turns these into sugar and gives off oxygen. It uses the sugar to grow, and it also gets some food from the soil.',
    'They catch the light with chlorophyll, the green colour, and that starts the reaction.',
    "I'm not sure how it turns it into sugar. I think the light energy starts a reaction, and the plant makes sugar and gives off oxygen.",
    'I think it is left over when the water is split, so it just goes out.',
    "I'm not really sure. I think the water gets broken apart somehow, and the oxygen is left over.",
  ],
};

// Provider variables must not reach the offline demo server.
const PROVIDER_ENV = [
  'LLM_BASE_URL',
  'LLM_MODEL',
  'LLM_API_KEY',
  'LLM_TIMEOUT_MS',
  'CLOUDFLARE_AI_BASE_URL',
  'CLOUDFLARE_API_TOKEN',
  'CLOUDFLARE_AI_MODEL',
  'PIP_TURNS',
];

const results = [];

function report(ok, name, detail) {
  results.push({ ok, name });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? ` - ${detail}` : ''}`);
}

function sha256(buffer) {
  return createHash('sha256').update(buffer).digest('hex');
}

function fetchWithTimeout(url, options = {}) {
  return fetch(url, { redirect: 'follow', ...options, signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS) });
}

function gitShowMainPage() {
  return new Promise((resolve) => {
    let child;
    try {
      child = spawn('git', ['show', 'main:public/index.html'], {
        cwd: ROOT,
        stdio: ['ignore', 'pipe', 'ignore'],
      });
    } catch {
      resolve(null);
      return;
    }
    const chunks = [];
    child.stdout.on('data', (chunk) => chunks.push(chunk));
    child.on('error', () => resolve(null));
    child.on('close', (code) => {
      resolve(code === 0 && chunks.length ? Buffer.concat(chunks) : null);
    });
  });
}

// Reference page for main, in order of trust:
//   1. GitHub raw on main (works when the repository is public).
//   2. Local git ref main (works in a private clone).
//   3. Local public/index.html (last resort, for example in a copy without .git).
async function loadMainPage() {
  try {
    const res = await fetchWithTimeout(MAIN_RAW_URL, { headers: { 'user-agent': 'ryze-morning-smoke' } });
    if (res.ok) {
      const bytes = Buffer.from(await res.arrayBuffer());
      if (bytes.length) return { bytes, source: 'GitHub raw main' };
    }
  } catch {
    // Fall through to the local git ref, then the local file.
  }

  const fromGit = await gitShowMainPage();
  if (fromGit && fromGit.length) return { bytes: fromGit, source: 'local git ref main' };

  const bytes = await readFile(path.join(ROOT, 'public', 'index.html'));
  return { bytes, source: 'local public/index.html (GitHub raw and local main ref not available)' };
}

function getFreePort() {
  return new Promise((resolve, reject) => {
    const server = net.createServer();
    server.unref();
    server.on('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address();
      server.close(() => resolve(port));
    });
  });
}

async function waitForServer(baseUrl) {
  const deadline = Date.now() + REQUEST_TIMEOUT_MS;
  let lastError = null;
  while (Date.now() < deadline) {
    try {
      const res = await fetch(`${baseUrl}/`, { signal: AbortSignal.timeout(1000) });
      if (res.status === 200) return;
      lastError = new Error(`HTTP ${res.status}`);
    } catch (err) {
      lastError = err;
    }
    await new Promise((resolve) => setTimeout(resolve, 150));
  }
  throw lastError || new Error('server did not start in time');
}

async function checkLiveSite() {
  let page = null;
  try {
    const res = await fetchWithTimeout(LIVE_URL, { headers: { 'user-agent': 'ryze-morning-smoke' } });
    const body = Buffer.from(await res.arrayBuffer());
    if (res.status === 200) {
      page = body;
      report(true, 'live site returns HTTP 200', `${LIVE_URL} (${body.length} bytes)`);
    } else {
      report(false, 'live site returns HTTP 200', `got HTTP ${res.status} from ${LIVE_URL}`);
    }
  } catch (err) {
    report(false, 'live site returns HTTP 200', `request failed: ${err.name}: ${err.message}`);
  }

  if (!page) {
    report(false, 'served page SHA-256 matches main', 'skipped: live page was not fetched');
    return;
  }

  try {
    const mainPage = await loadMainPage();
    const liveHash = sha256(page);
    const mainHash = sha256(mainPage.bytes);
    if (liveHash === mainHash) {
      report(true, 'served page SHA-256 matches main', `${liveHash} (reference: ${mainPage.source})`);
    } else {
      report(false, 'served page SHA-256 matches main', `live ${liveHash} != main ${mainHash} (reference: ${mainPage.source})`);
    }
  } catch (err) {
    report(false, 'served page SHA-256 matches main', `could not read the main page: ${err.message}`);
  }
}

async function checkOfflineDemo() {
  let child = null;
  let logs = '';

  try {
    const port = await getFreePort();
    const baseUrl = `http://127.0.0.1:${port}`;
    const env = { ...process.env, PORT: String(port) };
    for (const key of PROVIDER_ENV) delete env[key];

    child = spawn(process.execPath, [path.join(ROOT, 'demo', 'server.mjs')], {
      cwd: ROOT,
      env,
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    child.stdout.on('data', (chunk) => {
      logs += chunk;
    });
    child.stderr.on('data', (chunk) => {
      logs += chunk;
    });

    await waitForServer(baseUrl);

    const localExpected = await readFile(path.join(ROOT, 'public', 'index.html'));
    const pageRes = await fetchWithTimeout(`${baseUrl}/`);
    const offlinePage = Buffer.from(await pageRes.arrayBuffer());
    if (pageRes.status !== 200 || sha256(offlinePage) !== sha256(localExpected)) {
      report(false, 'offline demo serves the app page', `HTTP ${pageRes.status}, ${offlinePage.length} bytes`);
      return;
    }

    const transcript = [];
    let questions = 0;
    let gap = null;
    let flowError = null;

    for (let i = 0; i < SESSION.student.length; i += 1) {
      transcript.push({ role: 'student', text: SESSION.student[i] });
      let res;
      let data;
      try {
        res = await fetchWithTimeout(`${baseUrl}/api/turn`, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ topic: SESSION.topic, level: SESSION.level, transcript }),
        });
        data = await res.json();
      } catch (err) {
        flowError = `turn ${i + 1} request failed: ${err.message}`;
        break;
      }
      if (res.status !== 200 || !data || typeof data !== 'object') {
        flowError = `turn ${i + 1} returned HTTP ${res.status}`;
        break;
      }
      if (data.demoMode !== true || data.adapter !== 'replay') {
        flowError = `turn ${i + 1} is not the replay demo (adapter=${data.adapter}, demoMode=${data.demoMode})`;
        break;
      }

      const isLast = i === SESSION.student.length - 1;
      if (!isLast) {
        if (data.kind !== 'question' || typeof data.question !== 'string' || !data.question.trim()) {
          flowError = `turn ${i + 1} expected a Pip question, got kind=${data.kind}`;
          break;
        }
        questions += 1;
        transcript.push({ role: 'pip', text: data.question });
      } else if (data.kind !== 'gaps' || !Array.isArray(data.items)) {
        flowError = `turn ${i + 1} expected the gap map, got kind=${data.kind}`;
      } else {
        gap = data;
      }
    }

    if (flowError || !gap) {
      report(false, 'offline demo runs through to the gap map', flowError || 'no gap map returned');
      report(false, 'offline demo gap map has the expected items', 'skipped: offline demo did not reach the gap map');
      report(false, 'offline demo ends with the expected score', 'skipped: offline demo did not reach the gap map');
    } else {
      report(true, 'offline demo runs through to the gap map', `${questions} Pip questions, then gap map (demoMode true)`);
      const counts = { correct: 0, missing: 0, wrong: 0 };
      for (const item of gap.items) {
        if (item && typeof item.status === 'string' && item.status in counts) counts[item.status] += 1;
      }
      const wrongConcepts = gap.items.filter((item) => item && item.status === 'wrong').map((item) => item.concept);
      const itemsOk =
        gap.items.length === EXPECTED_ITEMS &&
        counts.correct === EXPECTED_CORRECT &&
        counts.missing === EXPECTED_MISSING &&
        counts.wrong === EXPECTED_WRONG &&
        wrongConcepts.includes(EXPECTED_WRONG_CONCEPT);
      report(
        itemsOk,
        'offline demo gap map has the expected items',
        `${gap.items.length} items: ${counts.correct} correct, ${counts.missing} missing, ${counts.wrong} wrong (${wrongConcepts.join(', ') || 'none'})`,
      );
      report(
        gap.score === EXPECTED_SCORE,
        'offline demo ends with the expected score',
        `${gap.score}/10 (expected ${EXPECTED_SCORE}/10)${gap.scoreReason ? ` - ${gap.scoreReason}` : ''}`,
      );
    }
  } catch (err) {
    const tail = logs.trim().split('\n').slice(-2).join(' | ');
    report(false, 'offline demo runs through to the gap map', `${err.name}: ${err.message}${tail ? ` (server: ${tail})` : ''}`);
  } finally {
    if (child && !child.killed) {
      child.kill('SIGTERM');
    }
  }
}

console.log('Ryze morning smoke check');
console.log(`Date: ${new Date().toISOString()}`);
console.log('');

await checkLiveSite();
await checkOfflineDemo();

const failed = results.filter((item) => !item.ok).length;
console.log('');
console.log(`${failed === 0 ? 'RESULT: PASS' : 'RESULT: FAIL'} (${results.length - failed}/${results.length} checks passed)`);
process.exitCode = failed === 0 ? 0 : 1;
