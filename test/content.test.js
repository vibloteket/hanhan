import test from 'node:test';
import assert from 'node:assert/strict';
import { packs, allItems, getLesson, lessonItemsForRevision, lessonKey, lessonNeedsUpdate, lessonUiKeysForRevision } from '../src/content/packs.js';
import { uiTermByKey } from '../src/content/uiTerms.js';

test('all content items have required fields and unique IDs', () => {
  const ids = new Set();
  for (const item of allItems) {
    assert.ok(item.id, 'item id is required');
    assert.ok(item.sv, `${item.id} needs sv`);
    assert.ok(item.hanzi, `${item.id} needs hanzi`);
    assert.ok(item.pinyin, `${item.id} needs pinyin`);
    assert.equal(ids.has(item.id), false, `duplicate item id: ${item.id}`);
    ids.add(item.id);
  }
});

test('getLesson includes item pack and lesson context', () => {
  const lesson = getLesson('app-ui-basics', 'review-actions');
  assert.ok(lesson.items.length > 0);
  assert.equal(lesson.items[0].packId, 'app-ui-basics');
  assert.equal(lesson.items[0].lessonId, 'review-actions');
});

test('lesson keys are unique and lessons have items', () => {
  const keys = new Set();
  for (const pack of packs) {
    assert.ok(pack.id, 'pack id is required');
    for (const lesson of pack.lessons) {
      const key = lessonKey(pack.id, lesson.id);
      assert.equal(keys.has(key), false, `duplicate lesson key: ${key}`);
      assert.ok(lesson.items.length > 0, `${key} must have items`);
      keys.add(key);
    }
  }
});

test('lesson distractor exclusions contain two distinct item IDs from that lesson', () => {
  for (const pack of packs) {
    for (const lesson of pack.lessons) {
      const itemIds = new Set(lesson.items.map((item) => item.id));
      for (const pair of lesson.distractorExclusions || []) {
        assert.equal(pair.length, 2, `${pack.id}/${lesson.id} distractor exclusion must be a pair`);
        assert.notEqual(pair[0], pair[1], `${pack.id}/${lesson.id} cannot exclude an item from itself`);
        for (const id of pair) {
          assert.ok(itemIds.has(id), `${pack.id}/${lesson.id} distractor exclusion references missing item ${id}`);
        }
      }
    }
  }
});

test('lesson revisions expose only newly added content and UI keys', () => {
  const lesson = packs.flatMap((pack) => pack.lessons.map((entry) => ({ ...entry, packId: pack.id })))
    .find((entry) => entry.id === 'settings-license-contact');
  const legacyProgress = {
    completedLessons: [lessonKey(lesson.packId, lesson.id)],
    lessonMeta: { [lessonKey(lesson.packId, lesson.id)]: { revision: 1 } },
  };
  assert.equal(lessonNeedsUpdate({ completedLessons: [], lessonMeta: {} }, lesson), false, 'untouched lessons are new, not updated');
  assert.equal(lessonNeedsUpdate(legacyProgress, lesson), true);
  assert.deepEqual(lessonItemsForRevision(lesson, 1).map((item) => item.id), [
    'ui-source-char', 'ui-code-char', 'ui-code', 'ui-source-code',
  ]);
  assert.equal(lessonUiKeysForRevision(lesson, 1).includes('term.sourceCode'), false);
  assert.equal(lessonUiKeysForRevision(lesson, 2).includes('term.sourceCode'), true);
});

test('continue lesson revision teaches dynamic updated-lesson labels', () => {
  const lesson = packs.find((pack) => pack.id === 'app-ui-basics')?.lessons
    .find((candidate) => candidate.id === 'continue-lesson');

  assert.equal(lesson.revision, 3);
  assert.deepEqual(lessonItemsForRevision(lesson, 1).map((item) => item.hanzi), ['复习完成', '补', '补充', '内', '内容', '新内容']);
  assert.deepEqual(lessonItemsForRevision(lesson, 2).map((item) => item.hanzi), ['复习完成']);
  assert.deepEqual(lessonUiKeysForRevision(lesson, 1).filter((key) => ['action.supplement', 'status.newContent', 'review.complete'].includes(key)), []);
  assert.equal(lessonUiKeysForRevision(lesson, 2).includes('action.supplement'), true);
  assert.equal(lessonUiKeysForRevision(lesson, 2).includes('status.newContent'), true);
  assert.equal(lessonUiKeysForRevision(lesson, 2).includes('review.complete'), false);
  assert.equal(lessonUiKeysForRevision(lesson, 3).includes('review.complete'), true);
});

test('answers lesson revision teaches and unlocks the dont-know action', () => {
  const lesson = packs.find((pack) => pack.id === 'app-ui-basics')?.lessons
    .find((candidate) => candidate.id === 'answers-feedback');

  assert.equal(lesson.revision, 2);
  assert.deepEqual(lessonItemsForRevision(lesson, 1).map((item) => item.hanzi), ['我', '不', '知', '知道', '我不知道']);
  assert.equal(lessonItemsForRevision(lesson, 1).at(-1).uiKey, 'action.dontKnow');
  assert.equal(lessonUiKeysForRevision(lesson, 1).includes('action.dontKnow'), false);
  assert.equal(lessonUiKeysForRevision(lesson, 2).includes('action.dontKnow'), true);
});

test('review action and heading share one study item', () => {
  const lesson = packs.find((pack) => pack.id === 'app-ui-basics')?.lessons
    .find((candidate) => candidate.id === 'review-actions');
  const reviewItems = lesson.items.filter((item) => item.hanzi === '复习');

  assert.equal(reviewItems.length, 1);
  assert.equal(reviewItems[0].id, 'ui-review');
  assert.deepEqual(reviewItems[0].uiKeys, ['action.review', 'review.title']);
});

test('the Repetera supplement adds only the extra-pass phrase', () => {
  const lesson = getLesson('app-ui-basics', 'review-actions');
  assert.equal(lesson.revision, 2);
  assert.deepEqual(lessonItemsForRevision(lesson, 0).map((item) => item.hanzi), ['习', '复习', '再复习一轮']);
  const [phrase, ...rest] = lessonItemsForRevision(lesson, 1);
  assert.deepEqual(rest, []);
  assert.equal(phrase.uiKey, 'action.nextReviewPass');
  assert.equal(phrase.hanzi, uiTermByKey[phrase.uiKey].zh);
  assert.equal(phrase.pinyin, uiTermByKey[phrase.uiKey].pinyin);
  assert.equal(lessonUiKeysForRevision(lesson, 1).includes(phrase.uiKey), false);
  assert.equal(lessonUiKeysForRevision(lesson, 2).includes(phrase.uiKey), true);
});

test('correct streak lesson follows known answer and correct components', () => {
  const lessons = packs.find((pack) => pack.id === 'app-ui-basics')?.lessons || [];
  const streakIndex = lessons.findIndex((lesson) => lesson.id === 'correct-streak');
  const answerIndex = lessons.findIndex((lesson) => lesson.id === 'answers-feedback');
  const listIndex = lessons.findIndex((lesson) => lesson.id === 'word-list-status');
  const lesson = lessons[streakIndex];

  assert.ok(answerIndex >= 0 && answerIndex < streakIndex, '答 should be taught before the streak phrase');
  assert.ok(listIndex >= 0 && listIndex < streakIndex, 'the streak lesson should follow the word-list lesson');
  assert.deepEqual(lesson.items.map((item) => item.hanzi), ['连续', '次', '连续答对 3 次']);
  assert.equal(lesson.items.at(-1).uiKey, 'status.correctStreak');
});

test('ambiguous building-block characters can opt out of free hanzi typing', () => {
  const buildingBlock = allItems.find((item) => item.id === 'ui-practice-study-char');
  const standaloneWord = allItems.find((item) => item.id === 'ui-practice');
  assert.equal(buildingBlock.hanzi, '习');
  assert.equal(buildingBlock.allowHanziTyping, false);
  assert.notEqual(standaloneWord.allowHanziTyping, false);
});

test('synonymous completion building block opts out of free hanzi typing', () => {
  const buildingBlock = allItems.find((item) => item.id === 'ui-complete-char1');
  const standaloneWord = allItems.find((item) => item.id === 'ui-complete');
  assert.equal(buildingBlock.hanzi, '完');
  assert.equal(buildingBlock.allowHanziTyping, false);
  assert.equal(standaloneWord.hanzi, '完成');
  assert.notEqual(standaloneWord.allowHanziTyping, false);
});

test('word-list UI lessons teach skill labels and status terms in order', () => {
  const lessons = packs.find((pack) => pack.id === 'app-ui-basics')?.lessons || [];
  const skillLesson = lessons.find((lesson) => lesson.id === 'meaning-hanzi-pinyin');
  const statusLesson = lessons.find((lesson) => lesson.id === 'search-card-status');

  assert.ok(skillLesson, 'skill-label lesson should exist');
  assert.deepEqual(skillLesson.items.map((item) => item.hanzi), ['意', '意思', '字', '汉字', '拼', '音', '拼音']);
  assert.deepEqual(skillLesson.unlocksUiKeys, ['term.meaning', 'term.hanzi', 'term.pinyin']);
  assert.ok(statusLesson, 'search/status lesson should exist');
  assert.ok(statusLesson.items.some((item) => item.hanzi === '搜索词表' && item.uiKey === 'action.searchWordList'));
  assert.ok(statusLesson.items.some((item) => item.hanzi === '强' && item.uiKey === 'status.strong'));
  assert.ok(statusLesson.items.some((item) => item.hanzi === '新 / 弱' && item.uiKey === 'status.newWeak'));
  assert.ok(statusLesson.items.some((item) => item.hanzi === '现在' && item.uiKey === 'status.now'));
});

test('date lesson teaches only markers used by UI dates', () => {
  const lesson = packs.find((pack) => pack.id === 'app-ui-basics')?.lessons
    .find((candidate) => candidate.id === 'dates-in-ui');
  assert.ok(lesson, 'date lesson should exist');
  assert.deepEqual(lesson.items.map((item) => item.hanzi), ['月', '日']);
  assert.equal(lesson.items.some((item) => /[零二三四五六七八九十点分年号]/u.test(item.hanzi)), false, 'future number and spoken-time content must wait');
});

test('question-card lesson teaches both prompts and multiple choice', () => {
  const lesson = packs.find((pack) => pack.id === 'app-ui-basics')?.lessons
    .find((candidate) => candidate.id === 'questions-multiple-choice');
  assert.ok(lesson, 'question-card lesson should exist');
  assert.deepEqual(lesson.unlocksUiKeys, ['exercise.multipleChoice', 'prompt.whatMeans', 'prompt.whichMeans']);
  assert.ok(lesson.items.some((item) => item.hanzi === '是什么意思？' && item.uiKey === 'prompt.whatMeans'));
  assert.ok(lesson.items.some((item) => item.hanzi === '哪个是它的意思？' && item.uiKey === 'prompt.whichMeans'));
  assert.ok(lesson.items.some((item) => item.hanzi === '选择题' && item.uiKey === 'exercise.multipleChoice'));
});

test('Chinese typing lesson follows question and hanzi terminology and teaches its UI', () => {
  const lessons = packs.find((pack) => pack.id === 'app-ui-basics')?.lessons || [];
  const typingIndex = lessons.findIndex((lesson) => lesson.id === 'type-chinese');
  const questionsIndex = lessons.findIndex((lesson) => lesson.id === 'questions-multiple-choice');
  const hanziIndex = lessons.findIndex((lesson) => lesson.id === 'meaning-hanzi-pinyin');
  const lesson = lessons[typingIndex];

  assert.ok(typingIndex > questionsIndex, '题 should be taught before 题型');
  assert.ok(typingIndex > hanziIndex, '汉字 should be taught before 输入汉字');
  assert.equal(lesson.revision, 2);
  assert.deepEqual(lesson.unlocksUiKeys, ['exercise.newType', 'exercise.typeHanzi', 'action.enable', 'action.notNow', 'prompt.typePinyin', 'prompt.typeHanzi']);
  assert.deepEqual(lesson.items.filter((item) => item.uiKey).map((item) => item.hanzi), ['新题型', '输入汉字', '启用', '暂不启用', '输入它的拼音', '输入它的汉字']);
  assert.deepEqual(lessonItemsForRevision(lesson, 1).map((item) => item.hanzi), ['输入它的拼音', '输入它的汉字']);
  assert.equal(lessonUiKeysForRevision(lesson, 1).includes('prompt.typePinyin'), false);
  assert.equal(lessonUiKeysForRevision(lesson, 2).includes('prompt.typePinyin'), true);
  assert.equal(lessonUiKeysForRevision(lesson, 2).includes('prompt.typeHanzi'), true);
});

test('personal bonus teaches dream, surname Liu, and Liu Meng in order', () => {
  const lesson = packs.find((pack) => pack.id === 'personal-bonus')?.lessons
    .find((candidate) => candidate.id === 'liu-meng');
  assert.ok(lesson, 'personal bonus lesson should exist');
  assert.deepEqual(lesson.items.map((item) => item.hanzi), ['梦', '刘', '刘梦']);
  assert.equal(lesson.items[0].sv, 'dröm');
  assert.match(lesson.items[1].sv, /efternamn/);
  assert.match(lesson.items[2].notesSv, /min frus namn/);
});

test('UI content references existing UI terms', () => {
  for (const pack of packs) {
    for (const lesson of pack.lessons) {
      for (const key of lesson.unlocksUiKeys || []) {
        assert.ok(uiTermByKey[key], `${pack.id}/${lesson.id} unlocks missing ui key ${key}`);
      }
      for (const item of lesson.items) {
        for (const key of item.uiKeys || (item.uiKey ? [item.uiKey] : [])) {
          assert.ok(uiTermByKey[key], `${item.id} references missing UI key ${key}`);
        }
      }
    }
  }
});

test('lessons unlock only UI terms taught by that lesson', () => {
  for (const pack of packs) {
    for (const lesson of pack.lessons) {
      const itemUiKeys = new Set(lesson.items.flatMap((item) => item.uiKeys || (item.uiKey ? [item.uiKey] : [])));
      for (const key of lesson.unlocksUiKeys || []) {
        assert.ok(itemUiKeys.has(key), `${pack.id}/${lesson.id} unlocks ${key} without a matching lesson item`);
      }
    }
  }
});

test('multi-character items build on an earlier learned component', () => {
  for (const pack of packs) {
    const seenHanzi = new Set();
    for (const lesson of pack.lessons) {
      for (const item of lesson.items) {
        if (Array.from(item.hanzi).length > 1) {
          assert.ok(item.components?.length, `${item.id} (${item.hanzi}) needs components`);
          assert.ok(
            item.components.some((component) => seenHanzi.has(component.hanzi)),
            `${item.id} (${item.hanzi}) should reference at least one earlier component`
          );
        }
        seenHanzi.add(item.hanzi);
      }
    }
  }
});


test('the 要复习 study card explains 要 without changing the queue labels', () => {
  const item = allItems.find((candidate) => candidate.id === 'ui-due');
  assert.equal(item.sv, 'behöver repeteras');
  assert.match(item.notesSv, /要 betyder här ”behöva” eller ”ska”/);
  assert.equal(uiTermByKey[item.uiKey].sv, 'Att repetera');
  assert.equal(uiTermByKey['review.totalDue'].sv, '{count} att repetera totalt');
});

test('learning meanings do not smuggle UI context into 已学', () => {
  const item = allItems.find((candidate) => candidate.id === 'ui-learned-cards');
  assert.ok(item, 'ui-learned-cards should exist');
  assert.equal(item.hanzi, '已学');
  assert.match(item.sv, /studerat|avklarat/);
  assert.doesNotMatch(item.sv, /kort/i, '已学 should not teach that “card” is part of the Chinese term');
  assert.equal(uiTermByKey['status.learnedCards'].sv, 'lärda kort', 'the Swedish UI label can remain contextual');
});
