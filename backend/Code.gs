/**
 * AWAKEN — Code.gs
 * Web App entry point and router.
 *
 * Protocol (see README "API"): the frontend POSTs a JSON string with Content-Type text/plain
 * (a "simple" CORS request, so the browser sends no preflight, which Apps Script cannot answer):
 *   { "action": "quest.complete", "token": "<session token or omitted>", "data": { ... } }
 * Response: { "ok": true, "data": ... }  or  { "ok": false, "error": { "code", "message", ... } }
 * The session token travels in the body because Apps Script cannot read custom request headers.
 * No cookies are used, so cross-site request forgery has nothing to ride on.
 */

/** auth: 'public' | 'user' | 'admin'. Role and identity always come from the server-side session. */
var ROUTES = {
  'public.config': { auth: 'public', fn: function () { return publicConfig(); } },
  'auth.register': { auth: 'public', fn: function (d) { return register(d); } },
  'auth.verifyOtp': { auth: 'public', fn: function (d) { return verifyRegistration(d); } },
  'auth.resendOtp': { auth: 'public', fn: function (d) { return resendOtp(d); } },
  'auth.login': { auth: 'public', fn: function (d) { return login(d); } },
  'auth.forgotPassword': { auth: 'public', fn: function (d) { return forgotPassword(d); } },
  'auth.resetPassword': { auth: 'public', fn: function (d) { return resetPassword(d); } },
  'auth.logout': { auth: 'user', fn: function (d, u, token) { return logout(token, u); } },
  'auth.me': { auth: 'user', fn: function (d, u) { return { user: publicUser(u) }; } },

  'user.dashboard': { auth: 'user', fn: function (d, u) { return getDashboard(u); } },
  'user.profile': { auth: 'user', fn: function (d, u) { return getProfile(u); } },
  'user.updateProfile': { auth: 'user', fn: function (d, u) { return updateProfile(u, d); } },
  'user.updatePreferences': { auth: 'user', fn: function (d, u) { return updatePreferences(u, d); } },
  'user.changePassword': { auth: 'user', fn: function (d, u) { return changePassword(u, d); } },
  'user.activity': { auth: 'user', fn: function (d, u) { return getActivity(u, d); } },

  'quest.list': { auth: 'user', fn: function (d, u) { return listQuests(u, d); } },
  'quest.create': { auth: 'user', fn: function (d, u) { return createQuest(u, d); } },
  'quest.update': { auth: 'user', fn: function (d, u) { return updateQuest(u, d); } },
  'quest.delete': { auth: 'user', fn: function (d, u) { return deleteQuest(u, d); } },
  'quest.start': { auth: 'user', fn: function (d, u) { return transitionQuest(u, d, 'start'); } },
  'quest.cancel': { auth: 'user', fn: function (d, u) { return transitionQuest(u, d, 'cancel'); } },
  'quest.fail': { auth: 'user', fn: function (d, u) { return transitionQuest(u, d, 'fail'); } },
  'quest.progress': { auth: 'user', fn: function (d, u) { return transitionQuest(u, d, 'progress'); } },
  'quest.complete': { auth: 'user', fn: function (d, u) { return completeQuest(u, d); } },
  'quest.history': { auth: 'user', fn: function (d, u) { return questHistory(u, d); } },
  'daily.get': { auth: 'user', fn: function (d, u) { return getDaily(u); } },
  'daily.recovery': { auth: 'user', fn: function (d, u) { return addRecoveryQuest(u); } },
  'achievement.list': { auth: 'user', fn: function (d, u) { return listAchievements(u); } },

  'admin.stats': { auth: 'admin', fn: function () { return adminStats(); } },
  'admin.users.list': { auth: 'admin', fn: function (d) { return adminListUsers(d); } },
  'admin.users.get': { auth: 'admin', fn: function (d) { return adminGetUser(d); } },
  'admin.users.setStatus': { auth: 'admin', fn: function (d, u) { return adminSetUserStatus(u, d); } },
  'admin.users.setRole': { auth: 'admin', fn: function (d, u) { return adminSetUserRole(u, d); } },
  'admin.users.resetPassword': { auth: 'admin', fn: function (d, u) { return adminResetPassword(u, d); } },
  'admin.templates.list': { auth: 'admin', fn: function () { return adminListTemplates(); } },
  'admin.templates.save': { auth: 'admin', fn: function (d, u) { return adminSaveTemplate(u, d); } },
  'admin.templates.delete': { auth: 'admin', fn: function (d, u) { return adminDeleteTemplate(u, d); } },
  'admin.config.get': { auth: 'admin', fn: function () { return adminGetConfig(); } },
  'admin.config.update': { auth: 'admin', fn: function (d, u) { return adminUpdateConfig(u, d); } },
  'admin.achievements.list': { auth: 'admin', fn: function () { return adminListAchievements(); } },
  'admin.achievements.save': { auth: 'admin', fn: function (d, u) { return adminSaveAchievement(u, d); } },
  'admin.achievements.delete': { auth: 'admin', fn: function (d, u) { return adminDeleteAchievement(u, d); } },
  'admin.settings.get': { auth: 'admin', fn: function () { return getAllSettings(); } },
  'admin.settings.update': { auth: 'admin', fn: function (d, u) { return adminUpdateSettings(u, d); } },
  'admin.logs.list': { auth: 'admin', fn: function (d) { return adminListLogs(d); } }
};

var MAINTENANCE_ALLOWED_ = { 'public.config': 1, 'auth.login': 1, 'auth.logout': 1, 'auth.me': 1 };

function publicConfig() {
  var s = getAllSettings();
  return {
    appName: s.APP_NAME, version: APP.VERSION, registrationOpen: toBool(s.REGISTRATION_OPEN), maintenance: toBool(s.MAINTENANCE_MODE),
    defaultLanguage: s.DEFAULT_LANGUAGE, announcement: s.ANNOUNCEMENT, supportEmail: s.SUPPORT_EMAIL,
    occupations: OCCUPATIONS, categories: CATEGORIES, questTypes: QUEST_TYPES, difficulties: DIFFICULTIES, stats: STATS,
    expRewards: getConfig('EXP_REWARDS'), ranks: rankTable_(), otp: { ttlMinutes: APP.OTP_TTL_MINUTES, cooldown: APP.OTP_RESEND_COOLDOWN_SEC }
  };
}

function handle_(raw) {
  var req;
  try { req = JSON.parse(raw || '{}'); } catch (e) { fail('BAD_REQUEST', 'Malformed request.'); }
  if (!req || typeof req !== 'object' || typeof req.action !== 'string') fail('BAD_REQUEST', 'Missing action.');
  var route = ROUTES.hasOwnProperty(req.action) ? ROUTES[req.action] : null;
  if (!route) fail('NOT_FOUND', 'Unknown action.', 404);
  var data = req.data && typeof req.data === 'object' && !Array.isArray(req.data) ? req.data : {};
  var user = null;
  if (route.auth !== 'public') {
    user = requireSessionUser(req.token);
    if (route.auth === 'admin' && user.Role !== ROLES.ADMIN) {
      logActivity(user.UserID, 'ACCESS_DENIED', 'Tried admin action ' + req.action);
      fail('FORBIDDEN', 'You do not have permission to do that.', 403);
    }
  }
  if (!MAINTENANCE_ALLOWED_[req.action] && toBool(getSetting('MAINTENANCE_MODE')) && !(user && user.Role === ROLES.ADMIN)) {
    fail('MAINTENANCE', 'AWAKEN is under maintenance. Please try again later.', 503);
  }
  return route.fn(data, user, req.token);
}

function doPost(e) {
  try {
    return jsonOut({ ok: true, data: handle_(e && e.postData ? e.postData.contents : '') });
  } catch (err) {
    if (err instanceof AppError) {
      var body = { code: err.code, message: err.message, status: err.status };
      ['retryAfter', 'attemptsLeft', 'email'].forEach(function (k) { if (err[k] !== undefined) body[k] = err[k]; });
      return jsonOut({ ok: false, error: body });
    }
    console.error(err && err.stack ? err.stack : err);
    return jsonOut({ ok: false, error: { code: 'INTERNAL', message: 'Something went wrong. Please try again.', status: 500 } });
  }
}

/** GET is a health check only; all data goes through POST. */
function doGet() {
  return jsonOut({ ok: true, data: { app: APP.NAME, version: APP.VERSION, time: nowIso() } });
}
