import test from 'node:test';
import assert from 'node:assert/strict';
import { isUnlocked, isMasteredUiKey, uiLabel, uiLabelParts, unlockedUiKeysFor } from '../src/uiText.js';

test('UI labels unlock from completed lessons even if stored unlockedUiKeys is stale', () => {
  const progress = {
    completedLessons: ['app-ui-basics/start-button'],
    unlockedUiKeys: [],
    settings: { uiMode: 'dynamic' },
  };

  assert.equal(isUnlocked(progress, 'action.start'), true);
  assert.equal(uiLabel(progress, 'action.start'), '开始 (Starta)');
  assert.equal(isUnlocked(progress, 'action.review'), false);
  assert.equal(uiLabel(progress, 'action.review'), 'Repetera');
});

test('one mastered review item backs both the action and heading labels', () => {
  const progress = {
    completedLessons: ['app-ui-basics/review-actions'],
    unlockedUiKeys: [],
    settings: { uiMode: 'dynamic' },
    cards: {
      'ui-review/recognize-meaning': { correctStreak: 4 },
    },
  };

  assert.equal(isMasteredUiKey(progress, 'action.review'), true);
  assert.equal(isMasteredUiKey(progress, 'review.title'), true);
  assert.equal(uiLabel(progress, 'action.review'), '复习');
  assert.equal(uiLabel(progress, 'review.title'), '复习');
});

test('the extra-pass button switches languages after the Repetera supplement', () => {
  const key = 'app-ui-basics/review-actions';
  const previous = { completedLessons: [key], settings: { uiMode: 'dynamic' } };
  const updated = { ...previous, lessonMeta: { [key]: { revision: 2 } } };
  const mastered = { ...updated, cards: { 'ui-next-review-pass/recognize-meaning': { correctStreak: 4 } } };
  assert.equal(uiLabel(previous, 'action.nextReviewPass'), 'Kör ett pass till');
  assert.equal(uiLabel(updated, 'action.nextReviewPass'), '再复习一轮 (Kör ett pass till)');
  assert.equal(uiLabel(mastered, 'action.nextReviewPass'), '再复习一轮');
});

test('home review counts inherit the language and mastery of the taught labels', () => {
  const progress = { settings: { uiMode: 'dynamic' } };
  assert.equal(uiLabel(progress, 'action.reviewCards', { count: 25 }), 'Repetera 25 kort');
  assert.equal(uiLabel(progress, 'review.totalDue', { count: 222 }), '222 att repetera totalt');

  progress.completedLessons = ['app-ui-basics/review-actions', 'app-ui-basics/word-list-status'];
  assert.equal(uiLabel(progress, 'action.reviewCards', { count: 7 }), '复习 7 张卡片 (Repetera 7 kort)');
  progress.cards = {
    'ui-review/recognize-meaning': { correctStreak: 4 },
    'ui-due/recognize-meaning': { correctStreak: 4 },
  };
  assert.equal(uiLabel(progress, 'action.reviewCards', { count: 25 }), '复习 25 张卡片');
  assert.equal(uiLabel(progress, 'review.totalDue', { count: 222 }), '共 222 张要复习');
});

test('updated-lesson labels unlock through the revised continue lesson', () => {
  const legacyProgress = {
    completedLessons: ['app-ui-basics/continue-lesson'],
    lessonMeta: { 'app-ui-basics/continue-lesson': { revision: 1 } },
    settings: { uiMode: 'dynamic' },
  };
  const updatedProgress = {
    ...legacyProgress,
    lessonMeta: { 'app-ui-basics/continue-lesson': { revision: 2 } },
  };

  assert.equal(uiLabel(legacyProgress, 'action.supplement'), 'Komplettera');
  assert.equal(uiLabel(legacyProgress, 'status.newContent'), 'Nytt innehåll');
  assert.equal(uiLabel(updatedProgress, 'action.supplement'), '补充 (Komplettera)');
  assert.equal(uiLabel(updatedProgress, 'status.newContent'), '新内容 (Nytt innehåll)');
});

test('review completion label unlocks through the latest continue lesson revision', () => {
  const legacyProgress = {
    completedLessons: ['app-ui-basics/continue-lesson'],
    lessonMeta: { 'app-ui-basics/continue-lesson': { revision: 2 } },
    settings: { uiMode: 'dynamic' },
  };
  const updatedProgress = {
    ...legacyProgress,
    lessonMeta: { 'app-ui-basics/continue-lesson': { revision: 3 } },
  };

  assert.equal(uiLabel(legacyProgress, 'review.complete'), 'Repetition klar');
  assert.equal(uiLabel(updatedProgress, 'review.complete'), '复习完成 (Repetition klar)');
});

test('dont-know label unlocks through the updated answers lesson', () => {
  const legacyProgress = {
    completedLessons: ['app-ui-basics/answers-feedback'],
    lessonMeta: { 'app-ui-basics/answers-feedback': { revision: 1 } },
    settings: { uiMode: 'dynamic' },
  };
  const updatedProgress = {
    ...legacyProgress,
    lessonMeta: { 'app-ui-basics/answers-feedback': { revision: 2 } },
  };

  assert.equal(uiLabel(legacyProgress, 'action.dontKnow'), 'jag vet inte');
  assert.equal(uiLabel(updatedProgress, 'action.dontKnow'), '我不知道 (jag vet inte)');
});

test('typing prompts unlock through the updated typing lesson', () => {
  const legacyProgress = {
    completedLessons: ['app-ui-basics/type-chinese'],
    lessonMeta: { 'app-ui-basics/type-chinese': { revision: 1 } },
    settings: { uiMode: 'dynamic' },
  };
  const updatedProgress = {
    ...legacyProgress,
    lessonMeta: { 'app-ui-basics/type-chinese': { revision: 2 } },
  };

  assert.equal(uiLabel(legacyProgress, 'prompt.typePinyin', { term: '数据' }), 'Skriv pinyin för ”数据”.');
  assert.equal(uiLabel(legacyProgress, 'prompt.typeHanzi', { term: 'öva' }), 'Skriv kinesiska tecken för ”öva”.');
  assert.equal(uiLabel(updatedProgress, 'prompt.typePinyin', { term: '数据' }), '输入“数据”的拼音 (Skriv pinyin för ”数据”.)');
  assert.equal(uiLabel(updatedProgress, 'prompt.typeHanzi', { term: 'öva' }), '输入“öva”的汉字 (Skriv kinesiska tecken för ”öva”.)');
});

test('dynamic UI labels become Chinese-only when the backing card is mastered', () => {
  const progress = {
    completedLessons: ['app-ui-basics/start-button'],
    unlockedUiKeys: [],
    settings: { uiMode: 'dynamic' },
    cards: {
      'ui-start/recognize-meaning': { correctStreak: 4 },
    },
  };

  assert.equal(isMasteredUiKey(progress, 'action.start'), true);
  assert.equal(uiLabel(progress, 'action.start'), '开始');
});

test('dynamic UI labels restore Swedish support when mastery streak drops', () => {
  const progress = {
    completedLessons: ['app-ui-basics/start-button'],
    unlockedUiKeys: [],
    settings: { uiMode: 'dynamic' },
    cards: {
      'ui-start/recognize-meaning': { correctStreak: 3 },
    },
  };

  assert.equal(isMasteredUiKey(progress, 'action.start'), false);
  assert.equal(uiLabel(progress, 'action.start'), '开始 (Starta)');
});

test('unlockedUiKeysFor combines persisted and completed-lesson unlocks', () => {
  const keys = unlockedUiKeysFor({
    completedLessons: ['app-ui-basics/first-characters'],
    unlockedUiKeys: ['action.review'],
  });

  assert.equal(keys.has('term.word'), true);
  assert.equal(keys.has('feedback.correct'), true);
  assert.equal(keys.has('action.review'), true);
});

test('debug Chinese UI mode shows locked labels in Chinese too', () => {
  const progress = {
    completedLessons: [],
    unlockedUiKeys: [],
    settings: { uiMode: 'zh-all' },
  };

  assert.equal(isUnlocked(progress, 'action.review'), false);
  assert.equal(uiLabel(progress, 'action.review'), '复习');
});

test('question prompts interpolate terms before and after unlocking', () => {
  const lockedProgress = {
    completedLessons: [],
    unlockedUiKeys: [],
    settings: { uiMode: 'dynamic' },
  };
  const unlockedProgress = {
    ...lockedProgress,
    completedLessons: ['app-ui-basics/questions-multiple-choice'],
  };

  assert.equal(uiLabel(lockedProgress, 'prompt.whatMeans', { term: '习' }), 'Vad betyder ”习”?');
  assert.equal(uiLabel(unlockedProgress, 'prompt.whatMeans', { term: '习' }), '习 是什么意思？ (Vad betyder ”习”?)');
  assert.equal(uiLabel(unlockedProgress, 'prompt.whichMeans', { term: 'öva' }), '哪个是“öva”的意思？ (Vilket betyder ”öva”?)');
});

test('question prompt parts mark the queried term for styling', () => {
  const lockedProgress = {
    completedLessons: [],
    unlockedUiKeys: [],
    settings: { uiMode: 'dynamic' },
  };
  const unlockedProgress = {
    ...lockedProgress,
    completedLessons: ['app-ui-basics/questions-multiple-choice'],
  };

  assert.deepEqual(uiLabelParts(lockedProgress, 'prompt.whichMeans', { term: 'vad betyder det?' }), [
    'Vilket betyder ”',
    { value: 'vad betyder det?' },
    '”?',
  ]);
  assert.deepEqual(uiLabelParts(unlockedProgress, 'prompt.whichMeans', { term: 'öva' }), [
    '哪个是“',
    { value: 'öva' },
    '”的意思？',
    { support: ['Vilket betyder ”', { value: 'öva' }, '”?'] },
  ]);
  assert.deepEqual(uiLabelParts(unlockedProgress, 'prompt.whatMeans', { term: '习' }), [
    { value: '习' },
    ' 是什么意思？',
    { support: ['Vad betyder ”', { value: '习' }, '”?'] },
  ]);
});

test('label parts keep unknown placeholders literal and unknown keys plain', () => {
  const progress = {
    completedLessons: [],
    unlockedUiKeys: [],
    settings: { uiMode: 'dynamic' },
  };

  assert.deepEqual(uiLabelParts(progress, 'status.correctStreak', {}), ['{count}', ' rätt i rad']);
  assert.deepEqual(uiLabelParts(progress, 'status.correctStreak', { count: 3 }), [{ value: '3' }, ' rätt i rad']);
  assert.deepEqual(uiLabelParts(progress, 'missing.key'), ['missing.key']);
});

test('UI labels interpolate dynamic values before and after unlocking', () => {
  const lockedProgress = {
    completedLessons: [],
    unlockedUiKeys: [],
    settings: { uiMode: 'dynamic' },
  };
  const unlockedProgress = {
    ...lockedProgress,
    completedLessons: ['app-ui-basics/correct-streak'],
  };

  assert.equal(uiLabel(lockedProgress, 'status.correctStreak', { count: 3 }), '3 rätt i rad');
  assert.equal(uiLabel(unlockedProgress, 'status.correctStreak', { count: 3 }), '连续答对 3 次 (3 rätt i rad)');
});
