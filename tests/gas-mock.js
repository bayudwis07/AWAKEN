/**
 * Minimal in-memory stand-ins for the Apps Script services AWAKEN uses, so the backend can run under Node.
 * Only the methods the backend calls are implemented. Cells are stored as strings, like a plain-text-formatted sheet.
 */
'use strict';
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const signed = (buf) => Array.from(buf, (b) => (b > 127 ? b - 256 : b));
const unsigned = (arr) => Buffer.from(arr.map((b) => b & 0xff));
const toBuf = (v) => (typeof v === 'string' ? Buffer.from(v, 'utf8') : unsigned(v));

function formatDate(date, tz, pattern) {
  const parts = Object.fromEntries(new Intl.DateTimeFormat('en-CA', {
    timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23'
  }).formatToParts(date).map((p) => [p.type, p.value]));
  return pattern.replace('yyyy', parts.year).replace('MM', parts.month).replace('dd', parts.day).replace('HH', parts.hour).replace('mm', parts.minute);
}

function makeSheet(name) {
  const rows = [];
  const sheet = {
    _rows: rows,
    getName: () => name,
    getLastRow: () => rows.length,
    getLastColumn: () => rows.reduce((m, r) => Math.max(m, r.length), 0),
    getMaxRows: () => Math.max(rows.length, 1000),
    getDataRange: () => ({ getValues: () => rows.map((r) => { const w = sheet.getLastColumn(); const c = r.slice(); while (c.length < w) c.push(''); return c; }) }),
    getRange: (r, c, nr = 1, nc = 1) => {
      const range = {
        setValues: (vals) => {
          vals.forEach((rowVals, i) => {
            while (rows.length < r + i) rows.push([]);
            const row = rows[r + i - 1];
            rowVals.forEach((v, j) => { while (row.length < c + j) row.push(''); row[c + j - 1] = v === '' || v === null ? '' : String(v); });
          });
          return range;
        },
        getValues: () => Array.from({ length: nr }, (_, i) => Array.from({ length: nc }, (_, j) => ((rows[r + i - 1] || [])[c + j - 1]) ?? '')),
        clearContent: () => { for (let i = 0; i < nr; i++) if (rows[r + i - 1]) rows[r + i - 1] = rows[r + i - 1].map(() => ''); while (rows.length && rows[rows.length - 1].join('') === '') rows.pop(); return range; },
        setNumberFormat: () => range, setFontWeight: () => range, setBackground: () => range, setFontColor: () => range
      };
      return range;
    },
    deleteRow: (r) => { rows.splice(r - 1, 1); },
    setFrozenRows: () => {}
  };
  return sheet;
}

function createContext(opts = {}) {
  const sheets = {};
  const ss = { getSheetByName: (n) => sheets[n] || null, insertSheet: (n) => (sheets[n] = makeSheet(n)) };
  const cache = new Map();
  const props = new Map(Object.entries(opts.props || {}));
  const outbox = [];
  const ctx = {
    console, JSON, Math, Date, Object, Array, String, Number, Error, isFinite, isNaN, parseInt, Intl,
    Utilities: {
      getUuid: () => crypto.randomUUID(),
      newBlob: (s) => ({ getBytes: () => signed(Buffer.from(String(s), 'utf8')) }),
      DigestAlgorithm: { SHA_256: 'sha256' },
      computeDigest: (alg, bytes) => signed(crypto.createHash(alg).update(toBuf(bytes)).digest()),
      computeHmacSha256Signature: (value, key) => signed(crypto.createHmac('sha256', toBuf(key)).update(toBuf(value)).digest()),
      formatDate
    },
    SpreadsheetApp: { getActiveSpreadsheet: () => ss, openById: () => ss, flush: () => {} },
    CacheService: { getScriptCache: () => ({
      get: (k) => { const e = cache.get(k); if (!e) return null; if (e.exp < Date.now()) { cache.delete(k); return null; } return e.v; },
      put: (k, v, sec = 600) => { cache.set(k, { v: String(v), exp: Date.now() + sec * 1000 }); },
      remove: (k) => cache.delete(k),
      removeAll: (ks) => ks.forEach((k) => cache.delete(k))
    }) },
    LockService: { getScriptLock: () => ({ tryLock: () => true, waitLock: () => {}, releaseLock: () => {} }) },
    PropertiesService: { getScriptProperties: () => ({
      getProperty: (k) => (props.has(k) ? props.get(k) : null), setProperty: (k, v) => props.set(k, String(v)), deleteProperty: (k) => props.delete(k)
    }) },
    MailApp: { sendEmail: (m) => outbox.push(m) },
    ContentService: { MimeType: { JSON: 'json' }, createTextOutput: (s) => ({ setMimeType() { return this; }, getContent: () => s }) },
    Logger: { log: () => {} }
  };
  vm.createContext(ctx);
  const dir = path.join(__dirname, '..', 'backend');
  ['Config', 'Utilities', 'Database', 'Security', 'Leveling', 'OTP', 'Users', 'Authentication', 'Achievements', 'Quests', 'Admin', 'Code']
    .forEach((f) => vm.runInContext(fs.readFileSync(path.join(dir, f + '.gs'), 'utf8'), ctx, { filename: f + '.gs' }));
  ctx.__sheets = sheets; ctx.__outbox = outbox; ctx.__cache = cache; ctx.__props = props;
  /** Call the web app the way the frontend does. */
  ctx.call = (action, data, token) => JSON.parse(ctx.doPost({ postData: { contents: JSON.stringify({ action, data, token }) } }).getContent());
  return ctx;
}

module.exports = { createContext, signed };
