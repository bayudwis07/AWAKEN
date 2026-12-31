/**
 * Backend self-test: runs the real .gs files against tests/gas-mock.js.
 *   node tests/backend.test.js
 * Covers PBKDF2 test vectors, the EXP/level/rank formulas, and full API flows
 * (register → OTP → login → quests → EXP → achievements → admin RBAC → password reset).
 */
'use strict';
const assert = require('assert');
const crypto = require('crypto');
const { createContext } = require('./gas-mock');

let passed = 0;
const test = (name, fn) => { try { fn(); passed++; console.log('  ✓ ' + name); } catch (e) { console.error('  ✗ ' + name + '\n    ' + (e.stack || e)); process.exitCode = 1; } };
const ok = (res) => { assert.strictEqual(res.ok, true, JSON.stringify(res.error)); return res.data; };
const err = (res, code) => { assert.strictEqual(res.ok, false, 'expected error ' + code); assert.strictEqual(res.error.code, code, JSON.stringify(res.error)); return res.error; };

const g = createContext({ props: { PBKDF2_ITERATIONS: '1000' } });
g.initDatabase();
const lastCode = () => /(\d{6})/.exec(g.__outbox[g.__outbox.length - 1].body)[1];

console.log('Crypto');
test('PBKDF2-HMAC-SHA256 matches RFC 7914 vector (c=1)', () => {
  const out = g.toHex(g.pbkdf2(g.bytes_('passwd'), g.bytes_('salt'), 1, 64));
  assert.strictEqual(out, '55ac046e56e3089fec1691c22544b605f94185216dde0465e68b9d57c20dacbc49ca9cccf179b645991664b39d77ef317c71b845b1e30bd509112041d3a19783');
});
test('PBKDF2-HMAC-SHA256 matches RFC 7914 vector (c=80000)', () => {
  const out = g.toHex(g.pbkdf2(g.bytes_('Password'), g.bytes_('NaCl'), 80000, 64));
  assert.strictEqual(out, '4ddcd8f60b98be21830cee5ef22701f9641a4418d04c0414aeff08876b34ab56a1d425a1225833549adb841b51c9b3176a272bdebba1d078478f62b397f33c8d');
});
test('PBKDF2 matches Node crypto for random inputs', () => {
  for (let i = 0; i < 5; i++) {
    const pw = crypto.randomBytes(20).toString('base64'), salt = crypto.randomBytes(16);
    const mine = g.toHex(g.pbkdf2(g.bytes_(pw), g.fromHex(salt.toString('hex')), 500 + i, 32));
    assert.strictEqual(mine, crypto.pbkdf2Sync(pw, salt, 500 + i, 32, 'sha256').toString('hex'));
  }
});
test('hashPassword stores salt/algorithm/version and verifies', () => {
  const h = g.hashPassword('Secret#123');
  assert.strictEqual(h.HashAlgorithm, 'PBKDF2-HMAC-SHA256');
  assert.match(h.Salt, /^[0-9a-f]{32}$/);
  assert.match(h.PasswordWrap, /^\d{2}.{3}$/);
  assert.ok(g.verifyPassword('Secret#123', h));
  assert.ok(!g.verifyPassword('Secret#124', h));
  assert.notStrictEqual(g.hashPassword('Secret#123').PasswordHash, h.PasswordHash, 'salt must differ per hash');
});
test('random OTP is 6 digits and varied', () => {
  const set = new Set(Array.from({ length: 50 }, () => g.randomOtp()));
  set.forEach((c) => assert.match(c, /^\d{6}$/));
  assert.ok(set.size > 45);
});

console.log('Leveling');
test('EXP curve = round(100 × L^1.5)', () => {
  assert.strictEqual(g.expForLevel(1), 100);
  assert.strictEqual(g.expForLevel(2), 283);
  assert.strictEqual(g.expForLevel(10), 3162);
});
test('levelInfo boundaries', () => {
  assert.deepStrictEqual([g.levelInfo(0).level, g.levelInfo(99).level, g.levelInfo(100).level, g.levelInfo(383).level], [1, 1, 2, 3]);
  const i = g.levelInfo(150);
  assert.strictEqual(i.currentExp, 50); assert.strictEqual(i.nextLevelExp, 283); assert.strictEqual(i.progress, 17.7);
});
test('rank needs level AND achievements, sequentially', () => {
  assert.strictEqual(g.computeRank(1, 0).rank, 'F');
  assert.strictEqual(g.computeRank(5, 0).rank, 'F');
  assert.strictEqual(g.computeRank(5, 1).rank, 'E');
  assert.strictEqual(g.computeRank(100, 3).rank, 'D');
  assert.strictEqual(g.computeRank(100, 16).rank, 'Monarch');
});
test('ISO week and period keys', () => {
  assert.strictEqual(g.isoWeekKey('2026-12-31'), '2026-W53');
  assert.strictEqual(g.isoWeekKey('2027-01-04'), '2027-W01');
  assert.strictEqual(g.periodKey('MONTHLY', '2026-12-31'), '2026-12');
  assert.strictEqual(g.periodKey('NONE', '2026-12-31'), 'ONCE');
});
test('cleanText neutralises formulas', () => {
  assert.strictEqual(g.cleanText('=HYPERLINK("x")'), '\'=HYPERLINK("x")');
  assert.strictEqual(g.cleanText('  hi  '), 'hi');
});

console.log('API flows');
const reg = { fullName: 'Rafi Dharma', username: 'rafi_d', email: 'Rafi@Example.com', password: 'Str0ng#Pass', confirmPassword: 'Str0ng#Pass',
  occupation: 'University Student', language: 'en', timeZone: 'Asia/Bangkok' };
let token, userId, adminToken;

test('register validates password checklist and mismatch', () => {
  err(g.call('auth.register', Object.assign({}, reg, { password: 'weak', confirmPassword: 'weak' })), 'WEAK_PASSWORD');
  err(g.call('auth.register', Object.assign({}, reg, { confirmPassword: 'Str0ng#Pas' })), 'PASSWORD_MISMATCH');
  err(g.call('auth.register', Object.assign({}, reg, { email: 'nope@' })), 'INVALID_EMAIL');
});
test('register creates a pending user, never stores the password, emails an OTP', () => {
  const d = ok(g.call('auth.register', reg));
  assert.strictEqual(d.email, 'rafi@example.com');
  const sheetText = JSON.stringify(g.__sheets.USERS._rows);
  assert.ok(!sheetText.includes('Str0ng#Pass'));
  assert.strictEqual(g.__outbox.length, 1);
  assert.ok(!JSON.stringify(g.__sheets.OTP_VERIFICATION._rows).includes(lastCode()), 'OTP must be stored hashed');
});
test('login before verification is refused', () => {
  err(g.call('auth.login', { identifier: 'rafi_d', password: 'Str0ng#Pass' }), 'NOT_VERIFIED');
});
test('resend respects the 60 s cooldown', () => {
  err(g.call('auth.resendOtp', { email: 'rafi@example.com', purpose: 'REGISTER' }), 'OTP_COOLDOWN');
});
test('wrong OTP counts attempts; 5 wrong locks the code', () => {
  const real = lastCode();
  const wrong = real === '000000' ? '111111' : '000000';
  const e1 = err(g.call('auth.verifyOtp', { email: 'rafi@example.com', code: wrong }), 'INVALID_OTP');
  assert.strictEqual(e1.attemptsLeft, 4);
  for (let i = 0; i < 4; i++) g.call('auth.verifyOtp', { email: 'rafi@example.com', code: wrong });
  err(g.call('auth.verifyOtp', { email: 'rafi@example.com', code: real }), 'INVALID_OTP');
});
test('new OTP invalidates the old one; correct code activates and signs in', () => {
  const old = lastCode();
  const otpRows = g.__sheets.OTP_VERIFICATION._rows;
  otpRows[otpRows.length - 1][8] = new Date(Date.now() - 120000).toISOString(); // pretend the last code is 2 min old
  g.dbClearMemo();
  ok(g.call('auth.resendOtp', { email: 'rafi@example.com', purpose: 'REGISTER' }));
  const fresh = lastCode();
  if (old !== fresh) err(g.call('auth.verifyOtp', { email: 'rafi@example.com', code: old }), 'INVALID_OTP');
  const d = ok(g.call('auth.verifyOtp', { email: 'rafi@example.com', code: fresh }));
  assert.match(d.token, /^[0-9a-f]{64}$/);
  assert.strictEqual(d.user.status, 'ACTIVE');
  assert.strictEqual(d.user.passwordHash, undefined);
  token = d.token; userId = d.user.userId;
});
test('expired OTP is rejected', () => {
  g.call('auth.register', Object.assign({}, reg, { username: 'late_one', email: 'late@example.com' }));
  const rows = g.__sheets.OTP_VERIFICATION._rows, last = rows[rows.length - 1];
  last[5] = new Date(Date.now() - 1000).toISOString(); g.dbClearMemo();
  err(g.call('auth.verifyOtp', { email: 'late@example.com', code: lastCode() }), 'OTP_EXPIRED');
});
test('duplicate email and username are refused', () => {
  err(g.call('auth.register', Object.assign({}, reg, { username: 'other1' })), 'EMAIL_TAKEN');
  err(g.call('auth.register', Object.assign({}, reg, { email: 'x@example.com', username: 'RAFI_D' })), 'USERNAME_TAKEN');
});
test('starter quests were seeded from templates', () => {
  const d = ok(g.call('quest.list', {}, token));
  assert.ok(d.items.length >= 6);
  assert.ok(d.items.some((q) => q.title === 'Study for 1 hour'));
});
test('login by email or username, wrong password and lockout', () => {
  ok(g.call('auth.login', { identifier: 'RAFI@example.com', password: 'Str0ng#Pass' }));
  ok(g.call('auth.login', { identifier: 'rafi_d', password: 'Str0ng#Pass', remember: true }));
  err(g.call('auth.login', { identifier: 'rafi_d', password: 'nope' }), 'INVALID_CREDENTIALS');
  err(g.call('auth.login', { identifier: 'nobody', password: 'x' }), 'INVALID_CREDENTIALS');
});
test('requests without a valid token are refused', () => {
  err(g.call('user.dashboard', {}), 'UNAUTHORIZED');
  err(g.call('user.dashboard', {}, 'f'.repeat(64)), 'UNAUTHORIZED');
  err(g.call('nope.action', {}), 'NOT_FOUND');
});

let questId;
test('create quest: server sets EXP from difficulty, ignores client EXP/UserID', () => {
  const d = ok(g.call('quest.create', { title: 'Finish chapter 3', category: 'Education', difficulty: 'Hard', type: 'Main', relatedStat: 'INT',
    expReward: 999999, userId: 'USR_hacker' }, token));
  assert.strictEqual(d.quest.expReward, 50);
  questId = d.quest.id;
  const row = g.dbFind('QUESTS', (q) => q.QuestID === questId);
  assert.strictEqual(row.UserID, userId);
});
test('quest validation', () => {
  err(g.call('quest.create', { title: 'x', category: 'Education', difficulty: 'Hard', type: 'Main', relatedStat: 'INT' }, token), 'VALIDATION');
  err(g.call('quest.create', { title: 'ok title', category: 'Nope', difficulty: 'Hard', type: 'Main', relatedStat: 'INT' }, token), 'VALIDATION');
});
test('start → progress → cancel → start', () => {
  assert.strictEqual(ok(g.call('quest.start', { id: questId }, token)).quest.status, 'In Progress');
  assert.strictEqual(ok(g.call('quest.progress', { id: questId, progress: 40 }, token)).quest.progress, 40);
  assert.strictEqual(ok(g.call('quest.cancel', { id: questId }, token)).quest.status, 'Available');
  ok(g.call('quest.start', { id: questId }, token));
});
test('complete grants EXP, stats, first achievement; second completion is rejected', () => {
  const d = ok(g.call('quest.complete', { id: questId }, token));
  assert.strictEqual(d.expGranted, 50);
  assert.strictEqual(d.user.totalExp, 50);
  assert.strictEqual(d.progress.stats.INT, 3);
  assert.ok(d.achievements.some((a) => a.id === 'ACH_FIRST'));
  err(g.call('quest.complete', { id: questId }, token), 'ALREADY_COMPLETED');
  assert.strictEqual(g.__sheets.QUEST_HISTORY._rows.length - 1, 1, 'exactly one history row');
});
test('daily quest completes once per day, adds DISC, levels up', () => {
  const daily = ok(g.call('quest.create', { title: 'Push-ups', category: 'Fitness', difficulty: 'Legendary', type: 'Daily', relatedStat: 'STR' }, token)).quest;
  const d = ok(g.call('quest.complete', { id: daily.id }, token));
  assert.strictEqual(d.expGranted, 250);
  assert.ok(d.progress.leveledUp);
  assert.strictEqual(d.progress.levelAfter, 2);
  assert.strictEqual(d.progress.stats.DISC, 1);
  assert.strictEqual(d.quest.status, 'Completed');
  err(g.call('quest.complete', { id: daily.id }, token), 'ALREADY_COMPLETED');
  const dash = ok(g.call('user.dashboard', {}, token));
  assert.strictEqual(dash.level.level, 2);
  assert.strictEqual(dash.expToday, 300);
  assert.strictEqual(dash.streak.current, 1);
  assert.ok(dash.daily.total >= 1);
});
test('daily EXP cap limits farming', () => {
  for (let i = 0; i < 6; i++) {
    const q = ok(g.call('quest.create', { title: 'Big ' + i, category: 'Career', difficulty: 'Legendary', type: 'Side', relatedStat: 'AGI' }, token)).quest;
    const d = ok(g.call('quest.complete', { id: q.id }, token));
    if (i === 5) { assert.ok(d.capped); assert.strictEqual(d.expGranted, 0); }
  }
  assert.strictEqual(ok(g.call('user.dashboard', {}, token)).expToday, 1500);
});
test('another user cannot touch my quest', () => {
  g.call('auth.register', Object.assign({}, reg, { username: 'eve_x', email: 'eve@example.com' }));
  const eve = ok(g.call('auth.verifyOtp', { email: 'eve@example.com', code: lastCode() })).token;
  err(g.call('quest.update', { id: questId, title: 'hacked' }, eve), 'NOT_FOUND');
  err(g.call('quest.delete', { id: questId }, eve), 'NOT_FOUND');
  err(g.call('admin.users.list', {}, eve), 'FORBIDDEN');
});
test('streak counts consecutive days and breaks on a missed day', () => {
  const tz = 'Asia/Bangkok', today = g.localDateKey(new Date(), tz);
  const add = (day, status) => g.dbInsert('DAILY_ACTIVITY', { ActivityID: g.newId('ACT'), UserID: userId, ActivityDate: day, ActivityName: 'x', QuestID: 'q', Status: status, EXPReward: 0 });
  add(g.shiftDateKey(today, -1), 'COMPLETED'); add(g.shiftDateKey(today, -2), 'COMPLETED');
  add(g.shiftDateKey(today, -3), 'COMPLETED'); add(g.shiftDateKey(today, -3), 'MISSED');
  const u = g.findUserById(userId);
  assert.strictEqual(g.computeStreak(u).current, 3);
});
test('rollover records missed daily quests', () => {
  g.dbClearMemo();
  const u = g.findUserById(userId);
  const tz = 'Asia/Bangkok', today = g.localDateKey(new Date(), tz);
  g.dbUpdate('USERS', u, { LastRolloverDate: g.shiftDateKey(today, -3) });
  g.dbFilter('QUESTS', (q) => q.UserID === userId && q.RecurringSchedule === 'DAILY').forEach((q) => g.dbUpdate('QUESTS', q, { CreatedAt: new Date(Date.now() - 5 * 86400000).toISOString() }));
  const before = g.dbFilter('DAILY_ACTIVITY', (a) => a.UserID === userId && a.Status === 'MISSED').length;
  const daily = ok(g.call('daily.get', {}, token));
  const after = g.dbFilter('DAILY_ACTIVITY', (a) => a.UserID === userId && a.Status === 'MISSED').length;
  assert.ok(after > before);
  assert.ok(daily.missedYesterday.length > 0);
  const rec = ok(g.call('daily.recovery', {}, token));
  assert.strictEqual(rec.quest.difficulty, 'Easy');
  assert.strictEqual(ok(g.call('daily.recovery', {}, token)).existed, true);
});
test('achievements list shows progress', () => {
  const d = ok(g.call('achievement.list', {}, token));
  assert.strictEqual(d.total, 20);
  assert.ok(d.unlocked >= 1);
  assert.ok(d.items.find((a) => a.id === 'ACH_TEN').progress >= 8);
});
test('profile and preferences', () => {
  const p = ok(g.call('user.updateProfile', { displayName: 'Rafi', bio: '=cmd', avatar: 'crown', timeZone: 'Asia/Jakarta' }, token));
  assert.strictEqual(p.user.bio, "'=cmd");
  err(g.call('user.updateProfile', { avatar: 'javascript:alert(1)' }, token), 'VALIDATION');
  err(g.call('user.updateProfile', { timeZone: 'Mars/Base' }, token), 'VALIDATION');
  assert.strictEqual(ok(g.call('user.updatePreferences', { language: 'id', theme: 'dark' }, token)).user.theme, 'dark');
  const prof = ok(g.call('user.profile', {}, token));
  assert.ok(prof.totalCompleted >= 8);
});

console.log('Admin');
test('createAdmin from Script Properties, then admin endpoints work', () => {
  g.__props.set('ADMIN_EMAIL', 'admin@example.com'); g.__props.set('ADMIN_USERNAME', 'sysadmin'); g.__props.set('ADMIN_INITIAL_PASSWORD', 'Adm1n#Pass2026');
  g.createAdmin();
  assert.ok(!g.__props.has('ADMIN_INITIAL_PASSWORD'));
  adminToken = ok(g.call('auth.login', { identifier: 'sysadmin', password: 'Adm1n#Pass2026' })).token;
  const s = ok(g.call('admin.stats', {}, adminToken));
  assert.ok(s.totalUsers >= 4);
  const list = ok(g.call('admin.users.list', { q: 'rafi@example', pageSize: 10 }, adminToken));
  assert.strictEqual(list.total, 1);
  assert.strictEqual(list.items[0].passwordHash, undefined);
  assert.ok(!JSON.stringify(ok(g.call('admin.users.get', { userId }, adminToken))).match(/Salt|PasswordHash|PasswordWrap/));
});
test('admin suspends a user: their session dies and login is refused', () => {
  ok(g.call('admin.users.setStatus', { userId, status: 'SUSPENDED' }, adminToken));
  err(g.call('user.dashboard', {}, token), 'UNAUTHORIZED');
  err(g.call('auth.login', { identifier: 'rafi_d', password: 'Str0ng#Pass' }), 'ACCOUNT_SUSPENDED');
  ok(g.call('admin.users.setStatus', { userId, status: 'ACTIVE' }, adminToken));
  const me = g.dbFind('USERS', (u) => u.Username === 'sysadmin');
  err(g.call('admin.users.setStatus', { userId: me.UserID, status: 'INACTIVE' }, adminToken), 'FORBIDDEN');
});
test('admin password reset emails a code; reset works and old sessions die', () => {
  token = ok(g.call('auth.login', { identifier: 'rafi_d', password: 'Str0ng#Pass' })).token;
  ok(g.call('admin.users.resetPassword', { userId }, adminToken));
  err(g.call('user.dashboard', {}, token), 'UNAUTHORIZED');
  ok(g.call('auth.resetPassword', { email: 'rafi@example.com', code: lastCode(), password: 'N3w#Password', confirmPassword: 'N3w#Password' }));
  err(g.call('auth.login', { identifier: 'rafi_d', password: 'Str0ng#Pass' }), 'INVALID_CREDENTIALS');
  token = ok(g.call('auth.login', { identifier: 'rafi_d', password: 'N3w#Password' })).token;
});
test('forgot password answers the same for unknown emails', () => {
  const a = ok(g.call('auth.forgotPassword', { email: 'unknown@example.com' }));
  assert.strictEqual(a.sent, true);
});
test('config, templates, achievements, settings, logs', () => {
  err(g.call('admin.config.update', { EXP_REWARDS: { Easy: -1, Normal: 1, Hard: 1, Epic: 1, Legendary: 1 } }, adminToken), 'VALIDATION');
  ok(g.call('admin.config.update', { EXP_REWARDS: { Easy: 20, Normal: 30, Hard: 60, Epic: 120, Legendary: 300 } }, adminToken));
  assert.strictEqual(ok(g.call('public.config', {})).expRewards.Easy, 20);
  const tpl = ok(g.call('admin.templates.save', { occupation: 'Freelancer', title: 'Pitch a client', category: 'Career', difficulty: 'Normal', type: 'Weekly', relatedStat: 'AGI', active: true }, adminToken)).template;
  ok(g.call('admin.templates.delete', { id: tpl.id }, adminToken));
  const a = ok(g.call('admin.achievements.save', { name: 'Night Owl', description: 'Test', rarity: 'Rare', icon: 'bi-moon', requirementType: 'QUESTS_COMPLETED', requirementValue: 3, active: true }, adminToken)).achievement;
  err(g.call('admin.achievements.save', { name: 'Bad', description: 'x', rarity: 'Rare', icon: '"><script>', requirementType: 'LEVEL', requirementValue: 3 }, adminToken), 'VALIDATION');
  ok(g.call('admin.achievements.delete', { id: a.id }, adminToken));
  ok(g.call('admin.settings.update', { ANNOUNCEMENT: 'Hello hunters', MAINTENANCE_MODE: true }, adminToken));
  err(g.call('user.dashboard', {}, token), 'MAINTENANCE');
  ok(g.call('admin.stats', {}, adminToken));
  ok(g.call('admin.settings.update', { MAINTENANCE_MODE: false }, adminToken));
  assert.strictEqual(ok(g.call('user.dashboard', {}, token)).announcement, 'Hello hunters');
  const logs = ok(g.call('admin.logs.list', { action: 'ADMIN_SET_STATUS' }, adminToken));
  assert.ok(logs.total >= 2);
  err(g.call('admin.logs.list', {}, token), 'FORBIDDEN');
  assert.ok(g.dbFilter('ACTIVITY_LOGS', (l) => l.Action === 'ACCESS_DENIED').length >= 1);
});
test('logout revokes the session', () => {
  ok(g.call('auth.logout', {}, token));
  err(g.call('auth.me', {}, token), 'UNAUTHORIZED');
});
test('initDatabase is idempotent and validates', () => {
  const before = g.__sheets.ACHIEVEMENTS._rows.length;
  assert.ok(g.initDatabase().ok);
  assert.strictEqual(g.__sheets.ACHIEVEMENTS._rows.length, before);
});

console.log((process.exitCode ? 'FAILED' : 'All passed') + ' — ' + passed + ' tests passed');
