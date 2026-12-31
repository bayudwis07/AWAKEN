/** Every Api.call(...) action used by the frontend must exist in the backend router. node tests/contract.test.js */
'use strict';
const fs = require('fs'); const path = require('path');
const root = path.join(__dirname, '..');
const routes = new Set((fs.readFileSync(path.join(root, 'backend/Code.gs'), 'utf8').match(/^\s+'([a-z]+\.[A-Za-z.]+)':/gm) || []).map((l) => l.trim().slice(1, -2)));
const used = new Set();
fs.readdirSync(path.join(root, 'assets/js')).forEach((f) => {
  const s = fs.readFileSync(path.join(root, 'assets/js', f), 'utf8'); let m;
  const re = /Api\.call\(\s*(?:'([a-zA-Z.]+)'|quest \? '([a-zA-Z.]+)' : '([a-zA-Z.]+)'|'quest\.' \+ act)/g;
  while ((m = re.exec(s))) [m[1], m[2], m[3]].filter((a) => a && !a.endsWith('.')).forEach((a) => used.add(a));
  if (s.includes("'quest.' + act")) ['quest.start', 'quest.cancel'].forEach((a) => used.add(a));
});
const missing = [...used].filter((a) => !routes.has(a));
const unused = [...routes].filter((a) => !used.has(a));
console.log('frontend uses ' + used.size + ' actions; backend exposes ' + routes.size);
if (unused.length) console.log('backend-only actions (called elsewhere or kept for API clients): ' + unused.join(', '));
if (missing.length) { console.error('MISSING in backend: ' + missing.join(', ')); process.exitCode = 1; } else console.log('contract ok');
