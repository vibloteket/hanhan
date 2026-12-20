import { html } from '../html.js';
import { useEffect, useRef, useState } from 'preact/hooks';
import { allItems, itemById } from '../content/packs.js';
import { canTypeHanzi, dueCards, updateCard } from '../srs.js';
import { answerReviewQueue, createReviewQueue, groupHanziTypingLast, reviewProgressLabel } from '../reviewQueue.js';
import { Button } from '../components/Button.js';
import { UiText } from '../components/UiText.js';
import { ExerciseCard } from '../components/ExerciseCard.js';

export function ReviewScreen({ progress, setProgress, go }) {
  const [queue, setQueue] = useState(() => createReviewQueue(progress, allItems));
  const [passSize, setPassSize] = useState(queue.length);
  const [deferredCount, setDeferredCount] = useState(0);
  const [typingPromptHandled, setTypingPromptHandled] = useState(false);
  const [hanziBlockStarted, setHanziBlockStarted] = useState(false);
  // Keep the exercise context stable until the pass ends.
  const pendingCards = useRef({});
  const homeButtonRef = useRef(null);
  const currentEntry = queue[0];
  const currentItem = currentEntry ? itemById[currentEntry.itemId] : null;
  const hanziEntries = queue.filter((entry) => entry.kind === 'type-hanzi');
  const showHanziTransition = currentEntry?.kind === 'type-hanzi' && !hanziBlockStarted;
  const canOfferHanziTyping = progress.settings.hanziTyping === null
    && progress.completedLessons.length >= 2
    && queue.some((entry) => entry.skill === 'recall-hanzi'
      && (progress.cards[entry.cardId]?.correctStreak || 0) >= 2
      && canTypeHanzi(itemById[entry.itemId], allItems));

  function flushPass() {
    const updates = pendingCards.current;
    if (!Object.keys(updates).length) return;
    pendingCards.current = {};
    setProgress((currentProgress) => ({
      ...currentProgress,
      cards: { ...currentProgress.cards, ...updates },
    }));
  }

  useEffect(() => flushPass, []);

  useEffect(() => {
    if (passSize && !currentEntry) homeButtonRef.current?.focus();
  }, [passSize, currentEntry]);

  const hasMoreDue = !currentEntry && dueCards(progress, allItems).length > 0;

  function startNextPass() {
    const nextQueue = createReviewQueue(progress, allItems);
    if (!nextQueue.length) return;
    setQueue(nextQueue);
    setPassSize(nextQueue.length);
    setDeferredCount(0);
    setHanziBlockStarted(false);
    window.scrollTo({ top: 0 });
  }

  function chooseHanziTyping(enabled) {
    setTypingPromptHandled(true);
    if (enabled) {
      setQueue((currentQueue) => {
        const updatedQueue = groupHanziTypingLast(currentQueue.map((entry) =>
          entry.skill === 'recall-hanzi'
            && (progress.cards[entry.cardId]?.correctStreak || 0) >= 2
            && canTypeHanzi(itemById[entry.itemId], allItems)
            ? { ...entry, kind: 'type-hanzi' }
            : entry
        ));
        return updatedQueue;
      });
    }
    setProgress((currentProgress) => ({
      ...currentProgress,
      settings: { ...currentProgress.settings, hanziTyping: enabled },
    }));
  }

  function answer(result) {
    if (!currentEntry || !currentItem) return;
    const oldCard = pendingCards.current[currentEntry.cardId] || progress.cards[currentEntry.cardId];
    const cardResult = result.correct && (currentEntry.attempts || 0) > 0 ? { ...result, hard: true } : result;
    const updated = updateCard(oldCard, cardResult);
    pendingCards.current[currentEntry.cardId] = updated;
    if (!result.correct && (currentEntry.attempts || 0) === 0) {
      setDeferredCount((value) => value + 1);
    }
    const nextQueue = answerReviewQueue(queue, result);
    setQueue(nextQueue);
    if (!nextQueue.length) flushPass();
  }

  return html`
    <section class="screen lesson-screen">
      <div class="focus-top-row">
        <button class="brand-mark mini" onClick=${() => go('home')} aria-label="Hem"><img src="./assets/icons/icon.svg?v=84" alt="" /></button>
        <${Button} progress=${progress} labelKey="action.back" kind="ghost" onClick=${() => go('home')} />
        <span class="focus-spacer"></span>
        <span class="pill">${reviewProgressLabel(passSize - queue.length, queue.length)}</span>
      </div>
      <h1><${UiText} progress=${progress} id="review.title" /></h1>

      ${canOfferHanziTyping && !typingPromptHandled ? html`
        <section class="exercise-card intro-card">
          <div class="eyebrow"><${UiText} progress=${progress} id="exercise.newType" /></div>
          <h2><${UiText} progress=${progress} id="exercise.typeHanzi" /></h2>
          <p>Skriv ordets pinyin med ett kinesiskt tangentbord och välj rätt kinesiska tecken. Exempel: skriv <strong>wo</strong> och välj <strong class="hanzi">我</strong>.</p>
          <p>Skrivfrågorna kommer sist i repetitionen, så att du slipper växla tangentbord mellan varje fråga. Du kan ändra valet senare i Inställningar.</p>
          <div class="settings-actions">
            <button class="button" onClick=${() => chooseHanziTyping(true)}><${UiText} progress=${progress} id="action.enable" /></button>
            <button class="button secondary" onClick=${() => chooseHanziTyping(false)}><${UiText} progress=${progress} id="action.notNow" /></button>
          </div>
        </section>
      ` : showHanziTransition ? html`
        <section class="exercise-card hanzi-transition-card">
          <div class="eyebrow"><${UiText} progress=${progress} id="exercise.typeHanzi" /></div>
          <h2>Byt till kinesiskt tangentbord</h2>
          <p>Nu börjar teckenblocket. De återstående ${hanziEntries.length} ${hanziEntries.length === 1 ? 'frågan besvaras' : 'frågorna besvaras'} med kinesiska tecken.</p>
          <p class="typing-transition-example">Skriv pinyin och välj tecknen: <strong>fuxi → <span class="hanzi">复习</span></strong></p>
          <${Button} progress=${progress} labelKey="action.continue" onClick=${() => setHanziBlockStarted(true)} />
        </section>
      ` : !passSize ? html`
        <section class="exercise-card complete-card">
          <h2>Inget att repetera just nu</h2>
          <p>Gör en ny lektion eller kom tillbaka senare.</p>
          <${Button} progress=${progress} labelKey="nav.home" onClick=${() => go('home')} />
        </section>
      ` : currentEntry && currentItem ? html`
        <${ExerciseCard}
          progress=${progress}
          step=${{ kind: currentEntry.kind, item: currentItem }}
          onAnswer=${answer}
        />
      ` : html`
        <section class="exercise-card complete-card">
          <h2><${UiText} progress=${progress} id=${hasMoreDue || deferredCount ? 'review.passComplete' : 'review.complete'} /></h2>
          <p>${deferredCount ? `${deferredCount} svåra kort får förtur när de är redo igen.` : 'Bra jobbat.'}</p>
          ${hasMoreDue ? html`<${Button} progress=${progress} labelKey="action.nextReviewPass" onClick=${startNextPass} />` : null}
          <${Button} buttonRef=${homeButtonRef} progress=${progress} labelKey="nav.home" kind=${hasMoreDue ? 'secondary' : 'primary'} onClick=${() => go('home')} />
        </section>
      `}
    </section>
  `;
}
