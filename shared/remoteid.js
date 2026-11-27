// BeckScreen — remote access by ID and password (docs/plan-id-password.md). GPL-3.0, see LICENSE.
//
// This computer's ID is 12 digits taken from its certificate's fingerprint, so it never changes and a
// phone can check, after TLS, that the computer it reached is the one whose ID was typed. The
// password is never stored or sent: the computer keeps PBKDF2-SHA256(password, salt), and a phone
// proves it knows the password with an HMAC over the session's fingerprint and both pairing nonces.
// A computer still has to click Allow once for each new device (pairing finishes only then).
//
// Off until the person turns it on and sets a password. Kept in its own file (remote-access.json in
// the app's data folder), never synchronized.
//
//   RemoteId.init(dir)                      where remote-access.json lives (the app's userData)
//   RemoteId.idOf(fp) -> '482913557204'     RemoteId.format(id) -> '482 913 557 204'
//   RemoteId.view(fp) -> {on, id, hasPassword}
//   RemoteId.set({on?, password?}) -> {ok, error?}
//   RemoteId.startPw(msg) -> null (not an ID pairing) | {error} | {salt, iter}
//   RemoteId.check(proof, fp, nm, nw, deviceId) -> bool
//   RemoteId.proofOf(password, salt, iter, fp, nm, nw, deviceId) -> hex (what a phone computes)
'use strict';

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { EventEmitter } = require('events');

const ITER = 200000; // PBKDF2-SHA256 iterations (Android and iOS compute the same)
const MIN_PASSWORD = 10;
const LABEL_ID = 'beckscreen-id:';
const LABEL_PW = 'beckscreen-pw';

const norm = (fp) => String(fp || '').replace(/:/g, '').toLowerCase();
const events = new EventEmitter();

let file = '';
let inited = false;

// The app's data folder (Electron's userData), unless init() named one (tests).
function ensure() {
  if (inited) return;
  inited = true;
  try { const { app } = require('electron'); if (app && typeof app.getPath === 'function') { file = path.join(app.getPath('userData'), 'remote-access.json'); load(); } } catch { /* not in Electron */ }
}
let cfg = { on: false, salt: '', iter: ITER, key: '' };

function load() {
  if (!file) return;
  try {
    const v = JSON.parse(fs.readFileSync(file, 'utf8'));
    cfg = {
      on: v.on === true,
      salt: /^[0-9a-f]{32}$/.test(v.salt || '') ? v.salt : '',
      iter: Number.isInteger(v.iter) && v.iter >= 10000 && v.iter <= 5000000 ? v.iter : ITER,
      key: /^[0-9a-f]{64}$/.test(v.key || '') ? v.key : '',
    };
  } catch { /* none yet: off */ }
}

function save() {
  if (!file) return;
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify(cfg), { mode: 0o600 });
}

function init(dir) {
  inited = true;
  file = dir ? path.join(dir, 'remote-access.json') : '';
  cfg = { on: false, salt: '', iter: ITER, key: '' };
  load();
}

// 12 digits: the first 5 bytes of sha256(label || fingerprint), as a number mod 10^12.
function idOf(fp) {
  const f = norm(fp);
  if (!f) return '';
  const h = crypto.createHash('sha256').update(LABEL_ID + f, 'utf8').digest();
  const n = h.readUIntBE(0, 5) % 1e12;
  return String(n).padStart(12, '0');
}

const format = (id) => String(id || '').replace(/(\d{3})(?=\d)/g, '$1 ');
const clean = (id) => String(id || '').replace(/\D/g, '');

const derive = (password, saltHex, iter) => crypto.pbkdf2Sync(Buffer.from(String(password), 'utf8'), Buffer.from(saltHex, 'hex'), iter, 32, 'sha256');

function macOf(keyBuf, fp, nm, nw, deviceId) {
  return crypto.createHmac('sha256', keyBuf).update(`${LABEL_PW}|${norm(fp)}|${nm}|${nw}|${deviceId}`, 'utf8').digest('hex');
}

const ready = () => (ensure(), cfg.on) && !!cfg.key && !!cfg.salt;
const enabled = () => ready();

// The app's fingerprint, told by shared/relay.js apply() (every app calls it on start).
let myFp = '';
function useFp(fp) { if (fp) myFp = fp; }

function view(fp = myFp) {
  ensure();
  const id = idOf(fp);
  return { on: cfg.on, ready: ready(), id, idText: format(id), hasPassword: !!cfg.key };
}

function set({ on, password } = {}) {
  ensure();
  if (password !== undefined && password !== null && password !== '') {
    const pw = String(password);
    if (pw.length < MIN_PASSWORD) return { ok: false, error: `The password needs at least ${MIN_PASSWORD} characters` };
    if (pw.length > 256) return { ok: false, error: 'The password is too long' };
    const salt = crypto.randomBytes(16).toString('hex');
    cfg.salt = salt;
    cfg.iter = ITER;
    cfg.key = derive(pw, salt, ITER).toString('hex');
    events.emit('password'); // devices that paired with the old one are forgotten by the app
  }
  if (on !== undefined) {
    if (on && !cfg.key) return { ok: false, error: 'Set a password first' };
    cfg.on = !!on;
  }
  save();
  events.emit('change');
  return { ok: true };
}

// The host's answer to pair.start: only for {method: 'pw'}.
function startPw(msg) {
  if (!msg || msg.method !== 'pw') return null;
  if (!ready()) return { error: 'Remote access by ID is off on this computer' };
  return { salt: cfg.salt, iter: cfg.iter };
}

function check(proof, fp, nm, nw, deviceId) {
  if (!ready() || typeof proof !== 'string' || !/^[0-9a-f]{64}$/.test(proof)) return false;
  const want = Buffer.from(macOf(Buffer.from(cfg.key, 'hex'), fp, nm, nw, deviceId), 'hex');
  return crypto.timingSafeEqual(want, Buffer.from(proof, 'hex'));
}

// What the phone computes (and the tests): same steps, from the typed password.
function proofOf(password, saltHex, iter, fp, nm, nw, deviceId) {
  return macOf(derive(password, saltHex, iter), fp, nm, nw, deviceId);
}

module.exports = { useFp, init, idOf, format, clean, view, set, enabled, startPw, check, proofOf, events, ITER, MIN_PASSWORD };
