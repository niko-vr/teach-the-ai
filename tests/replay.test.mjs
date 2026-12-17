// Replay gap-map checks: the recorded map must match the recorded answers.
// Run: node tests/replay.test.mjs

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { REPLAY_SESSION, validateGapMap } from '../worker.js';

const norm = (value) =>
  String(value || '')
    .toLowerCase()
    .replace(/ё/g, 'е')
    .replace(/[^a-zа-я0-9\s]/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();

const findItem = (session, concept) => {
  const item = session.gap.items.find((entry) => entry.concept === concept);
  assert.ok(item, `${session.topic}: no item ${concept}`);
  return item;
};

const ctxFor = (session) => ({
  topic: session.topic,
  level: session.level,
  transcript: session.transcript,
});

// 1. Concepts that the recorded student answers cover must not be missing or wrong.
{
  const en = REPLAY_SESSION.en;

  const sugar = findItem(en, 'Sugar production');
  assert.notEqual(sugar.status, 'missing', 'Sugar production is stated in the explanation');
  assert.equal(sugar.status, 'correct');
  assert.match(norm(sugar.evidence), /sugar/);
  assert.equal(sugar.nudge, null);
  assert.equal(sugar.search, null);

  const water = findItem(en, 'Water role');
  assert.notEqual(water.status, 'wrong', 'the answer says the water is split and oxygen is left over');
  assert.equal(water.status, 'correct');
  assert.match(norm(water.evidence), /water/);
  assert.equal(water.nudge, null);
  assert.equal(water.search, null);

  const soil = findItem(en, 'Soil contribution');
  assert.equal(soil.status, 'wrong');
  assert.match(norm(soil.evidence), /food from the soil/);
  assert.ok(soil.nudge);
  assert.ok(soil.search);
}

{
  const ru = REPLAY_SESSION.ru;

  const water = findItem(ru, 'Реакция расщепления воды');
  assert.notEqual(water.status, 'wrong', 'the Russian answer says water splits and oxygen is left over');
  assert.equal(water.status, 'correct');
  assert.match(norm(water.evidence), /вода/);
  assert.equal(water.nudge, null);

  const purpose = findItem(ru, 'Цель фотосинтеза');
  assert.equal(purpose.status, 'correct', 'the Russian explanation says plants make their own food');
  assert.match(norm(purpose.evidence), /еду/);

  const food = findItem(ru, 'Источники питания растения');
  assert.equal(food.status, 'wrong', 'the claim that plants get food from soil is false');
  assert.match(norm(food.evidence), /из почвы/);
}

// 2. The stored map must survive Worker validation unchanged: same items, statuses,
//    evidence, score, reason and summary. A change here means the replay map
//    disagrees with its own items.
for (const lang of ['en', 'ru']) {
  const session = REPLAY_SESSION[lang];
  const parsed = validateGapMap(JSON.stringify(session.gap), ctxFor(session));
  assert.equal(parsed.ok, true, `${lang} replay map must validate`);
  assert.deepEqual(parsed.value.items, session.gap.items, `${lang} items must not change in validation`);
  assert.equal(parsed.value.score, session.gap.score, `${lang} score must match the map`);
  assert.equal(parsed.value.scoreReason, session.gap.scoreReason);
  assert.equal(parsed.value.summary, session.gap.summary);

  const statuses = session.gap.items.map((item) => item.status);
  assert.equal(statuses.includes('missing'), false, `${lang} corrected replay has no missing items`);
  assert.equal(statuses.filter((status) => status === 'correct').length, 6);
  assert.equal(statuses.filter((status) => status === 'wrong').length, 1);
  assert.equal(session.gap.score, 6, `${lang} stored score follows the one-wrong-claim band`);
}

// 3. The in-page example used by Watch example carries the same corrected map.
{
  const html = readFileSync(new URL('../public/index.html', import.meta.url), 'utf8');
  assert.doesNotMatch(html, /concept: 'Sugar production', status: 'missing'/);
  assert.doesNotMatch(html, /concept: 'Water role', status: 'wrong'/);
  assert.doesNotMatch(html, /concept: 'Реакция расщепления воды', status: 'wrong'/);
  assert.match(html, /concept: 'Sugar production', status: 'correct'/);
  assert.match(html, /concept: 'Water role', status: 'correct'/);
  assert.match(html, /concept: 'Реакция расщепления воды', status: 'correct'/);
}

console.log('replay tests: all assertions passed');
