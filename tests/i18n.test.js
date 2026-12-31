/** Checks every translation key used in the frontend exists in both languages. node tests/i18n.test.js */
'use strict';
const fs = require('fs'); const path = require('path'); const vm = require('vm');
const root = path.join(__dirname, '..');
const ctx = { window: {}, document: {}, localStorage: {}, CustomEvent: function () {} };
vm.createContext(ctx);
vm.runInContext(fs.readFileSync(path.join(root, 'assets/js/translations.js'), 'utf8'), ctx);
const { en, id } = ctx.window.I18n.dict;
let fail = 0;
const miss = (k, where) => { console.error('missing ' + where + ': ' + k); fail++; };
Object.keys(en).forEach((k) => { if (!(k in id)) miss(k, 'id'); });
Object.keys(id).forEach((k) => { if (!(k in en)) miss(k, 'en'); });
const NS = 'common|nav|side|auth|pw|val|otp|forgot|reset|theme|dash|level|rank|rankTitle|system|stat|daily|quest|status|qtype|diff|cat|occ|rarity|ach|profile|settings|pwa|ustatus|admin|log|err';
const re = new RegExp("['\"`]((?:" + NS + ")\\.[A-Za-z0-9_. ]*[A-Za-z0-9_])['\"`]", 'g');
const files = ['assets/js/app.js', 'assets/js/auth.js', 'assets/js/dashboard.js', 'assets/js/quest.js', 'assets/js/achievements.js', 'assets/js/settings.js', 'assets/js/admin.js', 'assets/js/leveling.js']
  .concat(fs.readdirSync(root).filter((f) => f.endsWith('.html'))).concat(fs.readdirSync(path.join(root, 'admin')).map((f) => 'admin/' + f));
const used = new Set();
files.forEach((f) => { const s = fs.readFileSync(path.join(root, f), 'utf8'); let m; while ((m = re.exec(s))) used.add(m[1]); });
const routes = new Set((fs.readFileSync(path.join(root, 'backend/Code.gs'), 'utf8').match(/^\s+'([a-z]+\.[A-Za-z.]+)':/gm) || []).map((l) => l.trim().slice(1, -2)));
used.forEach((k) => { if (!(k in en) && !routes.has(k) && !k.endsWith('.html')) miss(k, 'en (used)'); });
const expand = { 'status.': ['Available', 'In Progress', 'Completed', 'Failed', 'Expired'], 'qtype.': ['Daily', 'Weekly', 'Monthly', 'Main', 'Side', 'Special', 'Challenge'],
  'diff.': ['Easy', 'Normal', 'Hard', 'Epic', 'Legendary'], 'cat.': ['Education', 'Career', 'Financial', 'Health', 'Fitness', 'Spiritual', 'Productivity', 'Social', 'Personal Development', 'Daily Habits'],
  'occ.': ['Student', 'University Student', 'Employee', 'Entrepreneur', 'Freelancer', 'Government Employee', 'Job Seeker', 'Professional', 'Homemaker', 'General', 'Other'],
  'rarity.': ['Common', 'Rare', 'Epic', 'Legendary', 'Mythical'], 'stat.': ['STR', 'INT', 'VIT', 'AGI', 'WIS', 'DISC'], 'rankTitle.': ['F', 'E', 'D', 'C', 'B', 'A', 'S', 'SS', 'SSS', 'Monarch'],
  'ustatus.': ['ACTIVE', 'PENDING', 'INACTIVE', 'SUSPENDED'], 'theme.': ['light', 'dark', 'system'], 'pw.': ['length', 'upper', 'lower', 'number', 'special', 'match'],
  'ach.f.': ['all', 'unlocked', 'locked'], 'quest.recurNote.': ['Daily', 'Weekly', 'Monthly'] };
Object.entries(expand).forEach(([p, vals]) => vals.forEach((v) => { if (!((p + v) in en)) miss(p + v, 'en (dynamic)'); }));
// every backend error code that can reach the user, except VALIDATION (server message is specific)
const codes = new Set();
fs.readdirSync(path.join(root, 'backend')).filter((f) => f.endsWith('.gs')).forEach((f) => {
  const s = fs.readFileSync(path.join(root, 'backend', f), 'utf8'); let m; const r = /(?:fail|AppError)\('([A-Z_]+)'/g; while ((m = r.exec(s))) codes.add(m[1]);
});
['VALIDATION', 'CONFIG', 'BAD_REQUEST'].forEach((c) => codes.delete(c));
codes.forEach((c) => { if (!(('err.' + c) in en)) miss('err.' + c, 'en (error code)'); });
console.log(fail ? 'FAILED: ' + fail + ' problems' : 'i18n ok — ' + Object.keys(en).length + ' keys in both languages, ' + used.size + ' static keys used, ' + codes.size + ' error codes covered');
process.exitCode = fail ? 1 : 0;
