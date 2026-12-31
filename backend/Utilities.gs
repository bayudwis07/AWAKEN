/**
 * AWAKEN — Utilities.gs
 * Small helpers shared by every module. (The built-in Apps Script `Utilities` service is a different thing.)
 */

/** Error that is safe to show to the client. */
function AppError(code, message, status) {
  this.code = code;
  this.message = message || code;
  this.status = status || 400;
}
AppError.prototype = Object.create(Error.prototype);

function fail(code, message, status) { throw new AppError(code, message, status); }

function newId(prefix) {
  return (prefix ? prefix + '_' : '') + Utilities.getUuid().replace(/-/g, '').slice(0, 20);
}

function nowIso() { return new Date().toISOString(); }

function toBool(v) { return v === true || v === 'true' || v === 'TRUE' || v === 1 || v === '1'; }

function toNum(v, d) { var n = Number(v); return isFinite(n) ? n : (d || 0); }

function isValidTimeZone(tz) {
  if (!tz || typeof tz !== 'string' || tz.length > 64 || !/^[A-Za-z_]+(\/[A-Za-z0-9_+\-]+)*$/.test(tz)) return false;
  try { Utilities.formatDate(new Date(), tz, 'yyyy'); return true; } catch (e) { return false; }
}

/** yyyy-MM-dd in the user's time zone. */
function localDateKey(date, tz) { return Utilities.formatDate(date || new Date(), tz || APP.DEFAULT_TIMEZONE, 'yyyy-MM-dd'); }
function localHour(date, tz) { return Number(Utilities.formatDate(date || new Date(), tz || APP.DEFAULT_TIMEZONE, 'HH')); }

/** Shift a yyyy-MM-dd key by n days (calendar arithmetic, time-zone free). */
function shiftDateKey(key, n) {
  var p = key.split('-');
  var d = new Date(Date.UTC(+p[0], +p[1] - 1, +p[2] + n));
  return d.toISOString().slice(0, 10);
}

/** ISO-8601 week key, e.g. 2026-W53, computed from a yyyy-MM-dd key. */
function isoWeekKey(key) {
  var p = key.split('-');
  var d = new Date(Date.UTC(+p[0], +p[1] - 1, +p[2]));
  var day = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - day);
  var yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  var week = Math.ceil(((d - yearStart) / 86400000 + 1) / 7);
  return d.getUTCFullYear() + '-W' + (week < 10 ? '0' : '') + week;
}

/** Period key used to make recurring completions unique. */
function periodKey(schedule, dateKey) {
  if (schedule === 'DAILY') return dateKey;
  if (schedule === 'WEEKLY') return isoWeekKey(dateKey);
  if (schedule === 'MONTHLY') return dateKey.slice(0, 7);
  return 'ONCE';
}

/** Neutralise spreadsheet formula injection and trim/limit strings before they reach a cell. */
function cleanText(v, maxLen) {
  if (v === null || v === undefined) return '';
  var s = String(v).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '').trim();
  if (maxLen && s.length > maxLen) s = s.slice(0, maxLen);
  if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
  return s;
}

/** Read a string from client data, enforcing presence and length. */
function reqStr(data, key, opts) {
  opts = opts || {};
  var v = data && data[key];
  if (v === undefined || v === null || String(v).trim() === '') {
    if (opts.optional) return opts.def !== undefined ? opts.def : '';
    fail('VALIDATION', key + ' is required');
  }
  v = String(v).trim();
  if (opts.max && v.length > opts.max) fail('VALIDATION', key + ' is too long');
  if (opts.min && v.length < opts.min) fail('VALIDATION', key + ' is too short');
  if (opts.oneOf && opts.oneOf.indexOf(v) === -1) fail('VALIDATION', key + ' is not a valid value');
  if (opts.pattern && !opts.pattern.test(v)) fail('VALIDATION', key + ' has an invalid format');
  return v;
}

var EMAIL_RE = /^[A-Za-z0-9.!#$%&'*+/=?^_`{|}~-]+@[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?(?:\.[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?)+$/;
var USERNAME_RE = /^[a-zA-Z0-9_.]{3,20}$/;

function normalizeEmail(e) { return String(e || '').trim().toLowerCase(); }

function validateEmail(email) {
  email = normalizeEmail(email);
  if (email.length > 254 || !EMAIL_RE.test(email)) fail('INVALID_EMAIL', 'Please enter a valid email address');
  var tld = email.split('.').pop();
  if (tld.length < 2) fail('INVALID_EMAIL', 'Please enter a valid email address');
  return email;
}

/** Mirrors the frontend checklist: 8+ chars, upper, lower, number, special. */
function passwordIssues(pw) {
  pw = String(pw || '');
  var issues = [];
  if (pw.length < 8) issues.push('length');
  if (pw.length > 128) issues.push('maxLength');
  if (!/[A-Z]/.test(pw)) issues.push('upper');
  if (!/[a-z]/.test(pw)) issues.push('lower');
  if (!/[0-9]/.test(pw)) issues.push('number');
  if (!/[^A-Za-z0-9]/.test(pw)) issues.push('special');
  return issues;
}

function validatePassword(pw, confirm) {
  var issues = passwordIssues(pw);
  if (issues.length) fail('WEAK_PASSWORD', 'Password does not meet the requirements: ' + issues.join(', '));
  if (confirm !== undefined && pw !== confirm) fail('PASSWORD_MISMATCH', 'Passwords do not match');
}

function pick(obj, keys) {
  var out = {};
  keys.forEach(function (k) { if (obj[k] !== undefined) out[k] = obj[k]; });
  return out;
}

function paginate(rows, page, pageSize) {
  pageSize = Math.min(Math.max(toNum(pageSize, 20), 1), APP.MAX_PAGE_SIZE);
  var total = rows.length;
  var pages = Math.max(1, Math.ceil(total / pageSize));
  page = Math.min(Math.max(toNum(page, 1), 1), pages);
  return { items: rows.slice((page - 1) * pageSize, page * pageSize), page: page, pageSize: pageSize, total: total, pages: pages };
}

function jsonOut(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}
