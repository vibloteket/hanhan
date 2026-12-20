import test from 'node:test';
import assert from 'node:assert/strict';
import { answerReviewQueue, createReviewQueue, currentReviewItem, groupHanziTypingLast, reviewProgressLabel, shuffleEntries } from '../src/reviewQueue.js';
import { cardId, dueCards, updateCard } from '../src/srs.js';

const items = [{ id: 'a' }, { id: 'b' }, { id: 'c' }];
const itemById = Object.fromEntries(items.map((item) => [item.id, item]));
const noShuffle = () => 0.999;

function card(itemId, skill, dueAt) {
  return { itemId, skill, dueAt, seenCount: 0 };
}

test('review queue creates one entry per due skill card', () => {
  const progress = { cards: {
    [cardId('a', 'recognize-meaning')]: card('a', 'recognize-meaning', '2026-01-01T10:00:00.000Z'),
    [cardId('a', 'recall-hanzi')]: card('a', 'recall-hanzi', '2026-01-01T09:00:00.000Z'),
    [cardId('a', 'recall-pinyin')]: card('a', 'recall-pinyin', '2026-01-01T08:00:00.000Z'),
  } };
  assert.deepEqual(createReviewQueue(progress, [items[0]], noShuffle), [
    { cardId: cardId('a', 'recall-pinyin'), itemId: 'a', skill: 'recall-pinyin', kind: 'type-pinyin', attempts: 0 },
    { cardId: cardId('a', 'recall-hanzi'), itemId: 'a', skill: 'recall-hanzi', kind: 'mc-sv-zh', attempts: 0 },
    { cardId: cardId('a', 'recognize-meaning'), itemId: 'a', skill: 'recognize-meaning', kind: 'mc-zh-sv', attempts: 0 },
  ]);
});

test('review queue upgrades practiced hanzi recall to typing when enabled', () => {
  const progress = {
    settings: { hanziTyping: true },
    cards: {
      [cardId('a', 'recall-hanzi')]: { ...card('a', 'recall-hanzi', '2026-01-01T09:00:00.000Z'), correctStreak: 2 },
      [cardId('b', 'recall-hanzi')]: { ...card('b', 'recall-hanzi', '2026-01-01T08:00:00.000Z'), correctStreak: 1 },
    },
  };
  assert.deepEqual(createReviewQueue(progress, items.slice(0, 2), noShuffle).map((entry) => [entry.itemId, entry.kind]), [
    ['b', 'mc-sv-zh'],
    ['a', 'type-hanzi'],
  ]);
});

test('review queue keeps explicitly excluded building blocks as multiple choice', () => {
  const excludedItem = { id: 'a', allowHanziTyping: false };
  const progress = {
    settings: { hanziTyping: true },
    cards: {
      [cardId('a', 'recall-hanzi')]: { ...card('a', 'recall-hanzi', '2026-01-01T09:00:00.000Z'), correctStreak: 3 },
    },
  };
  assert.equal(createReviewQueue(progress, [excludedItem], noShuffle)[0].kind, 'mc-sv-zh');
});

test('review queue excludes future skill cards', () => {
  const progress = { cards: {
    [cardId('a', 'recognize-meaning')]: card('a', 'recognize-meaning', '2099-01-01T10:00:00.000Z'),
  } };
  assert.deepEqual(createReviewQueue(progress, [items[0]], noShuffle), []);
});

test('a pass prioritizes ready retries and fills up to 25 with the oldest waiting cards', () => {
  const now = new Date('2026-01-03T00:00:00Z');
  const items = Array.from({ length: 32 }, (_, i) => ({ id: `item-${i}` }));
  const ids = items.map(({ id }) => cardId(id, 'recognize-meaning'));
  const cards = Object.fromEntries(items.map(({ id }, i) => [ids[i], card(
    id, 'recognize-meaning', new Date(Date.parse('2026-01-01') + i * 60_000).toISOString(),
  )]));
  cards[ids[28]].lastResult = { correct: false };
  cards[ids[29]].lastResult = { correct: true, hard: true };
  cards[ids[30]].lastResult = { correct: true };
  cards[ids[31]] = updateCard(cards[ids[31]], { correct: false }, now);

  const queue = createReviewQueue({ cards }, items, () => 0, now);
  assert.equal(dueCards({ cards }, items, now).length, 31);
  assert.deepEqual(queue.slice(0, 2).map((entry) => entry.cardId), [ids[29], ids[28]]);
  assert.deepEqual(new Set(queue.slice(2).map((entry) => entry.cardId)), new Set(ids.slice(0, 23)));
});

test('the next pass uses updated schedules and includes a missed card once it is ready', () => {
  const now = new Date('2026-01-03T00:00:00Z');
  const items = Array.from({ length: 50 }, (_, i) => ({ id: `item-${i}` }));
  const ids = items.map(({ id }) => cardId(id, 'recognize-meaning'));
  const cards = Object.fromEntries(items.map(({ id }, i) => [ids[i], card(id, 'recognize-meaning', '2026-01-01T00:00:00Z')]));
  const first = createReviewQueue({ cards }, items, noShuffle, now);
  assert.deepEqual(first.map((entry) => entry.cardId), ids.slice(0, 25));

  first.forEach(({ cardId }, i) => { cards[cardId] = updateCard(cards[cardId], { correct: i !== 0 }, now); });
  const nextIdsAt = (time) => createReviewQueue({ cards }, items, noShuffle, new Date(time)).map((entry) => entry.cardId);
  assert.deepEqual(nextIdsAt('2026-01-03T00:14:59Z'), ids.slice(25));
  assert.deepEqual(nextIdsAt('2026-01-03T00:15:00Z'), [ids[0], ...ids.slice(25, 49)]);
});

test('more than 25 ready retries still fit within the pass limit, oldest first in selection', () => {
  const now = new Date('2026-01-03T00:00:00Z');
  const items = Array.from({ length: 27 }, (_, i) => ({ id: `item-${i}` }));
  const ids = items.map(({ id }) => cardId(id, 'recognize-meaning'));
  const cards = Object.fromEntries(items.map(({ id }, i) => [ids[i], {
    ...card(id, 'recognize-meaning', new Date(Date.parse('2026-01-01') + i * 60_000).toISOString()),
    lastResult: { correct: false },
  }]));
  assert.deepEqual(createReviewQueue({ cards }, [...items].reverse(), noShuffle, now).map((entry) => entry.cardId), ids.slice(0, 25));
});

test('review queue can shuffle entries', () => {
  const entries = [{ itemId: 'a' }, { itemId: 'b' }, { itemId: 'c' }];
  assert.deepEqual(shuffleEntries(entries, () => 0), [{ itemId: 'b' }, { itemId: 'c' }, { itemId: 'a' }]);
});

test('Chinese typing entries form one block at the end', () => {
  const entries = [
    { itemId: 'a', kind: 'type-hanzi' },
    { itemId: 'b', kind: 'type-pinyin' },
    { itemId: 'c', kind: 'type-hanzi' },
    { itemId: 'd', kind: 'mc-zh-sv' },
  ];
  assert.deepEqual(groupHanziTypingLast(entries).map((entry) => entry.itemId), ['b', 'd', 'a', 'c']);
});

test('correct answers remove entry and first wrong answer gives an immediate retry', () => {
  const queue = [{ cardId: 'a/recall-pinyin', itemId: 'a', kind: 'type-pinyin', attempts: 0 }, { cardId: 'b/recognize-meaning', itemId: 'b', kind: 'mc-zh-sv', attempts: 0 }];
  assert.deepEqual(answerReviewQueue(queue, { correct: true }), [queue[1]]);
  assert.deepEqual(answerReviewQueue(queue, { correct: false }), [{ ...queue[0], attempts: 1 }, queue[1]]);
});

test('second wrong answer drops entry from the current session', () => {
  const queue = [{ itemId: 'a', kind: 'type-pinyin', attempts: 1 }, { itemId: 'b', kind: 'mc-zh-sv', attempts: 0 }];
  assert.deepEqual(answerReviewQueue(queue, { correct: false }), [queue[1]]);
});

test('current review item and progress label are deterministic', () => {
  assert.equal(currentReviewItem([{ itemId: 'b' }, { itemId: 'a' }], itemById).id, 'b');
  assert.equal(currentReviewItem([], itemById), null);
  assert.equal(reviewProgressLabel(0, 3), '1/3');
  assert.equal(reviewProgressLabel(2, 1), '3/3');
  assert.equal(reviewProgressLabel(0, 0), '0/0');
});
