import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ADMIN_FEEDBACK_EMAIL,
  buildFeedbackMailtoHref,
  generateFeedbackDocId,
  isAdminFeedbackEmail,
  validateFeedbackInput,
} from './feedback';

test('validateFeedbackInput enforces required name, country, message length, and optional valid email', () => {
  assert.deepEqual(
    validateFeedbackInput({
      name: '   ',
      email: 'a@b.com',
      country: 'Canada',
      category: 'suggestion',
      message: 'Great card game!',
      appLang: 'en',
    }),
    { ok: false, errorCode: 'name_required' }
  );

  assert.deepEqual(
    validateFeedbackInput({
      name: 'Sophie',
      email: 'not-an-email',
      country: 'Canada',
      category: 'bug',
      message: 'Found a small display issue.',
      appLang: 'fr',
    }),
    { ok: false, errorCode: 'invalid_email' }
  );

  assert.deepEqual(
    validateFeedbackInput({
      name: 'Sophie',
      email: '',
      country: '   ',
      category: 'compliment',
      message: 'Love the Rimouski rules!',
      appLang: 'fr',
    }),
    { ok: false, errorCode: 'country_required' }
  );

  assert.deepEqual(
    validateFeedbackInput({
      name: 'Sophie',
      email: '',
      country: 'Canada',
      category: 'question',
      message: 'Hi',
      appLang: 'en',
    }),
    { ok: false, errorCode: 'message_too_short' }
  );

  const valid = validateFeedbackInput({
    name: '  Marc Tremblay  ',
    email: '  marc@example.com ',
    country: ' Canada ',
    category: 'suggestion',
    message: '  Really enjoyed playing with friends!  ',
    appLang: 'fr',
  });
  assert.equal(valid.ok, true);
  if (valid.ok) {
    assert.equal(valid.sanitized.name, 'Marc Tremblay');
    assert.equal(valid.sanitized.email, 'marc@example.com');
    assert.equal(valid.sanitized.country, 'Canada');
    assert.equal(valid.sanitized.message, 'Really enjoyed playing with friends!');
  }
});

test('isAdminFeedbackEmail only allows verified admin email and buildFeedbackMailtoHref encodes safely', () => {
  assert.equal(ADMIN_FEEDBACK_EMAIL, 'jginteractivegaming@gmail.com');
  assert.equal(isAdminFeedbackEmail('jginteractivegaming@gmail.com', true), true);
  assert.equal(isAdminFeedbackEmail('JGINTERACTIVEGAMING@GMAIL.COM', true), true);
  assert.equal(isAdminFeedbackEmail('gtherreault@hotmail.com', true), true);
  assert.equal(isAdminFeedbackEmail('jginteractivegaming@gmail.com', false), false);
  assert.equal(isAdminFeedbackEmail('someoneelse@gmail.com', true), false);
  assert.equal(isAdminFeedbackEmail(null, true), false);

  const id = generateFeedbackDocId();
  assert.match(id, /^[a-zA-Z0-9_-]{1,128}$/);

  const href = buildFeedbackMailtoHref(
    {
      name: 'Gilles & Friends',
      email: 'player@example.com',
      country: 'Canada',
      category: 'compliment',
      message: 'Awesome multiplayer!',
    },
    'en'
  );
  assert.ok(href.startsWith(`mailto:${ADMIN_FEEDBACK_EMAIL}?subject=`));
  assert.ok(href.includes(encodeURIComponent('Canada')));
  assert.ok(href.includes(encodeURIComponent('Awesome multiplayer!')));
});
