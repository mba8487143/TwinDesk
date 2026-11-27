// BeckScreen, based on TwinDesk — Copyright (C) 2026 pengusto. GPL-3.0, see LICENSE.
// Verify reset targets without changing any macOS privacy permissions.
'use strict';

const assert = require('node:assert/strict');
const { resetMissing } = require('../permission-reset');

function run(id, { readError = null, resetError = null, services = ['ScreenCapture', 'Accessibility'] } = {}) {
  const calls = [];
  return new Promise((resolve) => {
    const exec = (file, args, cb) => {
      calls.push({ file, args });
      if (file === '/usr/bin/plutil') return setImmediate(() => cb(readError, id));
      if (file === '/usr/bin/tccutil') return setImmediate(() => cb(resetError));
      throw new Error(`unexpected executable: ${file}`);
    };
    resetMissing('/some/Test.app', services, exec, (err) => resolve({ err, calls }));
  });
}

(async () => {
  const copy = await run('com.beckscreen.portals.test\n');
  assert.ifError(copy.err);
  assert.deepEqual(copy.calls.slice(1).map((c) => c.args), [
    ['reset', 'ScreenCapture', 'com.beckscreen.portals.test'],
    ['reset', 'Accessibility', 'com.beckscreen.portals.test'],
  ]);
  const standard = await run('com.beckscreen.mac\n');
  assert.ifError(standard.err);
  assert.ok(standard.calls.slice(1).every((c) => c.args[2] === 'com.beckscreen.mac'));
  for (const invalid of ['', 'com.beckscreen.mac\nother', 'com.beckscreen.mac;other', '../com.beckscreen.mac']) {
    const result = await run(invalid);
    assert.ok(result.err, 'invalid bundle identity must fail closed');
    assert.equal(result.calls.length, 1, 'never reset another application');
  }
  const unreadable = await run('', { readError: new Error('unreadable plist') });
  assert.ok(unreadable.err);
  assert.equal(unreadable.calls.length, 1);
  const failedReset = await run('com.beckscreen.mac', { resetError: new Error('reset failed') });
  assert.ok(failedReset.err, 'the caller can retry on a later launch');
  const none = await run('', { services: [] });
  assert.ifError(none.err);
  assert.equal(none.calls.length, 0);
  console.log('permission reset scope: ok');
})().catch((err) => { console.error(err); process.exitCode = 1; });
