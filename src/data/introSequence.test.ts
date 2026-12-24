import test from 'node:test';
import assert from 'node:assert/strict';
import {
  INTRO_FINAL_AUTO_CONTINUE_MS,
  INTRO_SLIDES,
  getIntroAutoContinueLabel,
  getIntroContinueLabel,
  getIntroLabel,
  getNextIntroStep,
  isFinalIntroSlide,
  shouldSkipIntroFromSearch,
} from './introSequence';

test('INTRO_SLIDES lists Gurus, Experts, Intermediates, Beginners, and All 16 Players in exact order', () => {
  assert.equal(INTRO_SLIDES.length, 5);
  assert.deepEqual(
    INTRO_SLIDES.map((s) => s.id),
    ['gurus', 'experts', 'intermediates', 'beginners', 'all_players']
  );
  assert.deepEqual(
    INTRO_SLIDES.map((s) => getIntroLabel(s, 'en')),
    ['Gurus', 'Experts', 'Intermediates', 'Beginners', 'All 16 Players']
  );
  assert.equal(INTRO_SLIDES[0].imageSrc, '/assets/aistudio/IMG_1201_721b9802.jpeg');
  assert.equal(INTRO_SLIDES[1].imageSrc, '/assets/aistudio/IMG_1203_4344a498.png');
  assert.equal(INTRO_SLIDES[2].imageSrc, '/assets/aistudio/IMG_1204_e35777e6.png');
  assert.equal(INTRO_SLIDES[3].imageSrc, '/assets/aistudio/IMG_1205_5e565dab.png');
  assert.equal(INTRO_SLIDES[4].imageSrc, '/assets/aistudio/IMG_1206_644a398e.png');
});

test('getNextIntroStep advances from logo through each slide and transitions cleanly to done after the final slide', () => {
  let step = getNextIntroStep({ phase: 'logo', slideIndex: 0 });
  assert.deepEqual(step, { phase: 'slides', slideIndex: 0 });
  assert.equal(isFinalIntroSlide(step.slideIndex), false);

  for (let expected = 1; expected < INTRO_SLIDES.length; expected++) {
    step = getNextIntroStep(step);
    assert.deepEqual(step, { phase: 'slides', slideIndex: expected });
  }

  assert.equal(isFinalIntroSlide(step.slideIndex), true);

  // Calling next after the final slide completes cleanly into the main app without restarting
  const finished = getNextIntroStep(step);
  assert.deepEqual(finished, { phase: 'done', slideIndex: INTRO_SLIDES.length - 1 });
  assert.deepEqual(getNextIntroStep(finished), finished);
});

test('10-second auto-continue constant, localized labels, and autostart query helper work correctly', () => {
  assert.equal(INTRO_FINAL_AUTO_CONTINUE_MS, 10_000);
  assert.equal(getIntroContinueLabel('en'), 'Continue');
  assert.equal(getIntroContinueLabel('fr'), 'Continuer');
  assert.equal(getIntroAutoContinueLabel('en', 10), 'Entering app automatically in 10s...');
  assert.equal(getIntroAutoContinueLabel('fr', 5), 'Entrée automatique dans 5 s...');
  assert.equal(shouldSkipIntroFromSearch('?autostart=1'), true);
  assert.equal(shouldSkipIntroFromSearch('?skipIntro=1'), true);
  assert.equal(shouldSkipIntroFromSearch(''), false);
});
