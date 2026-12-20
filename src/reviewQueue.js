import { dueCards } from './srs.js';

export const REVIEW_PASS_SIZE = 25;

export function shuffleEntries(entries, rng = Math.random) {
  const shuffled = [...entries];
  for (let index = shuffled.length - 1; index > 0; index -= 1) {
    const swapIndex = Math.floor(rng() * (index + 1));
    [shuffled[index], shuffled[swapIndex]] = [shuffled[swapIndex], shuffled[index]];
  }
  return shuffled;
}

export function groupHanziTypingLast(entries) {
  return [
    ...entries.filter((entry) => entry.kind !== 'type-hanzi'),
    ...entries.filter((entry) => entry.kind === 'type-hanzi'),
  ];
}

export function createReviewQueue(progress, items, rng = Math.random, now = new Date()) {
  const retries = [];
  const regular = [];
  // dueCards is oldest first. Select before shuffling so older cards are not skipped.
  for (const { item, card, cardId, skill, kind } of dueCards(progress, items, now)) {
    const result = card.lastResult;
    const bucket = result?.correct === false || result?.hard ? retries : regular;
    bucket.push({ cardId, itemId: item.id, skill, kind, attempts: 0 });
  }
  const selectedRetries = shuffleEntries(retries.slice(0, REVIEW_PASS_SIZE), rng);
  const selectedRegular = shuffleEntries(regular.slice(0, REVIEW_PASS_SIZE - selectedRetries.length), rng);
  return groupHanziTypingLast([...selectedRetries, ...selectedRegular]);
}

export function currentReviewItem(queueEntries, itemById) {
  if (!queueEntries.length) return null;
  return itemById[queueEntries[0].itemId] || null;
}

export function answerReviewQueue(queueEntries, result, maxRetries = 1) {
  if (!queueEntries.length) return [];
  const [current, ...rest] = queueEntries;
  if (result?.correct) return rest;
  const attempts = current.attempts || 0;
  if (attempts >= maxRetries) return rest;
  return [{ ...current, attempts: attempts + 1 }, ...rest];
}

export function reviewProgressLabel(answeredCount, remainingCount) {
  const totalCount = answeredCount + remainingCount;
  if (!totalCount) return '0/0';
  return `${Math.min(answeredCount + 1, totalCount)}/${totalCount}`;
}
