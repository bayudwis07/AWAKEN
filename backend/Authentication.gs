/**
 * AWAKEN — Authentication.gs
 * Register → email OTP → activate; login/logout; forgot/reset password.
 * Password hashing runs outside the lock (it is the slow part); writes run inside it.
 */

function register(data) {
  if (!toBool(getSetting('REGISTRATION_OPEN'))) fail('REGISTRATION_CLOSED', 'Registration is currently closed.', 403);
  var email = validateEmail(data.email);
  rateLimit('register', email, 5, 3600);
  var fullName = cleanText(reqStr(data, 'fullName', { min: 2, max: 80 }));
  var username = reqStr(data, 'username', { pattern: USERNAME_RE });
  var password = String(data.password || '');
  validatePassword(password, data.confirmPassword);
  var occupation = reqStr(data, 'occupation', { oneOf: OCCUPATIONS });
  var language = reqStr(data, 'language', { optional: true, def: getSetting('DEFAULT_LANGUAGE') || 'id', oneOf: APP.LANGUAGES });
  var tz = reqStr(data, 'timeZone', { optional: true, def: APP.DEFAULT_TIMEZONE });
  if (!isValidTimeZone(tz)) fail('VALIDATION', 'Time zone is invalid');
  var dob = validateDob_(reqStr(data, 'dateOfBirth', { optional: true }));
  var h = hashPassword(password);

  return withLock(function () {
    var byEmail = findUserByEmail(email);
    var byName = findUserByUsername(username);
    if (byEmail && byEmail.Status !== USER_STATUS.PENDING) fail('EMAIL_TAKEN', 'This email is already registered.', 409);
    if (byName && (!byEmail || byName.UserID !== byEmail.UserID)) fail('USERNAME_TAKEN', 'This username is taken.', 409);
    var t = nowIso();
    var fields = {
      Username: username, FullName: fullName, DisplayName: fullName.split(' ')[0], Email: email,
      Role: ROLES.USER, Occupation: occupation, Language: language, Theme: 'system', TimeZone: tz,
      DateOfBirth: dob, Bio: '', Avatar: 'sword', Level: 1, TotalEXP: 0, Rank: 'F', Status: USER_STATUS.PENDING,
      FailedLogins: 0, LockedUntil: '', LastLoginAt: '', LastRolloverDate: '', UpdatedAt: t
    };
    Object.keys(h).forEach(function (k) { fields[k] = h[k]; });
    var user;
    if (byEmail) { user = dbUpdate('USERS', byEmail, fields); } // unverified re-registration replaces the pending record
    else { fields.UserID = newId('USR'); fields.CreatedAt = t; user = dbInsert('USERS', fields); getStatsRow(user.UserID); }
    var otp = issueOtpSafe_(user, OTP_PURPOSE.REGISTER);
    logActivity(user.UserID, 'REGISTER', 'Account created, awaiting verification');
    return { email: email, otp: otp };
  });
}

/** For re-registration the 60 s cooldown should not block: report it instead of failing the whole call. */
function issueOtpSafe_(user, purpose) {
  try { return issueOtp(user, purpose); }
  catch (e) { if (e.code === 'OTP_COOLDOWN') return { cooldown: e.retryAfter, ttlMinutes: APP.OTP_TTL_MINUTES, reused: true }; throw e; }
}

function verifyRegistration(data) {
  var email = validateEmail(data.email);
  rateLimit('verify', email, 15, 900);
  return withLock(function () {
    var user = findUserByEmail(email);
    if (!user || user.Status !== USER_STATUS.PENDING) fail('INVALID_OTP', 'This code is no longer valid. Request a new one.');
    checkOtp(email, OTP_PURPOSE.REGISTER, data.code);
    dbUpdate('USERS', user, { Status: USER_STATUS.ACTIVE, LastLoginAt: nowIso(), UpdatedAt: nowIso() });
    var seeded = seedQuestsForUser(user);
    logActivity(user.UserID, 'VERIFY', 'Email verified, ' + seeded + ' starter quests added');
    var s = createSession(user, false);
    return { token: s.token, expiresAt: s.expiresAt, user: publicUser(user) };
  });
}

function resendOtp(data) {
  var email = validateEmail(data.email);
  var purpose = reqStr(data, 'purpose', { oneOf: [OTP_PURPOSE.REGISTER, OTP_PURPOSE.RESET] });
  rateLimit('resend', email, 10, 3600);
  return withLock(function () {
    var user = findUserByEmail(email);
    var wanted = purpose === OTP_PURPOSE.REGISTER ? USER_STATUS.PENDING : USER_STATUS.ACTIVE;
    if (!user || user.Status !== wanted) return { sent: true, cooldown: APP.OTP_RESEND_COOLDOWN_SEC }; // no account enumeration
    var otp = issueOtp(user, purpose);
    return { sent: true, cooldown: otp.cooldown, expiresAt: otp.expiresAt };
  });
}

function login(data) {
  var identifier = reqStr(data, 'identifier', { max: 254 });
  var password = String(data.password || '');
  if (!password) fail('VALIDATION', 'password is required');
  rateLimit('login', identifier, 10, 900);
  var user = findUserByLogin(identifier);
  if (!user) fail('INVALID_CREDENTIALS', 'Incorrect email/username or password.', 401);
  if (user.LockedUntil && Date.parse(user.LockedUntil) > Date.now()) fail('ACCOUNT_LOCKED', 'Too many failed attempts. Try again in a few minutes.', 423);
  var ok = verifyPassword(password, user);

  return withLock(function () {
    var fresh = findUserById(user.UserID);
    if (!ok) {
      var fails = toNum(fresh.FailedLogins, 0) + 1;
      var ch = { FailedLogins: fails };
      if (fails >= APP.LOGIN_MAX_FAILS) { ch.LockedUntil = new Date(Date.now() + APP.LOGIN_LOCK_MINUTES * 60000).toISOString(); ch.FailedLogins = 0; }
      dbUpdate('USERS', fresh, ch);
      logActivity(fresh.UserID, 'LOGIN_FAILED', 'Wrong password' + (ch.LockedUntil ? ', account locked ' + APP.LOGIN_LOCK_MINUTES + ' min' : ''));
      fail('INVALID_CREDENTIALS', 'Incorrect email/username or password.', 401);
    }
    if (fresh.Status === USER_STATUS.PENDING) { var e = new AppError('NOT_VERIFIED', 'Please verify your email first.', 403); e.email = fresh.Email; throw e; }
    if (fresh.Status === USER_STATUS.SUSPENDED) fail('ACCOUNT_SUSPENDED', 'This account is suspended. Contact support.', 403);
    if (fresh.Status !== USER_STATUS.ACTIVE) fail('ACCOUNT_INACTIVE', 'This account is inactive. Contact support.', 403);
    dbUpdate('USERS', fresh, { FailedLogins: 0, LockedUntil: '', LastLoginAt: nowIso() });
    var s = createSession(fresh, toBool(data.remember));
    logActivity(fresh.UserID, 'LOGIN', 'Signed in' + (toBool(data.remember) ? ' (remember me)' : ''));
    return { token: s.token, expiresAt: s.expiresAt, user: publicUser(fresh) };
  });
}

function logout(token, user) {
  return withLock(function () {
    revokeSession(token);
    logActivity(user.UserID, 'LOGOUT', 'Signed out');
    return { loggedOut: true };
  });
}

function forgotPassword(data) {
  var email = validateEmail(data.email);
  rateLimit('forgot', email, 5, 3600);
  withLock(function () {
    var user = findUserByEmail(email);
    if (!user || user.Status !== USER_STATUS.ACTIVE) return;
    try { issueOtp(user, OTP_PURPOSE.RESET); logActivity(user.UserID, 'RESET_REQUEST', 'Password reset code sent'); }
    catch (e) { if (!(e instanceof AppError)) throw e; } // cooldown/rate limits stay silent: same answer for every email
  });
  return { sent: true, cooldown: APP.OTP_RESEND_COOLDOWN_SEC };
}

function resetPassword(data) {
  var email = validateEmail(data.email);
  rateLimit('reset', email, 10, 900);
  var password = String(data.password || '');
  validatePassword(password, data.confirmPassword);
  var h = hashPassword(password);
  return withLock(function () {
    var user = findUserByEmail(email);
    if (!user || user.Status !== USER_STATUS.ACTIVE) fail('INVALID_OTP', 'This code is no longer valid. Request a new one.');
    checkOtp(email, OTP_PURPOSE.RESET, data.code);
    h.FailedLogins = 0; h.LockedUntil = ''; h.UpdatedAt = nowIso();
    dbUpdate('USERS', user, h);
    revokeAllSessions(user.UserID);
    logActivity(user.UserID, 'PASSWORD_RESET', 'Password reset by email code; all sessions signed out');
    return { reset: true };
  });
}

/** Run once from the editor. Reads ADMIN_EMAIL, ADMIN_USERNAME, ADMIN_INITIAL_PASSWORD from Script Properties. */
function createAdmin() {
  var props = PropertiesService.getScriptProperties();
  var email = validateEmail(props.getProperty('ADMIN_EMAIL'));
  var username = props.getProperty('ADMIN_USERNAME') || 'admin';
  var pw = props.getProperty('ADMIN_INITIAL_PASSWORD');
  if (!USERNAME_RE.test(username)) fail('VALIDATION', 'ADMIN_USERNAME must be 3-20 letters, numbers, _ or .');
  validatePassword(pw);
  var h = hashPassword(pw);
  var result = withLock(function () {
    var existing = findUserByEmail(email);
    if (existing) { dbUpdate('USERS', existing, { Role: ROLES.ADMIN, Status: USER_STATUS.ACTIVE, UpdatedAt: nowIso() }); return 'Promoted existing user ' + email + ' to ADMIN'; }
    if (findUserByUsername(username)) fail('USERNAME_TAKEN', 'ADMIN_USERNAME is taken');
    var t = nowIso();
    var u = { UserID: newId('USR'), Username: username, FullName: 'Administrator', DisplayName: 'Admin', Email: email, Role: ROLES.ADMIN,
      Occupation: 'General', Language: 'id', Theme: 'system', TimeZone: APP.DEFAULT_TIMEZONE, Avatar: 'crown', Level: 1, TotalEXP: 0,
      Rank: 'F', Status: USER_STATUS.ACTIVE, FailedLogins: 0, CreatedAt: t, UpdatedAt: t };
    Object.keys(h).forEach(function (k) { u[k] = h[k]; });
    dbInsert('USERS', u);
    getStatsRow(u.UserID);
    logActivity(u.UserID, 'ADMIN_CREATED', 'Admin account created from Script Properties');
    return 'Created admin ' + email;
  });
  props.deleteProperty('ADMIN_INITIAL_PASSWORD');
  Logger.log(result + '. ADMIN_INITIAL_PASSWORD was removed from Script Properties; change the password after first sign-in.');
  return result;
}

/** Editor helper: promote an existing verified user. */
function promoteToAdmin(email) {
  return withLock(function () {
    var u = findUserByEmail(email);
    if (!u) fail('NOT_FOUND', 'No user with that email');
    dbUpdate('USERS', u, { Role: ROLES.ADMIN, UpdatedAt: nowIso() });
    logActivity(u.UserID, 'ROLE_CHANGE', 'Promoted to ADMIN from the editor');
    return 'ok';
  });
}
