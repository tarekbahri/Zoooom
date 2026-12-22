import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { LocalAdminStore, extractBearerToken } from './adminStore';

function createTempStorePath(): { dir: string; file: string } {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cdbpro-admin-test-'));
  return { dir, file: path.join(dir, 'admin-state.json') };
}

test('first-run passcode setup hashes with scrypt, locks second setup, and unlocks across reload', () => {
  const { dir, file } = createTempStorePath();
  try {
    let clock = 1_700_000_000_000;
    const store = new LocalAdminStore({ dataFilePath: file, now: () => clock });
    assert.deepEqual(store.getAuthStatus(), { configured: false, source: 'unconfigured' });

    const shortFail = store.setupPasscode('abc');
    assert.equal(shortFail.ok, false);

    const demoPass = 'owner-secret-demo-99';
    const setupRes = store.setupPasscode(demoPass);
    assert.equal(setupRes.ok, true);
    if (!setupRes.ok) return;
    assert.equal(store.verifySessionToken(setupRes.token), true);

    // Ensure plaintext password is never written to disk
    const rawDisk = fs.readFileSync(file, 'utf8');
    assert.equal(rawDisk.includes(demoPass), false);

    // Second setup attempt must be blocked (409)
    const secondSetup = store.setupPasscode('another-secret-88');
    assert.equal(secondSetup.ok, false);
    if (!secondSetup.ok) assert.equal(secondSetup.status, 409);

    // Reload from disk and verify unlock + wrong password rejection
    const reloaded = new LocalAdminStore({ dataFilePath: file, now: () => clock });
    assert.deepEqual(reloaded.getAuthStatus(), { configured: true, source: 'stored' });
    assert.equal(reloaded.unlockWithPasscode('wrong-pass').ok, false);

    const unlocked = reloaded.unlockWithPasscode(demoPass);
    assert.equal(unlocked.ok, true);
    if (!unlocked.ok) return;
    assert.equal(reloaded.verifySessionToken(unlocked.token), true);

    // Revoke session token
    reloaded.revokeSessionToken(unlocked.token);
    assert.equal(reloaded.verifySessionToken(unlocked.token), false);

    // Change passcode flow
    const changed = reloaded.changePasscode({
      currentPasscode: demoPass,
      nextPasscode: 'rotated-secret-42',
    });
    assert.equal(changed.ok, true);
    assert.equal(reloaded.unlockWithPasscode(demoPass).ok, false);
    assert.equal(reloaded.unlockWithPasscode('rotated-secret-42').ok, true);

    // Expired token rejected after TTL
    const timed = reloaded.unlockWithPasscode('rotated-secret-42');
    assert.equal(timed.ok, true);
    if (!timed.ok) return;
    clock += 9 * 60 * 60 * 1000;
    assert.equal(reloaded.verifySessionToken(timed.token), false);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('ADMIN_PASSCODE env override takes precedence over claimed hash and blocks setup/change', () => {
  const { dir, file } = createTempStorePath();
  try {
    const first = new LocalAdminStore({ dataFilePath: file });
    assert.equal(first.setupPasscode('claimed-first-11').ok, true);

    const overridden = new LocalAdminStore({
      dataFilePath: file,
      envPasscode: 'env-override-secret',
    });
    assert.deepEqual(overridden.getAuthStatus(), { configured: true, source: 'env' });
    assert.equal(overridden.unlockWithPasscode('claimed-first-11').ok, false);
    assert.equal(overridden.unlockWithPasscode('env-override-secret').ok, true);
    assert.equal(overridden.setupPasscode('cannot-claim').ok, false);
    assert.equal(
      overridden.changePasscode({
        currentPasscode: 'env-override-secret',
        nextPasscode: 'blocked-change',
      }).ok,
      false
    );
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('settings and feedback message CRUD persist cleanly', () => {
  const { dir, file } = createTempStorePath();
  try {
    const store = new LocalAdminStore({ dataFilePath: file });
    const updated = store.updateSettings({
      announcement: '  New laser update tonight!  ',
      maintenance_mode: true,
      support_email: 'tarekbahri706@gmail.com',
      support_whatsapp: '+216 20 111 222',
    });
    assert.equal(updated.ok, true);
    if (updated.ok) {
      assert.equal(updated.settings.announcement, 'New laser update tonight!');
      assert.equal(updated.settings.maintenance_mode, true);
      assert.equal(updated.settings.support_whatsapp, '21620111222');
    }

    const created = store.createMessage({
      sender: 'Amine',
      subject: 'LED wall curve',
      message: 'Could we add a 360 cylinder preset?',
      category: 'suggestion',
    });
    assert.equal(created.ok, true);
    if (!created.ok) return;

    const resolved = store.updateMessageStatus(created.item.id, 'resolved');
    assert.equal(resolved.ok, true);
    if (resolved.ok) assert.equal(resolved.item.status, 'resolved');

    const reloaded = new LocalAdminStore({ dataFilePath: file });
    assert.equal(reloaded.getSettings().maintenance_mode, true);
    assert.equal(reloaded.listMessages().length, 1);
    assert.equal(reloaded.listMessages()[0].status, 'resolved');

    assert.equal(reloaded.deleteMessage(created.item.id).ok, true);
    assert.equal(reloaded.listMessages().length, 0);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('extractBearerToken parses valid tokens and rejects malformed headers', () => {
  assert.equal(extractBearerToken('Bearer abcdef1234567890_xyz'), 'abcdef1234567890_xyz');
  assert.equal(extractBearerToken('Basic abc123'), null);
  assert.equal(extractBearerToken('Bearer short'), null);
  assert.equal(extractBearerToken(undefined), null);
});
