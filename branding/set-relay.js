// Writes shared/relay-builtin.js: the relay every BeckScreen computer app uses out of the box
// (General › Your own relay shows it; the person can still change or remove it). Run before
// building the Windows, Mac and Linux apps. The file is in .gitignore: the key never goes to git.
//
//   node branding/set-relay.js <host:port> <key>
//   or: BECKSCREEN_RELAY_ADDR=host:port BECKSCREEN_RELAY_KEY=key node branding/set-relay.js
//   node branding/set-relay.js --clear      (no built-in relay)
//
// Phones need nothing: a phone learns the relay from the computer it pairs with.
'use strict';
const fs = require('fs');
const path = require('path');
const { parseAddr, cleanKey } = require('../shared/relay.js');

const out = path.join(__dirname, '..', 'shared', 'relay-builtin.js');
if (process.argv[2] === '--clear') {
  fs.rmSync(out, { force: true });
  console.log('No built-in relay.');
  process.exit(0);
}
const addr = String(process.argv[2] || process.env.BECKSCREEN_RELAY_ADDR || '').trim();
const key = cleanKey(process.argv[3] || process.env.BECKSCREEN_RELAY_KEY || '');
if (!parseAddr(addr)) { console.error('Give the relay as host:port, e.g. 203.0.113.5:47100'); process.exit(1); }
if (!key) console.warn('Warning: no key, anyone who finds the relay can use it.');
fs.writeFileSync(out, `// Written by branding/set-relay.js. Not in git.\n'use strict';\nmodule.exports = ${JSON.stringify({ addr, key })};\n`);
console.log(`Built-in relay: ${addr}${key ? ' (with a key)' : ''} -> shared/relay-builtin.js`);
