// "How to play" screen, opened from the title menu: one step at a time, each with a short video
// played with the real rules (tutorial/demos.js) and one key phrase. Dots show the progress (a
// click jumps to a step); Next goes on (and on the last step, back to the menu to play); Back or
// Esc return to the title. The screen is HTML in index.html (data-screen="tutorial").

import { URCHINS, VIEW } from '../config.js';
import { createView } from '../core/canvas.js';
import { createDemoPainter } from './demo-render.js';
import { DEMO_STEPS, TRIAL_GOAL, createDemo, hasEffectText, stepDemo, stepGroup, stepTrialKind } from './demos.js';

/** @param {import('../main.js').Game} game */
export function createTutorialScene(game) {
  const root = /** @type {HTMLElement} */ (document.querySelector('[data-screen="tutorial"]'));
  const canvas = /** @type {HTMLCanvasElement} */ (root.querySelector('[data-tutorial-video]'));
  const prev = /** @type {HTMLButtonElement} */ (root.querySelector('[data-action="tutorial-prev"]'));
  const next = /** @type {HTMLButtonElement} */ (root.querySelector('[data-action="tutorial-next"]'));
  const dotsBox = /** @type {HTMLElement} */ (root.querySelector('[data-tutorial-dots]'));
  const video = createView({ canvas, width: VIEW.width, height: VIEW.height });
  const painter = createDemoPainter(game.t);
  let step = 0;
  let demo = createDemo(DEMO_STEPS[step], 1);

  // One dot per step (a gap between the basics, the trials and the cards); a click jumps there.
  // Plain spans, not buttons: the arrow keys and the gamepad move between Previous and Next only.
  const dots = DEMO_STEPS.map((id, i) => {
    const dot = document.createElement('span');
    dot.className = 'dot';
    dot.dataset.action = 'tutorial-go';
    dot.dataset.step = String(i);
    if (i > 0 && stepGroup(id) !== stepGroup(DEMO_STEPS[i - 1])) dot.classList.add('group-start');
    return dot;
  });
  dotsBox.replaceChildren(...dots);

  const isLast = () => step === DEMO_STEPS.length - 1;

  /** Show a step: its video from the start and its texts. @param {number} index */
  function show(index) {
    step = Math.min(Math.max(index, 0), DEMO_STEPS.length - 1);
    demo = createDemo(DEMO_STEPS[step], game.rng.int(1, 1e9), game.t('tutorial.you'));
    painter.reset();
    // No "Previous" on the first step; on the last one "Next" becomes "Let's play!".
    prev.disabled = step === 0;
    next.dataset.i18n = isLast() ? 'tutorial.play' : 'tutorial.next';
    if (!(document.activeElement instanceof HTMLButtonElement) || document.activeElement.disabled || !root.contains(document.activeElement)) next.focus();
    renderTexts();
  }

  function renderTexts() {
    const id = DEMO_STEPS[step];
    const kind = stepTrialKind(id);
    // A trial's step: its name and, in a few words, what to do. The race step before them
    // says what they all share (win the krill, fast) and, in a note, when trials happen.
    game.ui.set('tutorial-step-title', kind ? game.t('tutorial.trial-title', { name: game.t(`trial.${kind}.name`) }) : game.t(`tutorial.step.${id}.title`, { goal: TRIAL_GOAL }));
    game.ui.set('tutorial-step-text', game.t(kind ? `tutorial.trial.${kind}` : `tutorial.step.${id}.text`, { sting: URCHINS.damage * 100 }));
    // The attacks and the urchins: what a hit does, in its own line.
    game.ui.set('tutorial-step-detail', id === 'race' ? game.t('tutorial.trials.note') : hasEffectText(id) ? game.t(`tutorial.step.${id}.effect`) : '');
    next.textContent = game.t(next.dataset.i18n ?? 'tutorial.next');
    dots.forEach((dot, i) => {
      dot.classList.toggle('done', i < step);
      if (i === step) dot.setAttribute('aria-current', 'step');
      else dot.removeAttribute('aria-current');
      dot.title = game.t('tutorial.step-label', { n: i + 1, total: DEMO_STEPS.length });
    });
  }

  game.i18n.onChange(renderTexts);

  return {
    name: 'tutorial',
    actions: {
      'tutorial-open': () => game.scenes.switch(game.sceneList.tutorial),
      'tutorial-prev': () => show(step - 1),
      'tutorial-next': () => (isLast() ? game.scenes.switch(game.sceneList.title) : show(step + 1)),
      'tutorial-go': (/** @type {HTMLElement} */ dot) => show(Number(dot.dataset.step))
    },
    enter() {
      game.ui.show('tutorial');
      video.resize(); // the screen was hidden: now its video box has a size
      show(0);
      next.focus(); // Enter goes forward from the start
    },
    exit() {
      game.ui.show(null);
    },
    /** @param {number} dt */
    update(dt) {
      if (game.input.pressed('pause')) {
        game.scenes.switch(game.sceneList.title);
        return;
      }
      game.ui.navigate(game.input);
      const { events, restarted, cut } = stepDemo(demo, dt);
      if (restarted || cut) painter.reset();
      painter.feed(demo, events, dt);
    },
    render(/** @type {CanvasRenderingContext2D} */ ctx) {
      ctx.fillStyle = VIEW.background;
      ctx.fillRect(0, 0, VIEW.width, VIEW.height);
      painter.draw(video.ctx, demo);
    },
    debugState: () => ({ tutorialStep: DEMO_STEPS[step], demoTime: demo.time })
  };
}
