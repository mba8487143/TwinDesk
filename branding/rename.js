// One-off rebrand: TwinDesk -> BeckScreen across every tracked text file, and renames files and
// folders whose names carry the old name.  node branding/rename.js
// Kept on purpose (GPL notices and credit to the original author):
//  - LICENSE, THIRD_PARTY_NOTICES, licenses/, CHANGELOG.md (the original project's history)
//  - copyright headers become "BeckScreen, based on TwinDesk - Copyright (C) 2026 inukaasith"
//  - "Designed and built TwinDesk" (the original author's credit) and links to InukaAsith/TwinDesk
//  - com.twindesk.relay: the class name compiled into the prebuilt mac/vendor/*relay.jar
'use strict';
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const ROOT = path.resolve(__dirname, '..');
const git = (...a) => execFileSync('git', a, { cwd: ROOT, encoding: 'utf8', maxBuffer: 1 << 28 });

const SKIP = [/^LICENSE$/, /^THIRD_PARTY_NOTICES$/, /^licenses\//, /^CHANGELOG\.md$/, /^branding\//];

const KEEP = [
  'InukaAsith/TwinDesk',
  'inukaasith/twindesk',
  'Designed and built TwinDesk',
  'com.twindesk.relay',
];

function rebrand(s) {
  const held = [];
  const hold = (t) => { held.push(t); return `\u0000${held.length - 1}\u0000`; };
  // copyright headers
  s = s.replace(/(?<!based on )TwinDesk(\s+[—-]\s+Copyright)/g, (_, rest) => 'BeckScreen, based on ' + hold('TwinDesk') + rest);
  for (const k of KEEP) s = s.split(k).join(hold(k));
  // the original website -> tecbeck
  s = s.replace(/https?:\/\/twin-desk\.vercel\.app[^\s"'`)<>\]]*/g, 'https://tecbeck.com');
  s = s.replace(/twin-desk\.vercel\.app/g, 'tecbeck.com');
  s = s
    .replace(/TwinDesk/g, 'BeckScreen')
    .replace(/twinDesk/g, 'beckScreen')
    .replace(/Twindesk/g, 'Beckscreen')
    .replace(/TWINDESK/g, 'BECKSCREEN')
    .replace(/twindesk/g, 'beckscreen')
    .replace(/Twin Desk/g, 'BeckScreen');
  return s.replace(/\u0000(\d+)\u0000/g, (_, i) => held[+i]);
}

// 1. contents
const files = git('grep', '-I', '-l', '-i', '-E', 'twin-?desk|twin desk').split('\n').filter(Boolean)
  .filter((f) => !SKIP.some((r) => r.test(f)));
let changed = 0;
for (const f of files) {
  const p = path.join(ROOT, f);
  const before = fs.readFileSync(p, 'utf8');
  const after = rebrand(before);
  if (after !== before) { fs.writeFileSync(p, after); changed++; }
}
console.log(`contents: ${changed} files`);

// 2. names (deepest first, so a folder moves after the files in it)
const all = git('ls-files').split('\n').filter(Boolean);
const paths = new Set();
for (const f of all) {
  const parts = f.split('/');
  for (let i = 1; i <= parts.length; i++) paths.add(parts.slice(0, i).join('/'));
}
const toRename = [...paths]
  .filter((p) => /twin-?desk/i.test(path.basename(p)) && !SKIP.some((r) => r.test(p)))
  .sort((a, b) => b.split('/').length - a.split('/').length);
for (const p of toRename) {
  const dir = path.dirname(p);
  const nb = rebrand(path.basename(p));
  if (nb === path.basename(p)) continue;
  git('mv', p, dir === '.' ? nb : `${dir}/${nb}`);
  console.log('renamed', p, '->', nb);
}
