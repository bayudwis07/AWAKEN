/**
 * AWAKEN — Security.gs
 * Hashing (SHA-256, HMAC, PBKDF2-HMAC-SHA256), random values, sessions and rate limiting.
 *
 * Apps Script has no crypto RNG API; Utilities.getUuid() returns version-4 UUIDs from Java's SecureRandom
 * (122 random bits each), so random values are built from several UUIDs passed through SHA-256.
 */

function bytes_(str) { return Utilities.newBlob(String(str)).getBytes(); }

function toHex(bytes) {
  var s = '';
  for (var i = 0; i < bytes.length; i++) { var b = bytes[i] & 0xff; s += (b < 16 ? '0' : '') + b.toString(16); }
  return s;
}

function fromHex(hex) {
  var out = [];
  for (var i = 0; i < hex.length; i += 2) { var b = parseInt(hex.substr(i, 2), 16); out.push(b > 127 ? b - 256 : b); }
  return out;
}

function sha256Hex(str) { return toHex(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, bytes_(str))); }

function hmacBytes_(valueBytes, keyBytes) { return Utilities.computeHmacSha256Signature(valueBytes, keyBytes); }

/** n random bytes as lowercase hex. */
function randomHex(n) {
  var hex = '';
  while (hex.length < n * 2) hex += sha256Hex(Utilities.getUuid() + Utilities.getUuid() + hex.length);
  return hex.slice(0, n * 2);
}

/** Uniform random integer in [0, max) by rejection sampling over 48-bit chunks. */
function randomInt(max) {
  var limit = Math.floor(281474976710656 / max) * max; // 2^48
  for (;;) {
    var n = parseInt(randomHex(6), 16);
    if (n < limit) return n % max;
  }
}

function randomOtp() { var n = String(randomInt(1000000)); while (n.length < 6) n = '0' + n; return n; }

/** RFC 8018 PBKDF2 with HMAC-SHA256. Inputs and output are signed byte arrays (Apps Script style). */
function pbkdf2(passwordBytes, saltBytes, iterations, dkLen) {
  var blocks = Math.ceil(dkLen / 32), out = [];
  for (var i = 1; i <= blocks; i++) {
    var u = hmacBytes_(saltBytes.concat([(i >>> 24) & 0xff, (i >>> 16) & 0xff, (i >>> 8) & 0xff, i & 0xff].map(function (b) { return b > 127 ? b - 256 : b; })), passwordBytes);
    var t = u.slice();
    for (var j = 1; j < iterations; j++) {
      u = hmacBytes_(u, passwordBytes);
      for (var k = 0; k < t.length; k++) t[k] ^= u[k];
    }
    out = out.concat(t);
  }
  return out.slice(0, dkLen);
}

function constantTimeEquals(a, b) {
  a = String(a); b = String(b);
  var diff = a.length ^ b.length;
  for (var i = 0; i < Math.max(a.length, b.length); i++) diff |= (a.charCodeAt(i) || 0) ^ (b.charCodeAt(i) || 0);
  return diff === 0;
}

function pepper_() {
  var p = PropertiesService.getScriptProperties().getProperty('PEPPER');
  if (!p) fail('CONFIG', 'PEPPER script property is missing. Run initDatabase().', 500);
  return p;
}

function iterations_() {
  var n = toNum(PropertiesService.getScriptProperties().getProperty('PBKDF2_ITERATIONS'), APP.DEFAULT_ITERATIONS);
  return Math.max(1000, Math.floor(n));
}

var WRAP_CHARS_ = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!#$%&*?';

/**
 * Optional cosmetic wrap requested by the spec: a 2-digit prefix and 3-character suffix around the password
 * before hashing. It is stored next to the hash (it must be, to verify) so it adds nothing beyond the salt;
 * the real protection is the per-user salt + pepper + PBKDF2.
 */
function newPasswordWrap_() {
  var p = String(randomInt(100)); if (p.length < 2) p = '0' + p;
  var s = '';
  for (var i = 0; i < 3; i++) s += WRAP_CHARS_.charAt(randomInt(WRAP_CHARS_.length));
  return p + s;
}

function derive_(password, saltHex, iterations, wrap) {
  var wrapped = wrap ? wrap.slice(0, 2) + password + wrap.slice(2) : password;
  var keyBytes = hmacBytes_(bytes_(wrapped), bytes_(pepper_())); // pepper pre-hash: stolen sheet alone is not enough
  return toHex(pbkdf2(keyBytes, fromHex(saltHex), iterations, APP.HASH_KEY_LENGTH));
}

function hashPassword(password) {
  var salt = randomHex(16), iterations = iterations_(), wrap = newPasswordWrap_();
  return {
    PasswordHash: derive_(password, salt, iterations, wrap),
    Salt: salt,
    HashAlgorithm: APP.HASH_ALGORITHM,
    HashVersion: APP.HASH_VERSION,
    Iterations: iterations,
    PasswordWrap: wrap
  };
}

function verifyPassword(password, user) {
  if (!user || !user.PasswordHash || !user.Salt) return false;
  var calc = derive_(String(password), String(user.Salt), toNum(user.Iterations, APP.DEFAULT_ITERATIONS), String(user.PasswordWrap || ''));
  return constantTimeEquals(calc, String(user.PasswordHash));
}

/** Run from the editor to see how long one hash takes at the configured iteration count. */
function benchmarkPbkdf2() {
  var t0 = Date.now();
  hashPassword('Benchmark#2026');
  var ms = Date.now() - t0;
  Logger.log('PBKDF2 iterations=' + iterations_() + ' took ' + ms + ' ms');
  return ms;
}

/* ---------------- Sessions ---------------- */

function createSession(user, remember) {
  var token = randomHex(32);
  var tokenHash = sha256Hex(token);
  var ttlMs = remember ? APP.SESSION_REMEMBER_DAYS * 86400000 : APP.SESSION_HOURS * 3600000;
  var expires = new Date(Date.now() + ttlMs).toISOString();
  dbInsert('SESSIONS', { SessionID: newId('SES'), TokenHash: tokenHash, UserID: user.UserID, ExpiresAt: expires,
    Remember: remember ? 'true' : 'false', Status: 'ACTIVE', CreatedAt: nowIso() });
  cacheSession_(tokenHash, user.UserID, expires);
  return { token: token, expiresAt: expires };
}

function cacheSession_(tokenHash, userId, expires) {
  var sec = Math.min(APP.SESSION_CACHE_SECONDS, Math.floor((Date.parse(expires) - Date.now()) / 1000));
  if (sec > 0) CacheService.getScriptCache().put('sess_' + tokenHash, JSON.stringify({ u: userId, e: expires }), sec);
}

/** Returns the active user for a token, or throws UNAUTHORIZED. */
function requireSessionUser(token) {
  if (!token || !/^[a-f0-9]{64}$/.test(String(token))) fail('UNAUTHORIZED', 'Please sign in again.', 401);
  var tokenHash = sha256Hex(token);
  var cache = CacheService.getScriptCache();
  var hit = cache.get('sess_' + tokenHash);
  var userId = null;
  if (hit) {
    hit = JSON.parse(hit);
    if (Date.parse(hit.e) > Date.now()) userId = hit.u;
  }
  if (!userId) {
    var s = dbFind('SESSIONS', function (r) { return r.TokenHash === tokenHash; });
    if (!s || s.Status !== 'ACTIVE' || Date.parse(s.ExpiresAt) <= Date.now()) fail('UNAUTHORIZED', 'Your session has expired. Please sign in again.', 401);
    userId = s.UserID;
    cacheSession_(tokenHash, userId, s.ExpiresAt);
  }
  var user = findUserById(userId);
  if (!user || user.Status !== USER_STATUS.ACTIVE) {
    cache.remove('sess_' + tokenHash);
    fail('UNAUTHORIZED', 'Your account is not active.', 401);
  }
  user._tokenHash = tokenHash;
  return user;
}

function revokeSession(token) {
  if (!token || !/^[a-f0-9]{64}$/.test(String(token))) return;
  var tokenHash = sha256Hex(token);
  CacheService.getScriptCache().remove('sess_' + tokenHash);
  var s = dbFind('SESSIONS', function (r) { return r.TokenHash === tokenHash; });
  if (s) dbUpdate('SESSIONS', s, { Status: 'REVOKED' });
}

function revokeAllSessions(userId) {
  var rows = dbFilter('SESSIONS', function (r) { return r.UserID === userId && r.Status === 'ACTIVE'; });
  if (!rows.length) return;
  CacheService.getScriptCache().removeAll(rows.map(function (r) { return 'sess_' + r.TokenHash; }));
  rows.forEach(function (r) { r.Status = 'REVOKED'; });
  dbUpdateMany('SESSIONS', rows);
}

/* ---------------- Rate limiting ---------------- */

/**
 * Fixed-window counter in CacheService. shortcut: CacheService has no atomic increment, so bursts can
 * slip one or two requests past the limit; move to LockService-guarded counters if that ever matters.
 */
function rateLimit(bucket, id, max, windowSec) {
  var key = 'rl_' + bucket + '_' + sha256Hex(String(id).toLowerCase()).slice(0, 32);
  var cache = CacheService.getScriptCache();
  var n = toNum(cache.get(key), 0);
  if (n >= max) fail('RATE_LIMITED', 'Too many attempts. Please wait a moment and try again.', 429);
  cache.put(key, String(n + 1), windowSec);
}

/* ---------------- Audit log ---------------- */

/** Apps Script web apps cannot see the client IP, so IPAddress is recorded as "unavailable". */
function logActivity(userId, action, description) {
  try {
    dbInsert('ACTIVITY_LOGS', { LogID: newId('LOG'), UserID: userId || '', Action: action,
      Description: cleanText(description, 500), Timestamp: nowIso(), IPAddress: 'unavailable' });
  } catch (e) { console.error('logActivity failed: ' + e); }
}
