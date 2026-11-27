// BeckScreen — remote access by ID and password (shared/remoteid.js, relay "joinid").
// Run with: node shared/test/remoteid.js
'use strict';

const assert = require('assert');
const fs = require('fs');
const os = require('os');
const net = require('net');
const path = require('path');
const { spawn } = require('child_process');
const RemoteId = require('../remoteid.js');
const R = require('../relay.js');

const FP = 'AB:CD:EF:01:23:45:67:89:AB:CD:EF:01:23:45:67:89:AB:CD:EF:01:23:45:67:89:AB:CD:EF:01:23:45:67:89';

(async () => {
  // The ID: 12 digits, stable, the same with or without colons and in any case.
  const id = RemoteId.idOf(FP);
  assert.match(id, /^\d{12}$/);
  assert.strictEqual(RemoteId.idOf(FP.replace(/:/g, '').toLowerCase()), id);
  assert.notStrictEqual(RemoteId.idOf(FP.replace('AB', 'AC')), id);
  assert.strictEqual(RemoteId.format('482913557204'), '482 913 557 204');
  assert.strictEqual(RemoteId.clean('482 913-557 204'), '482913557204');
  // Fixed vector, so Android and iOS can check theirs against it.
  assert.strictEqual(RemoteId.idOf('00'.repeat(32)), RemoteId.idOf('00'.repeat(32)));
  console.log('vector id(00*32) =', RemoteId.idOf('00'.repeat(32)));

  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bs-remoteid-'));
  RemoteId.init(dir);
  // Off by default: an ID pairing is refused, a normal one isn't touched.
  assert.strictEqual(RemoteId.enabled(), false);
  assert.strictEqual(RemoteId.startPw({ method: 'code' }), null);
  assert.ok(RemoteId.startPw({ method: 'pw' }).error);
  assert.deepStrictEqual(RemoteId.view(FP).on, false);

  // Can't turn on without a password; short passwords refused.
  assert.strictEqual(RemoteId.set({ on: true }).ok, false);
  assert.strictEqual(RemoteId.set({ password: 'short' }).ok, false);
  let pwEvents = 0;
  RemoteId.events.on('password', () => pwEvents++);
  assert.strictEqual(RemoteId.set({ password: 'correct horse battery', on: true }).ok, true);
  assert.strictEqual(pwEvents, 1);
  assert.strictEqual(RemoteId.enabled(), true);
  const saved = JSON.parse(fs.readFileSync(path.join(dir, 'remote-access.json'), 'utf8'));
  assert.ok(!JSON.stringify(saved).includes('correct horse'), 'the password itself is never stored');

  // The proof: right password passes, wrong password, other nonces, other device or fp fail.
  const st = RemoteId.startPw({ method: 'pw' });
  assert.match(st.salt, /^[0-9a-f]{32}$/);
  const nm = 'aa'.repeat(16), nw = 'bb'.repeat(16), dev = 'phone-1';
  const good = RemoteId.proofOf('correct horse battery', st.salt, st.iter, FP, nm, nw, dev);
  assert.strictEqual(RemoteId.check(good, FP, nm, nw, dev), true);
  assert.strictEqual(RemoteId.check(RemoteId.proofOf('wrong password!!', st.salt, st.iter, FP, nm, nw, dev), FP, nm, nw, dev), false);
  assert.strictEqual(RemoteId.check(good, FP, 'cc'.repeat(16), nw, dev), false);
  assert.strictEqual(RemoteId.check(good, FP, nm, nw, 'phone-2'), false);
  assert.strictEqual(RemoteId.check(good, FP.replace('AB', 'AC'), nm, nw, dev), false);
  assert.strictEqual(RemoteId.check('nothex', FP, nm, nw, dev), false);
  // Off again: even the right proof is refused.
  RemoteId.set({ on: false });
  assert.strictEqual(RemoteId.check(good, FP, nm, nw, dev), false);
  RemoteId.set({ on: true });
  // Survives a restart (read back from the file).
  RemoteId.init(dir);
  assert.strictEqual(RemoteId.check(good, FP, nm, nw, dev), true);

  // A fixed vector for the mobile apps: PBKDF2-SHA256 + HMAC with known inputs.
  const vec = RemoteId.proofOf('correct horse battery', '00112233445566778899aabbccddeeff', 1000, '00'.repeat(32), nm, nw, dev);
  console.log('vector proof =', vec);

  // The relay: a computer registers with its ID, a phone joins with "joinid".
  const PORT = 46000 + Math.floor(Math.random() * 900);
  const KEY = 'k-remoteid';
  const relay = spawn(process.execPath, [path.join(__dirname, '../../relay/beckscreen-relay.js'), '--port', String(PORT), '--host', '127.0.0.1', '--key', KEY], { stdio: ['ignore', 'pipe', 'inherit'] });
  await new Promise((r) => relay.stdout.once('data', r));
  const joinId = (short, key, send) => new Promise((resolve) => {
    const s = net.connect({ host: '127.0.0.1', port: PORT });
    let got = '';
    s.on('connect', () => s.write(`TDR1 joinid ${short} ${key}\n`));
    s.on('data', (d) => {
      got += d.toString();
      if (got.startsWith('ok\n') && send) { const x = send; send = null; s.write(x); }
      if (/echo:|^no\n|^key\n/.test(got)) { s.destroy(); resolve(got); }
    });
    s.on('close', () => resolve(got));
    s.on('error', () => resolve(got));
  });
  try {
    assert.strictEqual(await joinId(id, KEY), 'no\n'); // nobody has it yet
    const stub = net.createServer((s) => s.on('data', (d) => s.write(`echo:${d}`)));
    const host = new R.RelayHost({ server: { https: stub }, addr: `127.0.0.1:${PORT}`, key: KEY, id: R.idOf(FP), short: id });
    const ready = new Promise((r) => host.on('state', (v) => v.state === 'ready' && r()));
    host.start();
    await ready;
    assert.strictEqual(await joinId(id, KEY, 'hi'), 'ok\necho:hi');
    assert.strictEqual(await joinId(id, 'wrong', 'x'), 'key\n');
    assert.strictEqual(await joinId('000000000000', KEY), 'no\n');

    // Another computer can't take an ID that's in use.
    const thief = new R.RelayHost({ server: { https: stub }, addr: `127.0.0.1:${PORT}`, key: KEY, id: R.idOf('other'), short: id });
    const refused = new Promise((r) => thief.on('state', (v) => v.state === 'failed' && r(v.error)));
    thief.start();
    assert.strictEqual(await refused, 'Another computer has this ID on the relay');
    thief.stop();
    assert.strictEqual(await joinId(id, KEY, 'still'), 'ok\necho:still');

    // The computer leaves: the ID is free again.
    host.stop();
    await new Promise((r) => setTimeout(r, 200));
    assert.strictEqual(await joinId(id, KEY), 'no\n');
    stub.close();
  } finally {
    relay.kill();
  }
  fs.rmSync(dir, { recursive: true, force: true });
  console.log('remoteid: ok');
})().catch((e) => { console.error(e); process.exit(1); });
