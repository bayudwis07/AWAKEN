/**
 * AWAKEN — Database.gs
 * Google Sheets as a table store: one sheet per table, row 1 = headers, every column formatted as plain text
 * so Sheets never turns ids, dates or hashes into numbers/dates. Reads are memoised for the current execution
 * and every write goes through one batched setValues call.
 */

var DB_MEMO_ = {};
var SS_ = null;

function db_() {
  if (SS_) return SS_;
  var id = PropertiesService.getScriptProperties().getProperty('SPREADSHEET_ID');
  SS_ = id ? SpreadsheetApp.openById(id) : SpreadsheetApp.getActiveSpreadsheet();
  if (!SS_) fail('CONFIG', 'Spreadsheet not configured. Set SPREADSHEET_ID or bind the script.', 500);
  return SS_;
}

function sheet_(name) {
  var sh = db_().getSheetByName(name);
  if (!sh) fail('CONFIG', 'Missing sheet ' + name + '. Run initDatabase().', 500);
  return sh;
}

function table_(name) {
  if (DB_MEMO_[name]) return DB_MEMO_[name];
  var sh = sheet_(name);
  var values = sh.getDataRange().getValues();
  var headers = values.length ? values[0].map(String) : SHEETS[name].slice();
  var rows = [];
  for (var i = 1; i < values.length; i++) {
    var r = values[i];
    if (r.join('') === '') continue; // skip blank rows
    var o = { _row: i + 1 };
    for (var c = 0; c < headers.length; c++) {
      var v = r[c];
      o[headers[c]] = v instanceof Date ? v.toISOString() : v;
    }
    rows.push(o);
  }
  DB_MEMO_[name] = { sheet: sh, headers: headers, rows: rows };
  return DB_MEMO_[name];
}

function dbClearMemo(name) { if (name) delete DB_MEMO_[name]; else DB_MEMO_ = {}; }
function dbAll(name) { return table_(name).rows; }
function dbFind(name, fn) { var rows = dbAll(name); for (var i = 0; i < rows.length; i++) if (fn(rows[i])) return rows[i]; return null; }
function dbFilter(name, fn) { return dbAll(name).filter(fn); }

function rowValues_(headers, obj) {
  return headers.map(function (h) { var v = obj[h]; return v === undefined || v === null ? '' : v; });
}

function dbInsert(name, obj) { return dbInsertMany(name, [obj])[0]; }

function dbInsertMany(name, objs) {
  if (!objs.length) return [];
  var t = table_(name);
  var start = t.sheet.getLastRow() + 1;
  var values = objs.map(function (o) { return rowValues_(t.headers, o); });
  t.sheet.getRange(start, 1, values.length, t.headers.length).setValues(values);
  objs.forEach(function (o, i) { o._row = start + i; t.rows.push(o); });
  return objs;
}

function dbUpdate(name, row, changes) {
  var t = table_(name);
  Object.keys(changes).forEach(function (k) { row[k] = changes[k]; });
  t.sheet.getRange(row._row, 1, 1, t.headers.length).setValues([rowValues_(t.headers, row)]);
  return row;
}

/** Update many rows of one table; contiguous or not, each is one setValues (rows are usually few). */
function dbUpdateMany(name, rows) {
  var t = table_(name);
  rows.forEach(function (row) { t.sheet.getRange(row._row, 1, 1, t.headers.length).setValues([rowValues_(t.headers, row)]); });
}

function dbDelete(name, row) {
  sheet_(name).deleteRow(row._row);
  dbClearMemo(name); // row numbers shift
}

/** Run fn while holding the script lock; memo is cleared so fn sees fresh data written by other executions. */
function withLock(fn) {
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(20000)) fail('BUSY', 'The system is busy. Please try again.', 503);
  try {
    dbClearMemo();
    var result = fn();
    SpreadsheetApp.flush();
    return result;
  } finally {
    lock.releaseLock();
  }
}

/* ---------------- Cached config / settings (non-sensitive) ---------------- */

function cacheGetJson_(key) {
  var v = CacheService.getScriptCache().get(key);
  return v ? JSON.parse(v) : null;
}
function cachePutJson_(key, obj, sec) {
  try { CacheService.getScriptCache().put(key, JSON.stringify(obj), sec || APP.CONFIG_CACHE_SECONDS); } catch (e) { /* value too large: skip cache */ }
}

var KV_MEMO_ = {};

function kvTable_(name, keyCol, valCol) {
  if (KV_MEMO_[name]) return KV_MEMO_[name];
  var cacheKey = 'kv_' + name;
  var cached = cacheGetJson_(cacheKey);
  if (cached) return (KV_MEMO_[name] = cached);
  var out = {};
  dbAll(name).forEach(function (r) {
    var v = r[valCol];
    try { v = JSON.parse(v); } catch (e) { /* keep string */ }
    out[r[keyCol]] = v;
  });
  cachePutJson_(cacheKey, out);
  return (KV_MEMO_[name] = out);
}

function getConfig(key) {
  var all = kvTable_('SYSTEM_CONFIG', 'ConfigKey', 'ConfigValue');
  return all[key] !== undefined ? all[key] : DEFAULT_CONFIG[key];
}

function getSetting(key) {
  var all = kvTable_('SETTINGS', 'SettingKey', 'SettingValue');
  return all[key] !== undefined ? all[key] : DEFAULT_SETTINGS[key];
}

function getAllSettings() {
  var all = kvTable_('SETTINGS', 'SettingKey', 'SettingValue');
  var out = {};
  Object.keys(DEFAULT_SETTINGS).forEach(function (k) { out[k] = all[k] !== undefined ? all[k] : DEFAULT_SETTINGS[k]; });
  return out;
}

function setKv_(name, keyCol, valCol, idCol, idPrefix, key, value) {
  var str = typeof value === 'string' ? value : JSON.stringify(value);
  var row = dbFind(name, function (r) { return r[keyCol] === key; });
  var ch = {}; ch[valCol] = str; ch.UpdatedAt = nowIso();
  if (row) dbUpdate(name, row, ch);
  else { var o = {}; o[idCol] = newId(idPrefix); o[keyCol] = key; o[valCol] = str; o.UpdatedAt = ch.UpdatedAt; dbInsert(name, o); }
  CacheService.getScriptCache().remove('kv_' + name);
  delete KV_MEMO_[name];
}
function setConfig(key, value) { setKv_('SYSTEM_CONFIG', 'ConfigKey', 'ConfigValue', 'ConfigID', 'CFG', key, value); }
function setSetting(key, value) { setKv_('SETTINGS', 'SettingKey', 'SettingValue', 'SettingID', 'SET', key, String(value)); }

/* ---------------- Initialisation & validation ---------------- */

/**
 * Run once from the Apps Script editor (and again after upgrades; it is idempotent).
 * Creates missing sheets, adds missing columns, applies text format, seeds config, settings,
 * achievements and quest templates.
 */
function initDatabase() {
  var ss = db_();
  Object.keys(SHEETS).forEach(function (name) {
    var headers = SHEETS[name];
    var sh = ss.getSheetByName(name) || ss.insertSheet(name);
    var lastCol = Math.max(sh.getLastColumn(), 1);
    var existing = sh.getRange(1, 1, 1, lastCol).getValues()[0].map(String).filter(String);
    var missing = headers.filter(function (h) { return existing.indexOf(h) === -1; });
    var all = existing.concat(missing);
    if (missing.length) sh.getRange(1, 1, 1, all.length).setValues([all]);
    sh.getRange(1, 1, sh.getMaxRows(), all.length).setNumberFormat('@');
    sh.getRange(1, 1, 1, all.length).setFontWeight('bold').setBackground('#FF7A18').setFontColor('#FFFFFF');
    sh.setFrozenRows(1);
  });
  dbClearMemo();

  var t = nowIso();
  var cfg = dbAll('SYSTEM_CONFIG').map(function (r) { return r.ConfigKey; });
  var newCfg = Object.keys(DEFAULT_CONFIG).filter(function (k) { return cfg.indexOf(k) === -1; }).map(function (k) {
    return { ConfigID: newId('CFG'), ConfigKey: k, ConfigValue: JSON.stringify(DEFAULT_CONFIG[k]), UpdatedAt: t };
  });
  if (cfg.indexOf('DB_VERSION') === -1) newCfg.push({ ConfigID: newId('CFG'), ConfigKey: 'DB_VERSION', ConfigValue: String(APP.DB_VERSION), UpdatedAt: t });
  dbInsertMany('SYSTEM_CONFIG', newCfg);

  var st = dbAll('SETTINGS').map(function (r) { return r.SettingKey; });
  dbInsertMany('SETTINGS', Object.keys(DEFAULT_SETTINGS).filter(function (k) { return st.indexOf(k) === -1; }).map(function (k) {
    return { SettingID: newId('SET'), SettingKey: k, SettingValue: DEFAULT_SETTINGS[k], UpdatedAt: t };
  }));

  var ach = dbAll('ACHIEVEMENTS').map(function (r) { return r.AchievementID; });
  dbInsertMany('ACHIEVEMENTS', DEFAULT_ACHIEVEMENTS.filter(function (a) { return ach.indexOf(a[0]) === -1; }).map(function (a) {
    return { AchievementID: a[0], AchievementName: a[1], AchievementNameID: a[2], Description: a[3], DescriptionID: a[4],
      Rarity: a[5], Icon: a[6], RequirementType: a[7], RequirementValue: a[8], Active: 'true' };
  }));

  if (!dbAll('QUEST_TEMPLATES').length) {
    dbInsertMany('QUEST_TEMPLATES', DEFAULT_TEMPLATES.map(function (q) {
      return { TemplateID: newId('TPL'), Occupation: q[0], QuestTitle: q[1], Description: q[2], Category: q[3],
        Difficulty: q[4], QuestType: q[5], RelatedStat: q[6], Active: 'true', CreatedAt: t };
    }));
  }

  var cache = CacheService.getScriptCache();
  cache.removeAll(['kv_SYSTEM_CONFIG', 'kv_SETTINGS', 'achievements_all']);
  KV_MEMO_ = {};
  var props = PropertiesService.getScriptProperties();
  if (!props.getProperty('PEPPER')) props.setProperty('PEPPER', randomHex(32));
  return validateDatabase();
}

/** Checks every sheet exists with its required headers. Returns a report object. */
function validateDatabase() {
  var ss = db_();
  var report = { ok: true, sheets: {} };
  Object.keys(SHEETS).forEach(function (name) {
    var sh = ss.getSheetByName(name);
    if (!sh) { report.ok = false; report.sheets[name] = 'missing'; return; }
    var headers = sh.getRange(1, 1, 1, Math.max(sh.getLastColumn(), 1)).getValues()[0].map(String);
    var missing = SHEETS[name].filter(function (h) { return headers.indexOf(h) === -1; });
    if (missing.length) { report.ok = false; report.sheets[name] = 'missing columns: ' + missing.join(', '); }
    else report.sheets[name] = 'ok (' + Math.max(sh.getLastRow() - 1, 0) + ' rows)';
  });
  Logger.log(JSON.stringify(report, null, 2));
  return report;
}

/** Optional housekeeping: run from a daily time-driven trigger to drop expired sessions and OTPs. */
function cleanupExpired() {
  return withLock(function () {
    var now = Date.now();
    ['SESSIONS', 'OTP_VERIFICATION'].forEach(function (name) {
      var t = table_(name);
      var keep = t.rows.filter(function (r) { return Date.parse(r.ExpiresAt) > now && r.Status !== 'REVOKED' && r.Status !== 'USED'; });
      if (keep.length === t.rows.length) return;
      var lastRow = t.sheet.getLastRow();
      if (lastRow > 1) t.sheet.getRange(2, 1, lastRow - 1, t.headers.length).clearContent();
      if (keep.length) t.sheet.getRange(2, 1, keep.length, t.headers.length).setValues(keep.map(function (r) { return rowValues_(t.headers, r); }));
      dbClearMemo(name);
    });
    return true;
  });
}
