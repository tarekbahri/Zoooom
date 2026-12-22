import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildSafeMailtoHref,
  buildSafeWhatsAppHref,
  computeFeedbackMetrics,
  filterFeedbackMessages,
  recordLogoTap,
  resolveStudioGate,
  sanitizeAnnouncementText,
  sanitizeSupportEmail,
  sanitizeWhatsAppNumber,
  validateAdminPasscodeInput,
  validateFeedbackInput,
  type FeedbackMessageRecord,
} from './adminConfig';

test('resolveStudioGate enforces maintenance for visitors but lets unlocked admin through', () => {
  assert.equal(
    resolveStudioGate({ inStudio: false, maintenanceMode: false, isAdminUnlocked: false }),
    'landing'
  );
  assert.equal(
    resolveStudioGate({ inStudio: true, maintenanceMode: false, isAdminUnlocked: false }),
    'studio'
  );
  assert.equal(
    resolveStudioGate({ inStudio: false, maintenanceMode: true, isAdminUnlocked: false }),
    'maintenance'
  );
  assert.equal(
    resolveStudioGate({ inStudio: true, maintenanceMode: true, isAdminUnlocked: false }),
    'maintenance'
  );
  assert.equal(
    resolveStudioGate({ inStudio: true, maintenanceMode: true, isAdminUnlocked: true }),
    'studio'
  );
});

test('validateFeedbackInput enforces bounds and trims fields', () => {
  assert.equal(validateFeedbackInput({ message: '   ' }).errorCode, 'message_required');
  assert.equal(validateFeedbackInput({ message: 'hi' }).errorCode, 'message_too_short');
  assert.equal(
    validateFeedbackInput({ message: 'a'.repeat(2005) }).errorCode,
    'message_too_long'
  );
  assert.equal(
    validateFeedbackInput({ subject: 'x'.repeat(130), message: 'Valid body text' }).errorCode,
    'subject_too_long'
  );
  assert.equal(
    validateFeedbackInput({ sender: 's'.repeat(90), message: 'Valid body text' }).errorCode,
    'sender_too_long'
  );

  const ok = validateFeedbackInput({
    sender: '  Tarek  ',
    subject: '  Laser cue idea  ',
    message: '  Add fan mirror preset please!  ',
    category: 'suggestion',
  });
  assert.equal(ok.valid, true);
  assert.equal(ok.sender, 'Tarek');
  assert.equal(ok.subject, 'Laser cue idea');
  assert.equal(ok.message, 'Add fan mirror preset please!');
  assert.equal(ok.category, 'suggestion');
});

test('validateAdminPasscodeInput validates min and max lengths', () => {
  assert.equal(validateAdminPasscodeInput('').errorCode, 'passcode_required');
  assert.equal(validateAdminPasscodeInput('12345').errorCode, 'passcode_too_short');
  assert.equal(validateAdminPasscodeInput('x'.repeat(129)).errorCode, 'passcode_too_long');
  assert.equal(validateAdminPasscodeInput('valid-pass-123').valid, true);
});

test('sanitizeAnnouncementText collapses whitespace and caps length', () => {
  assert.equal(sanitizeAnnouncementText('  Hello   world \n test  '), 'Hello world test');
  assert.equal(sanitizeAnnouncementText('a'.repeat(600)).length, 500);
});

test('safe contact URL builders reject unsafe inputs and encode query params', () => {
  assert.equal(sanitizeSupportEmail('javascript:alert(1)'), '');
  assert.equal(sanitizeSupportEmail('USER@Example.com'), 'user@example.com');
  assert.equal(
    buildSafeMailtoHref({
      email: 'tarekbahri706@gmail.com',
      subject: 'Hello & Test',
      body: 'Line 1\nLine 2',
    }),
    'mailto:tarekbahri706@gmail.com?subject=Hello%20%26%20Test&body=Line%201%0ALine%202'
  );
  assert.equal(buildSafeMailtoHref({ email: 'not-an-email' }), null);

  assert.equal(sanitizeWhatsAppNumber('+216 22 333 444'), '21622333444');
  assert.equal(sanitizeWhatsAppNumber('123'), '');
  assert.equal(
    buildSafeWhatsAppHref({ phone: '+216 22 333 444', text: 'Hi CDBPRO' }),
    'https://wa.me/21622333444?text=Hi%20CDBPRO'
  );
  assert.equal(buildSafeWhatsAppHref({ phone: 'abc' }), null);
});

test('recordLogoTap triggers only on 3 rapid taps within the time window', () => {
  let state = { timestamps: [] as number[] };
  let res = recordLogoTap(state, 1000, 3, 900);
  assert.equal(res.triggered, false);
  state = res.nextState;

  res = recordLogoTap(state, 1300, 3, 900);
  assert.equal(res.triggered, false);
  state = res.nextState;

  // Third tap outside window resets oldest tap
  res = recordLogoTap(state, 2000, 3, 900);
  assert.equal(res.triggered, false);
  state = res.nextState;

  // One more rapid tap completes 3 within 900ms (1300, 2000, 2150)
  res = recordLogoTap(state, 2150, 3, 900);
  assert.equal(res.triggered, true);
  assert.equal(res.nextState.timestamps.length, 0);
});

test('filterFeedbackMessages and computeFeedbackMetrics summarize statuses accurately', () => {
  const list: FeedbackMessageRecord[] = [
    {
      id: '1',
      sender: 'Karim',
      subject: 'Fog density',
      message: 'Please boost haze presets.',
      category: 'suggestion',
      status: 'pending',
      created_at: '2026-12-08T10:00:00.000Z',
    },
    {
      id: '2',
      sender: '',
      subject: 'Audio sync',
      message: 'Worked great on Chrome.',
      category: 'other',
      status: 'resolved',
      created_at: '2026-12-08T09:00:00.000Z',
    },
  ];
  assert.deepEqual(computeFeedbackMetrics(list), { total: 2, pending: 1, resolved: 1 });
  assert.equal(filterFeedbackMessages(list, '', 'pending').length, 1);
  assert.equal(filterFeedbackMessages(list, 'chrome', 'all').length, 1);
  assert.equal(filterFeedbackMessages(list, 'karim', 'resolved').length, 0);
});
