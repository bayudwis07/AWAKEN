/**
 * AWAKEN — OTP.gs
 * 6-digit email codes for account verification (REGISTER) and password reset (RESET).
 * Codes are never stored: only HMAC-SHA256(code, PEPPER + OTP_ID).
 * Mail is sent with MailApp from the Google account that deploys the web app (its Gmail mailbox).
 */

var OTP_PURPOSE = { REGISTER: 'REGISTER', RESET: 'RESET' };

function otpHash_(code, otpId) { return toHex(hmacBytes_(bytes_(String(code)), bytes_(pepper_() + otpId))); }

function latestOtp_(email, purpose) {
  var rows = dbFilter('OTP_VERIFICATION', function (r) { return r.Email === email && r.Purpose === purpose; });
  rows.sort(function (a, b) { return a.CreatedAt < b.CreatedAt ? 1 : -1; });
  return rows[0] || null;
}

/** Creates a new code (invalidating earlier ones) and emails it. Caller holds the lock. */
function issueOtp(user, purpose) {
  var email = user.Email;
  var last = latestOtp_(email, purpose);
  if (last) {
    var wait = APP.OTP_RESEND_COOLDOWN_SEC - Math.floor((Date.now() - Date.parse(last.CreatedAt)) / 1000);
    if (wait > 0) { var e = new AppError('OTP_COOLDOWN', 'Please wait ' + wait + ' seconds before requesting a new code.', 429); e.retryAfter = wait; throw e; }
  }
  rateLimit('otp_' + purpose, email, APP.OTP_MAX_PER_HOUR, 3600);

  var stale = dbFilter('OTP_VERIFICATION', function (r) { return r.Email === email && r.Purpose === purpose && r.Status === 'ACTIVE'; });
  stale.forEach(function (r) { r.Status = 'REPLACED'; });
  if (stale.length) dbUpdateMany('OTP_VERIFICATION', stale);

  var code = randomOtp();
  var otpId = newId('OTP');
  var expires = new Date(Date.now() + APP.OTP_TTL_MINUTES * 60000).toISOString();
  dbInsert('OTP_VERIFICATION', { OTP_ID: otpId, UserID: user.UserID, Email: email, Purpose: purpose,
    OTPHash: otpHash_(code, otpId), ExpiresAt: expires, Attempts: 0, Status: 'ACTIVE', CreatedAt: nowIso() });
  sendOtpEmail_(user, code, purpose);
  return { expiresAt: expires, cooldown: APP.OTP_RESEND_COOLDOWN_SEC, ttlMinutes: APP.OTP_TTL_MINUTES };
}

/** Checks a code. Returns the OTP row on success; throws a specific error otherwise. Caller holds the lock. */
function checkOtp(email, purpose, code) {
  if (!/^\d{6}$/.test(String(code || ''))) fail('INVALID_OTP', 'Enter the 6-digit code.');
  var row = latestOtp_(email, purpose);
  if (!row || row.Status !== 'ACTIVE') fail('INVALID_OTP', 'This code is no longer valid. Request a new one.');
  if (Date.parse(row.ExpiresAt) <= Date.now()) { dbUpdate('OTP_VERIFICATION', row, { Status: 'EXPIRED' }); fail('OTP_EXPIRED', 'This code has expired. Request a new one.'); }
  var attempts = toNum(row.Attempts, 0);
  if (attempts >= APP.OTP_MAX_ATTEMPTS) { dbUpdate('OTP_VERIFICATION', row, { Status: 'LOCKED' }); fail('OTP_LOCKED', 'Too many wrong codes. Request a new one.'); }
  if (!constantTimeEquals(otpHash_(code, row.OTP_ID), row.OTPHash)) {
    attempts++;
    dbUpdate('OTP_VERIFICATION', row, { Attempts: attempts, Status: attempts >= APP.OTP_MAX_ATTEMPTS ? 'LOCKED' : 'ACTIVE' });
    var err = new AppError('INVALID_OTP', 'Incorrect code.', 400);
    err.attemptsLeft = Math.max(0, APP.OTP_MAX_ATTEMPTS - attempts);
    throw err;
  }
  dbUpdate('OTP_VERIFICATION', row, { Status: 'USED', Attempts: attempts });
  return row;
}

function escHtml_(s) {
  return String(s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; });
}

function sendOtpEmail_(user, code, purpose) {
  var id = user.Language === 'id';
  var name = escHtml_(user.DisplayName || user.FullName || user.Username);
  var title = purpose === OTP_PURPOSE.RESET
    ? (id ? 'Kode reset kata sandi AWAKEN' : 'Your AWAKEN password reset code')
    : (id ? 'Kode verifikasi AWAKEN' : 'Your AWAKEN verification code');
  var intro = purpose === OTP_PURPOSE.RESET
    ? (id ? 'Gunakan kode ini untuk mengatur ulang kata sandimu.' : 'Use this code to reset your password.')
    : (id ? 'Gunakan kode ini untuk mengaktifkan akunmu.' : 'Use this code to activate your account.');
  var expiry = id ? 'Kode berlaku ' + APP.OTP_TTL_MINUTES + ' menit. Jangan bagikan kode ini kepada siapa pun.'
    : 'The code expires in ' + APP.OTP_TTL_MINUTES + ' minutes. Never share it with anyone.';
  var ignore = id ? 'Jika kamu tidak meminta kode ini, abaikan email ini.' : 'If you did not request this, you can ignore this email.';
  var html =
    '<div style="font-family:Inter,Arial,sans-serif;max-width:480px;margin:auto;padding:24px;border:1px solid #eee;border-radius:12px">' +
    '<div style="color:#FF7A18;font-weight:700;letter-spacing:2px">AWAKEN · SYSTEM</div>' +
    '<p>' + (id ? 'Halo ' : 'Hi ') + name + ',</p><p>' + intro + '</p>' +
    '<div style="font-size:32px;font-weight:700;letter-spacing:8px;background:#F7F8FA;padding:16px;text-align:center;border-radius:8px">' + code + '</div>' +
    '<p style="color:#737373;font-size:13px">' + expiry + '<br>' + ignore + '</p></div>';
  MailApp.sendEmail({
    to: user.Email,
    subject: title,
    body: intro + '\n\n' + code + '\n\n' + expiry + '\n' + ignore,
    htmlBody: html,
    name: PropertiesService.getScriptProperties().getProperty('MAIL_SENDER_NAME') || 'AWAKEN System'
  });
}
