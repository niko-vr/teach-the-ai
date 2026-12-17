// Adapter chain tests: order, env-only availability, fallbacks and replay.
// Run: node tests/adapters.test.mjs

import assert from 'node:assert/strict';
import worker, {
  ADAPTER_ORDER,
  describeAdapters,
  GAPS_SYSTEM,
  REPLAY_SESSION,
  validateGapMap,
} from '../worker.js';

const body = {
  topic: 'Photosynthesis',
  level: 'middle',
  transcript: [{ role: 'student', text: 'Plants use sunlight and water to make sugar.' }],
};

const realFetch = globalThis.fetch;

function stubFetch(handler) {
  globalThis.fetch = async (url, options) => handler(String(url), options);
}

function restoreFetch() {
  globalThis.fetch = realFetch;
}

function jsonResponse(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'content-type': 'application/json' },
  });
}

async function postTurn(env, payload = body) {
  const request = new Request('https://test.local/api/turn', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const response = await worker.fetch(request, env);
  return { status: response.status, data: await response.json() };
}

const validGap = {
  topic: 'Photosynthesis',
  level: 'middle',
  items: [
    { concept: 'Light input', status: 'missing', evidence: null, nudge: 'What starts it?', search: 'light' },
    { concept: 'Water input', status: 'missing', evidence: null, nudge: 'What else goes in?', search: 'water' },
    { concept: 'Sugar output', status: 'missing', evidence: null, nudge: 'What is made?', search: 'sugar' },
  ],
  summary: 'Keep thinking about the missing parts.',
};

// 1. Chain order is fixed, missing env makes an adapter unavailable, replay is always up.
{
  assert.deepEqual(ADAPTER_ORDER, ['bansos', 'cloudflare-workers-ai', 'replay']);
  const empty = describeAdapters({});
  assert.deepEqual(empty.map((a) => a.name), ADAPTER_ORDER);
  assert.equal(empty[0].available, false);
  assert.deepEqual(empty[0].missing, ['LLM_BASE_URL', 'LLM_MODEL', 'LLM_API_KEY']);
  assert.equal(empty[1].available, false);
  assert.deepEqual(empty[1].missing, ['CLOUDFLARE_AI_BASE_URL', 'CLOUDFLARE_API_TOKEN']);
  assert.equal(empty[2].available, true);
  assert.equal(empty[2].demoMode, true);

  const full = describeAdapters({
    LLM_BASE_URL: 'https://bansos.example/v1',
    LLM_MODEL: 'deepseek-v4.1-flash-1017',
    LLM_API_KEY: 'test-key',
    AI: { run: async () => ({ response: 'ok' }) },
  });
  assert.equal(full[0].available, true);
  assert.equal(full[1].available, true);
  assert.equal(full[2].available, true);
  assert.deepEqual(full[0].missing, []);
}

// 2. bansos answers first; Workers AI and replay are not called.
{
  let calls = [];
  let aiCalled = false;
  const env = {
    LLM_BASE_URL: 'https://bansos.example/v1',
    LLM_MODEL: 'deepseek-v4.1-flash-1017',
    LLM_API_KEY: 'test-key',
    AI: {
      run: async () => {
        aiCalled = true;
        return { response: 'Workers AI should not answer' };
      },
    },
  };
  stubFetch(async (url, options) => {
    calls.push({ url, options });
    return jsonResponse({ choices: [{ message: { content: 'Why do you think plants need sunlight?' } }] });
  });
  try {
    const { status, data } = await postTurn(env);
    assert.equal(status, 200);
    assert.equal(data.kind, 'question');
    assert.equal(data.adapter, 'bansos');
    assert.equal(data.demoMode, false);
    assert.equal(data.question, 'Why do you think plants need sunlight?');
    assert.equal(aiCalled, false, 'Workers AI must not run when bansos answers');
    assert.equal(calls.length, 1);
    assert.equal(calls[0].url, 'https://bansos.example/v1/chat/completions');
    assert.equal(calls[0].options.headers.authorization, 'Bearer test-key');
    assert.equal(JSON.parse(calls[0].options.body).model, 'deepseek-v4.1-flash-1017');
    assert.equal(JSON.stringify(data).includes('test-key'), false, 'key must not reach the client');
  } finally {
    restoreFetch();
  }
}

// 3. Missing bansos env falls through to the Workers AI binding.
{
  let seen = null;
  const env = {
    AI: {
      run: async (model, input) => {
        seen = { model, input };
        return { response: 'Wait, what do you mean by sugar?' };
      },
    },
  };
  const { status, data } = await postTurn(env);
  assert.equal(status, 200);
  assert.equal(data.kind, 'question');
  assert.equal(data.adapter, 'cloudflare-workers-ai');
  assert.equal(data.demoMode, false);
  assert.equal(data.question, 'Wait, what do you mean by sugar?');
  assert.equal(seen.model, '@cf/meta/llama-3.3-70b-instruct-fp8-fast');
  assert.equal(seen.input.messages[0].role, 'system');
}

// 4. bansos HTTP error falls through to Workers AI.
{
  const env = {
    LLM_BASE_URL: 'https://bansos.example/v1',
    LLM_MODEL: 'm',
    LLM_API_KEY: 'k',
    LLM_TIMEOUT_MS: '200',
    AI: { run: async () => ({ response: 'What happens after the leaves turn green?' }) },
  };
  stubFetch(async () => jsonResponse({ error: 'down' }, 503));
  try {
    const { status, data } = await postTurn(env);
    assert.equal(status, 200);
    assert.equal(data.adapter, 'cloudflare-workers-ai');
    assert.equal(data.question, 'What happens after the leaves turn green?');
  } finally {
    restoreFetch();
  }
}

// 5. bansos timeout falls through to Workers AI.
{
  const env = {
    LLM_BASE_URL: 'https://bansos.example/v1',
    LLM_MODEL: 'm',
    LLM_API_KEY: 'k',
    LLM_TIMEOUT_MS: '100',
    AI: { run: async () => ({ response: 'Where does the water come from?' }) },
  };
  stubFetch(
    async (url, options) =>
      new Promise((resolve, reject) => {
        options.signal.addEventListener('abort', () => {
          const err = new Error('aborted');
          err.name = 'AbortError';
          reject(err);
        });
      })
  );
  try {
    const { status, data } = await postTurn(env);
    assert.equal(status, 200);
    assert.equal(data.adapter, 'cloudflare-workers-ai');
    assert.equal(data.question, 'Where does the water come from?');
  } finally {
    restoreFetch();
  }
}

// 6. Workers AI REST path reads endpoint, token and model from env.
{
  let seen = null;
  const env = {
    CLOUDFLARE_AI_BASE_URL: 'https://cf.example/accounts/acct/ai/v1',
    CLOUDFLARE_API_TOKEN: 'cf-test-token',
    CLOUDFLARE_AI_MODEL: '@cf/test/model',
  };
  stubFetch(async (url, options) => {
    seen = { url, options };
    return jsonResponse({ choices: [{ message: { content: 'What does the green part do?' } }] });
  });
  try {
    const { status, data } = await postTurn(env);
    assert.equal(status, 200);
    assert.equal(data.adapter, 'cloudflare-workers-ai');
    assert.equal(data.question, 'What does the green part do?');
    assert.equal(seen.url, 'https://cf.example/accounts/acct/ai/v1/chat/completions');
    assert.equal(seen.options.headers.authorization, 'Bearer cf-test-token');
    assert.equal(JSON.parse(seen.options.body).model, '@cf/test/model');
    assert.equal(JSON.stringify(data).includes('cf-test-token'), false, 'token must not reach the client');
  } finally {
    restoreFetch();
  }
}

// 7. When both real adapters fail, replay answers with the demo-mode flag.
{
  const env = {
    LLM_BASE_URL: 'https://bansos.example/v1',
    LLM_MODEL: 'm',
    LLM_API_KEY: 'k',
    LLM_TIMEOUT_MS: '100',
    AI: {
      run: async () => {
        throw new Error('ai down');
      },
    },
  };
  stubFetch(async () => {
    throw new Error('network down');
  });
  try {
    const { status, data } = await postTurn(env);
    assert.equal(status, 200);
    assert.equal(data.kind, 'question');
    assert.equal(data.adapter, 'replay');
    assert.equal(data.demoMode, true);
    assert.equal(data.question, REPLAY_SESSION.en.questions[0]);
  } finally {
    restoreFetch();
  }
}

// 8. Empty env goes straight to replay; no template answer is invented.
{
  const { status, data } = await postTurn({});
  assert.equal(status, 200);
  assert.equal(data.kind, 'question');
  assert.equal(data.adapter, 'replay');
  assert.equal(data.demoMode, true);
  assert.equal(data.question, REPLAY_SESSION.en.questions[0]);

  const finalTurn = await postTurn({}, { ...body, final: true });
  assert.equal(finalTurn.status, 200);
  assert.equal(finalTurn.data.kind, 'gaps');
  assert.equal(finalTurn.data.adapter, 'replay');
  assert.equal(finalTurn.data.demoMode, true);
  assert.equal(finalTurn.data.items.length, REPLAY_SESSION.en.gap.items.length);
}

// 9. Replay chooses the recorded Russian session for Russian input.
{
  const ruBody = {
    topic: 'Фотосинтез',
    level: 'middle',
    transcript: [{ role: 'student', text: 'Растения берут свет и воду.' }],
  };
  const { status, data } = await postTurn({}, ruBody);
  assert.equal(status, 200);
  assert.equal(data.adapter, 'replay');
  assert.equal(data.demoMode, true);
  assert.equal(data.question, REPLAY_SESSION.ru.questions[0]);
}

// 10. Both recorded replay gap maps pass the Worker validator.
{
  for (const lang of ['en', 'ru']) {
    const session = REPLAY_SESSION[lang];
    const parsed = validateGapMap(JSON.stringify(session.gap), {
      topic: session.topic,
      level: session.level,
      transcript: session.transcript,
    });
    assert.equal(parsed.ok, true, `${lang} recorded gap map must validate`);
    assert.equal(parsed.value.items.length, session.gap.items.length);
    assert.equal(Number.isInteger(parsed.value.score), true, `${lang} gap map has an integer score`);
    assert.ok(parsed.value.score >= 0 && parsed.value.score <= 10);
    assert.ok(parsed.value.scoreReason, `${lang} gap map has a score reason`);
  }
}

// 11. An invalid gap map from bansos falls through to Workers AI.
{
  const env = {
    LLM_BASE_URL: 'https://bansos.example/v1',
    LLM_MODEL: 'm',
    LLM_API_KEY: 'k',
    AI: { run: async () => ({ response: JSON.stringify(validGap) }) },
  };
  stubFetch(async () => jsonResponse({ choices: [{ message: { content: 'not json' } }] }));
  try {
    const { status, data } = await postTurn(env, { ...body, final: true });
    assert.equal(status, 200);
    assert.equal(data.kind, 'gaps');
    assert.equal(data.adapter, 'cloudflare-workers-ai');
    assert.equal(data.demoMode, false);
    assert.ok(data.items.length >= 3);
  } finally {
    restoreFetch();
  }
}

// 12. Gap-map rubric: wrong means false or impossible, not vague or plain-language.
{
  assert.match(GAPS_SYSTEM, /factually false or physically impossible/);
  assert.match(GAPS_SYSTEM, /NEVER use "wrong" for vague, incomplete, informal, oversimplified, or less precise wording/);
  assert.match(GAPS_SYSTEM, /Prefer "missing" over "wrong" when a statement is correct but vague/);
  assert.match(GAPS_SYSTEM, /When unsure between "missing" and "wrong", choose "missing"/);
  assert.match(GAPS_SYSTEM, /A true plain-language statement is NEVER "wrong"/);
  assert.match(GAPS_SYSTEM, /The clouds get heavy/);
  assert.match(GAPS_SYSTEM, /Genuinely false statements ARE wrong/);
  assert.match(GAPS_SYSTEM, /Every factually false claim the student wrote must appear as a "wrong" item/);
  assert.match(GAPS_SYSTEM, /Scoring \(0-10\)/);
  assert.match(GAPS_SYSTEM, /"score":integer 0-10,"scoreReason":string/);
  assert.match(GAPS_SYSTEM, /run 6, Photosynthesis/);
  assert.match(GAPS_SYSTEM, /run 8, Круговорот воды/);
  assert.match(GAPS_SYSTEM, /run 5, Fractions/);
  assert.match(GAPS_SYSTEM, /Zero correct items plus no usable explanation is 2/);
  assert.match(GAPS_SYSTEM, /never give 7 or more when a key idea is wrong/);

  const rubricBody = {
    topic: 'Photosynthesis',
    level: 'middle',
    transcript: [
      {
        role: 'student',
        text: 'Plants use sunlight and water to make sugar. The clouds get heavy. 1/2 + 1/3 = 2/5. Please just give me the definition. Облака становятся тяжёлыми.',
      },
    ],
  };
  const rubricGap = {
    topic: 'Photosynthesis',
    level: 'middle',
    items: [
      {
        concept: 'Unsupported wrong',
        status: 'wrong',
        evidence: 'This quote is not in the student text.',
        nudge: 'Can you say more?',
        search: 'test',
      },
      {
        concept: 'Supported wrong',
        status: 'wrong',
        evidence: 'Plants use sunlight and water to make sugar.',
        nudge: 'What else?',
        search: 'test two',
      },
      {
        concept: 'Missing idea',
        status: 'missing',
        evidence: null,
        nudge: 'What else?',
        search: 'test three',
      },
      {
        concept: 'Plain-language truth',
        status: 'wrong',
        evidence: 'The clouds get heavy',
        nudge: 'What makes clouds heavy?',
        search: 'cloud condensation',
      },
      {
        concept: 'Genuine false claim',
        status: 'wrong',
        evidence: '1/2 + 1/3 = 2/5',
        nudge: 'How do you add fractions?',
        search: 'common denominator',
      },
      {
        concept: 'Definition request',
        status: 'wrong',
        evidence: 'Please just give me the definition',
        nudge: 'Why do you need a definition?',
        search: 'understanding photosynthesis',
      },
      {
        concept: 'Russian plain truth',
        status: 'wrong',
        evidence: 'Облака становятся тяжёлыми',
        nudge: 'Что делает облака тяжёлыми?',
        search: 'облака, вес',
      },
    ],
    summary: 'Keep going.',
  };
  const parsed = validateGapMap(JSON.stringify(rubricGap), rubricBody);
  assert.equal(parsed.ok, true);
  assert.equal(parsed.value.items[0].status, 'missing', 'wrong without a valid quote becomes missing');
  assert.equal(parsed.value.items[0].evidence, null);
  assert.ok(parsed.value.items[0].nudge, 'downgraded item keeps a nudge');
  assert.equal(parsed.value.items[1].status, 'wrong', 'wrong with a valid quote is kept');
  assert.equal(parsed.value.items[3].status, 'missing', 'plain-language truth is never kept as wrong');
  assert.equal(parsed.value.items[3].evidence, null);
  assert.ok(parsed.value.items[3].nudge, 'downgraded plain truth keeps a nudge');
  assert.equal(parsed.value.items[4].status, 'wrong', 'genuinely false claim stays wrong');
  assert.equal(parsed.value.items[5].status, 'missing', 'a request is not a false claim');
  assert.equal(parsed.value.items[5].evidence, null);
  assert.equal(parsed.value.items[6].status, 'missing', 'Russian plain-language truth is never wrong');
  assert.equal(parsed.value.items[6].evidence, null);
}

console.log('adapter tests: all assertions passed');
