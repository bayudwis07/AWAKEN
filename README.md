# AWAKEN — Your Personal Leveling System

> **Your life is your game. Level up every day.**

AWAKEN turns real-life habits and goals into an RPG: quests give EXP, EXP gives levels, levels and achievements unlock ranks from **F** to **Monarch**, and six character stats (STR, INT, VIT, AGI, WIS, DISC) grow with the kind of quests you finish.

| Layer | Technology |
|---|---|
| Frontend | HTML5, CSS3, vanilla JavaScript (ES2020), Bootstrap 5.3, Bootstrap Icons, Chart.js (lazy-loaded), PWA |
| Backend | Google Apps Script Web App (JSON API) |
| Database | Google Sheets (13 sheets, created by `initDatabase()`) |
| Email | Gmail via `MailApp` (OTP codes for sign-up and password reset) |
| Hosting | Frontend on GitHub Pages, backend on Apps Script |

Languages: **Bahasa Indonesia** (default) and **English**. Themes: **Light**, **Dark**, **System**.

---

## Contents

1. [Project structure](#1-project-structure)
2. [Spreadsheet setup](#2-spreadsheet-setup)
3. [Google Apps Script deployment](#3-google-apps-script-deployment)
4. [Gmail OTP configuration](#4-gmail-otp-configuration)
5. [Admin account initialisation](#5-admin-account-initialisation)
6. [GitHub Pages deployment](#6-github-pages-deployment)
7. [PWA installation](#7-pwa-installation)
8. [How it works](#8-how-it-works) (API, leveling, ranks, daily system)
9. [Security design](#9-security-design)
10. [Performance design](#10-performance-design)
11. [Testing](#11-testing) (automated tests + manual checklist)
12. [Troubleshooting & known limits](#12-troubleshooting--known-limits)

---

## 1. Project structure

```
AWAKEN/
├── index.html               App shell (dashboard, quests, daily, achievements, profile, settings; hash routes)
├── login.html  register.html  verify-otp.html  forgot-password.html  reset-password.html
├── offline.html             Offline fallback served by the service worker
├── manifest.json  service-worker.js
├── assets/
│   ├── css/  themes.css (tokens, light/dark) · style.css (components, auth) · dashboard.css (app shell) · responsive.css
│   ├── js/   config.js      ← the ONLY file you edit: API_URL
│   │         api.js         session storage + API client (timeouts, retries for reads, de-duplication)
│   │         app.js         UI core: shell, theme, toasts, PWA, router, level-up window, charts loader
│   │         translations.js  ID/EN dictionary + I18n helper
│   │         auth.js  dashboard.js  quest.js  leveling.js  achievements.js  settings.js  admin.js
│   └── icons/ icon.svg, icon-192.png, icon-512.png, maskable-512.png, shortcut-96.png
├── admin/   index.html (stats + logs) · users.html · quests.html (templates + EXP config) · achievements.html · settings.html (app settings + ranks)
├── backend/                 Copy these into the Apps Script project
│   ├── Code.gs              doPost router, route table with auth level, doGet health check
│   ├── Config.gs            constants, sheet schemas, default config, achievements, quest templates
│   ├── Database.gs          sheet access, memoised reads, batched writes, LockService, initDatabase(), validateDatabase()
│   ├── Security.gs          SHA-256, HMAC, PBKDF2-HMAC-SHA256, random values, sessions, rate limiting, audit log
│   ├── Authentication.gs    register / verify / login / logout / forgot / reset, createAdmin(), promoteToAdmin()
│   ├── OTP.gs               code issue + check (hashed, 5 min, 5 attempts, 60 s cooldown) and email template
│   ├── Users.gs             public user shape, profile, preferences, password change, dashboard payload
│   ├── Quests.gs            quest CRUD, state machine, EXP-granting completion, history, daily rollover
│   ├── Leveling.gs          EXP curve, level, rank, stats
│   ├── Achievements.gs      aggregates, streaks, unlocking
│   ├── Admin.gs             admin-only operations
│   ├── Utilities.gs         validation, dates, ids, pagination
│   └── appsscript.json      manifest (V8, scopes, web app settings)
├── tests/                   Node tests that run the real backend against mocked Apps Script services
└── README.md
```

The frontend has no build step. Every page works from a sub-folder URL such as `https://you.github.io/AWAKEN/` because all paths are relative.

---

## 2. Spreadsheet setup

1. Go to <https://sheets.new> and create a spreadsheet named **AWAKEN DB**. Use the Google account that should send the OTP emails.
2. Leave it empty. `initDatabase()` (step 3.5) creates and formats these sheets:

| Sheet | Purpose |
|---|---|
| `USERS` | accounts. Spec columns plus `DisplayName, HashVersion, Iterations, PasswordWrap, TimeZone, DateOfBirth, Bio, FailedLogins, LockedUntil, LastLoginAt, LastRolloverDate` |
| `QUESTS` | quests per user. Spec columns plus `Progress, RecurringSchedule, LastCompletedPeriod, CompletionDate, TemplateID, UpdatedAt` |
| `QUEST_HISTORY` | one row per completion/failure; `(QuestID, PeriodKey)` is the uniqueness key that blocks duplicate EXP |
| `CHARACTER_STATS` | STR/INT/VIT/AGI/WIS/DISC per user |
| `ACHIEVEMENTS`, `USER_ACHIEVEMENTS` | definitions (EN + ID text) and unlocks |
| `OTP_VERIFICATION` | hashed codes only, with `Purpose` = REGISTER or RESET |
| `DAILY_ACTIVITY` | per-day COMPLETED / MISSED records used for streaks and consistency |
| `ACTIVITY_LOGS` | audit log (sign-ins, admin actions, level/rank ups, denied access) |
| `SETTINGS` | app settings editable by admins (registration open, maintenance, announcement…) |
| `SYSTEM_CONFIG` | game config as JSON (EXP rewards, stat points, daily EXP cap, level curve, rank requirements) |
| `SESSIONS` | **added**: SHA-256 of each session token, expiry, status |
| `QUEST_TEMPLATES` | **added**: default quests per occupation, managed in the admin panel |

Every column is formatted as plain text, so Sheets never turns ids, dates or hashes into numbers or dates. Do not re-format columns, and do not sort or edit rows by hand while users are active.

---

## 3. Google Apps Script deployment

1. In the spreadsheet: **Extensions → Apps Script**. The script is now bound to the sheet, so `SPREADSHEET_ID` is optional.
2. **Project Settings (gear)**: tick **Show "appsscript.json" manifest file in editor**, and set the time zone to **(GMT+07:00) Bangkok**.
3. Create one script file per file in `backend/` (same names, `.gs`) and paste the contents. Replace `appsscript.json` with `backend/appsscript.json`.
   *Optional (clasp):* `npm i -g @google/clasp`, `clasp login`, `clasp clone <scriptId> --rootDir backend`, then `clasp push`.
4. **Project Settings → Script properties**, add:

   | Property | Value |
   |---|---|
   | `PEPPER` | a long random string (64+ characters). `initDatabase()` creates one if missing. **Never change it later**: every password and OTP hash depends on it. |
   | `PBKDF2_ITERATIONS` | `10000` to start; see 3.8 |
   | `MAIL_SENDER_NAME` | `AWAKEN System` (optional) |
   | `SPREADSHEET_ID` | only if the script is **not** bound to the spreadsheet |

5. In the editor choose `initDatabase` in the function list and **Run**. Approve the permissions (Sheets + send email as you). Check **Execution log**: it prints a validation report, every sheet should say `ok`.
6. **Deploy → New deployment → Select type: Web app**
   - Description: `AWAKEN API v1`
   - Execute as: **Me**
   - Who has access: **Anyone**
   Copy the **Web app URL** (ends with `/exec`).
7. Health check: open the URL in a browser. You should see `{"ok":true,"data":{"app":"AWAKEN",...}}`.
8. **Choosing PBKDF2 iterations.** Run `benchmarkPbkdf2` from the editor. Apps Script crosses into Java for every HMAC call, so iterations are far more expensive than in a browser. Aim for roughly 0.5–1.5 s per hash (sign-in and registration pay this once). Raise `PBKDF2_ITERATIONS` if it is much faster. The iteration count is stored per user, so changing it later only affects new hashes; existing passwords keep working.
9. **Updating code later:** paste the changes, then **Deploy → Manage deployments → Edit (pencil) → Version: New version → Deploy**. The `/exec` URL stays the same. Run `initDatabase()` again after upgrades; it only adds what is missing.
10. *Optional housekeeping:* **Triggers → Add trigger → `cleanupExpired`, time-driven, daily**. It removes expired sessions and OTP rows.

### API protocol (why `text/plain`)

Browsers send a CORS *preflight* (`OPTIONS`) for JSON requests or custom headers, and Apps Script web apps cannot answer it. Apps Script also does not expose request headers to the script. So the frontend sends a **simple request**:

```
POST <API_URL>
Content-Type: text/plain;charset=utf-8

{"action":"quest.complete","token":"<64-hex session token>","data":{"id":"QST_..."}}
```

Response: `{"ok":true,"data":{...}}` or `{"ok":false,"error":{"code":"ALREADY_COMPLETED","message":"...","status":409}}`.
The token travels in the body, never in a URL. No cookies are used, so CSRF has nothing to exploit. All 45 actions are listed in the `ROUTES` table in `Code.gs`, each marked `public`, `user` or `admin`.

---

## 4. Gmail OTP configuration

- Codes are sent with `MailApp.sendEmail` from the Gmail account that deployed the web app ("Execute as: Me"). No API keys or SMTP settings are needed. The OAuth scope is `script.send_mail` (send only; the script cannot read your mailbox).
- Works for recipients on Gmail, Yahoo, Outlook/Hotmail and any other valid domain.
- **Daily quota**: about 100 recipients/day for a free Gmail account and about 1,500/day for Google Workspace. Check with `MailApp.getRemainingDailyQuota()` in the editor. If you expect more sign-ups, deploy from a Workspace account.
- For better deliverability, deploy from a Workspace account on your own domain (SPF/DKIM are then handled by Google). Ask users to check spam for the first message.
- Rules enforced by the server: 6 random digits; stored only as HMAC-SHA256(code, PEPPER + OTP_ID); valid **5 minutes**; **5** wrong tries lock the code; **60 s** resend cooldown; max 6 codes per email per hour; each new code invalidates earlier ones; the account becomes ACTIVE only after a correct code.
- Change the email text in `OTP.gs → sendOtpEmail_` (both languages are there).

---

## 5. Admin account initialisation

Admins are created only from the Apps Script editor, never from the web.

**Option A: new admin account**
1. Script properties: `ADMIN_EMAIL`, `ADMIN_USERNAME` (3–20 letters, numbers, `_` or `.`), `ADMIN_INITIAL_PASSWORD` (must pass the password rules: 8+ characters, upper, lower, number, special).
2. Run `createAdmin` once. It creates an ACTIVE admin and **deletes `ADMIN_INITIAL_PASSWORD`** from Script properties.
3. Sign in on the website and change the password under **Settings → Change password**.

**Option B: promote an existing user**
Register and verify normally, then in the editor run `promoteToAdmin('you@example.com')` (or set `ADMIN_EMAIL` and run `createAdmin`, which promotes if that email exists).

Admins can promote or demote other users from **Admin → Users**, but never themselves. Role changes sign the user out everywhere, so new permissions apply at their next sign-in.

---

## 6. GitHub Pages deployment

1. Edit **`assets/js/config.js`**: set `API_URL` to your `/exec` URL. This is the only value to change; it is public by design (all security is on the server).
2. Create a GitHub repository (for example `AWAKEN`) and push the whole folder. `backend/` and `tests/` can stay in the repo; they are not secrets.
   ```bash
   git init && git add . && git commit -m "AWAKEN v1.0.0"
   git branch -M main
   git remote add origin https://github.com/<you>/AWAKEN.git
   git push -u origin main
   ```
3. Repository **Settings → Pages → Build and deployment → Source: Deploy from a branch → `main` / `(root)` → Save**.
4. After a minute the site is live at `https://<you>.github.io/AWAKEN/`. Open it, register, and check your inbox for the code.
5. **Every time you change a frontend file**, bump `VERSION` in `service-worker.js` (for example `awaken-v1.0.1`) and `APP_VERSION` in `config.js`. Installed apps then show "A new version of AWAKEN is available".
6. *Optional hardening:* add Subresource Integrity (`integrity="sha384-..."`) to the three jsdelivr tags and the Chart.js URL in `app.js`. The hashes could not be computed while this build was made, so they are not included.

Each page has a Content-Security-Policy meta tag. It allows scripts only from the site itself and `cdn.jsdelivr.net`, plus the one inline theme script (by hash), and network calls only to `script.google.com` / `script.googleusercontent.com`. If you edit the inline `<script>` in a page head, regenerate its hash or the theme flash-guard will be blocked.

---

## 7. PWA installation

- **Android / Chrome / Edge (desktop)**: open the site, then use the **install** icon in the top bar (it appears when the browser allows installation), the browser's address-bar install button, or **Settings → Install app**.
- **iPhone / iPad (Safari)**: tap **Share → Add to Home Screen**.
- Offline: the app shell, styles, scripts and icons are cached, so AWAKEN opens without a connection and shows a clear offline bar. Pages that need data show the offline message. Writes are never queued offline: every EXP grant must be validated by the server.
- Never cached: API requests (`script.google.com`), tokens, OTPs, passwords and personal data. The session token lives in `sessionStorage` (or `localStorage` with **Remember me**), never in Cache Storage.

---

## 8. How it works

### Registration & sign-in
Register → server validates every field (email format, username pattern, password rules, occupation, time zone, optional date of birth), checks duplicate email/username under a lock, hashes the password, stores the user as **PENDING** and emails a code → user enters the code on `verify-otp.html` → account becomes **ACTIVE**, starter quests are created from the templates for their occupation plus *General*, and they are signed in.
Sign-in accepts email **or** username. Five wrong passwords lock the account for 15 minutes. Statuses: PENDING, ACTIVE, INACTIVE, SUSPENDED; only ACTIVE users can use the API. Sessions last 12 hours, or 30 days with **Remember me**, and can be revoked server-side.

### EXP, levels and stats
| Difficulty | EXP | Stat points |
|---|---|---|
| Easy | 10 | 1 |
| Normal | 25 | 2 |
| Hard | 50 | 3 |
| Epic | 100 | 5 |
| Legendary | 250 | 10 |

- EXP to go from level *L* to *L+1* = `round(100 × L^1.5)` (100, 283, 520, 800 …). Base and exponent are editable in **Admin → Quests & rewards**.
- The quest's **related stat** gets the stat points. Daily quests also give +1 **DISC**.
- **Daily EXP cap** (default 1,500) stops farming with self-made Legendary quests; set 0 to disable.
- The server ignores any EXP, level, rank, role or user id sent by the browser. EXP comes from `SYSTEM_CONFIG` at the moment of completion.

### Duplicate protection
`quest.complete` runs entirely inside `LockService`: it re-reads the user and quest, checks ownership and state, computes the period key (`ONCE`, `yyyy-MM-dd`, ISO week `yyyy-Www`, or `yyyy-MM`) in the user's time zone, refuses if `(QuestID, PeriodKey)` already exists in `QUEST_HISTORY`, and only then writes the history row, EXP, stats, achievements and rank. Two simultaneous clicks therefore produce one reward.

### Ranks
F (Lv 1) → E (Lv 5, 1 achievement) → D (10, 2) → C (20, 4) → B (30, 6) → A (40, 8) → S (50, 10) → SS (65, 12) → SSS (80, 14) → Monarch (100, 16).
A rank needs **both** the level and the achievement count, ranks are earned in order, and nobody (not even an admin) can set a rank by hand. Admins can only change the requirements. Rank changes are logged and shown as rank history on the profile.

### Daily system
Daily quests reset each day in the user's time zone. On the user's first visit of a new day, the server records yesterday's unfinished daily quests as **MISSED** (up to 14 days back). A day counts toward the **streak** when it has at least one completion and no missed daily quest; an unfinished *today* never breaks the streak. The Daily page shows today's %, the last 7 days, weekly consistency, monthly performance and missed count.
**Penalty mechanics are motivational only**: after a missed day the user is offered an optional *recovery quest* (a short easy walk and writing one intention). There are no physical punishments, dangerous challenges, money penalties or restrictions.

### Achievements
20 built-in achievements (First Awakening, Early Bird, Consistency, Warrior, Scholar, Money Master, Unstoppable, The Awakening …) with rarity Common → Mythical. Requirement types: `QUESTS_COMPLETED`, `LEVEL`, `TOTAL_EXP`, `STREAK`, `DAILY_COMPLETED`, `MORNING_QUEST` (before 08:00 local time), `CATEGORY_<Category>`, `DIFFICULTY_<Difficulty>`. Admins can add, edit or deactivate achievements (delete only if nobody has unlocked it).

---

## 9. Security design

| Requirement | Implementation |
|---|---|
| Password hashing | **PBKDF2-HMAC-SHA256**, 32-byte output, unique 16-byte random salt per user, iteration count stored per user (`HashAlgorithm`, `HashVersion`, `Iterations` columns). Input is first HMAC'd with the secret `PEPPER` from Script Properties, so a leaked sheet alone cannot be brute-forced. Verified against RFC 7914 test vectors and Node's `crypto.pbkdf2Sync`. |
| Prefix/suffix concept | Implemented as requested (2 random digits before, 3 random characters after the password before hashing). It is stored next to the hash (`PasswordWrap`) because verification needs it, so it is **not** a security mechanism; salt + pepper + PBKDF2 are. |
| Random values | Apps Script has no crypto RNG API; values are derived from `Utilities.getUuid()` (Java `SecureRandom`, 122 random bits each) through SHA-256. OTPs use rejection sampling (no modulo bias). |
| OTP | hashed, 5 min expiry, 5 attempts, 60 s cooldown, hourly cap, old codes invalidated |
| Sessions | 256-bit random tokens; only their SHA-256 is stored; cached in `CacheService` for speed; revoked on logout, password reset, suspension and role change |
| Rate limiting | per-identifier counters for login, register, verify, resend, forgot, reset, password change |
| Brute force | account lock after 5 wrong passwords (15 min); constant-time hash comparison |
| RBAC | `ROUTES` marks each action public/user/admin; role is read from the server-side user record, never from the request. Denied admin attempts are logged as `ACCESS_DENIED`. |
| Data isolation | every quest operation checks `quest.UserID === session user`; foreign ids return "not found" |
| Input validation | server-side for every field (types, enums, lengths, patterns, dates, time zones) |
| Injection | text that could start a spreadsheet formula (`= + - @`) is prefixed with `'`; no dynamic code execution anywhere |
| XSS | all dynamic text is escaped before insertion (`App.esc`); avatars and icons are whitelisted values; strict CSP meta tag |
| Account enumeration | forgot-password and resend always answer the same way |
| Open redirect | post-login `next` only accepts local page names |
| Admin never sees passwords | the public user shape has no hash/salt/wrap; admin "reset password" emails the user a reset code and signs them out |
| Audit | registrations, sign-ins (incl. failures), resets, profile/role/status changes, config/settings edits, level/rank ups, achievements |
| Secure errors | unknown errors return a generic message; details go to the Apps Script execution log only |

Not possible on Apps Script: reading the client IP (logged as `unavailable`) and setting HTTP security headers (hence the CSP meta tag). GitHub Pages serves everything over HTTPS.

---

## 10. Performance design

- **One request per screen**: the dashboard, profile and daily pages each load with a single API call.
- **Batched sheet access**: each table is read once per request (`getDataRange().getValues()`, memoised) and every insert/update is one `setValues` call; seeding and rollovers use one multi-row write.
- **Caching**: config, settings and achievement definitions in `CacheService` (10 min, invalidated on admin edits); sessions in `CacheService` (up to 6 h); public config in `sessionStorage` on the client.
- **LockService** only around writes; password hashing runs outside the lock so sign-ins don't block each other.
- Client: in-flight de-duplication and automatic retry (with backoff) for read actions, 30 s timeouts, no automatic retry for writes, buttons disabled while busy, skeleton loaders, debounced search, local patching of the quest list after changes, Chart.js loaded only on pages with charts, admin tables paginated on the server.
- Apps Script limits to keep in mind: about 30 simultaneous executions per user account, 6 min per execution, cold starts of 1–3 s. A typical request takes 0.5–2 s; sign-in and registration also pay the PBKDF2 cost.

---

## 11. Testing

### Automated (run locally with Node 18+, no installs)
```bash
node tests/backend.test.js   # 39 tests: PBKDF2 vectors, EXP/level/rank maths, full API flows against mocked Apps Script
node tests/i18n.test.js      # every translation key exists in ID and EN; every error code has a message
node tests/contract.test.js  # every action the frontend calls exists in the backend router
```
`tests/gas-mock.js` provides in-memory versions of SpreadsheetApp, CacheService, LockService, PropertiesService, MailApp and Utilities, and loads the real `backend/*.gs` files.

Covered by `backend.test.js`: registration validation, no plain-text password storage, hashed OTP storage, OTP cooldown / wrong attempts / lock / expiry / invalidation, verification and auto sign-in, duplicate email and username, starter quest seeding, login by email or username, invalid tokens, server-side EXP (client EXP and user id ignored), quest validation and state machine, completion EXP + stats + achievements, duplicate completion refused, daily once-per-day, level-up, daily EXP cap, cross-user isolation, non-admin blocked from admin actions, streaks, missed-day rollover, recovery quest, profile validation (formula injection, avatar whitelist, time zone), admin bootstrap, suspension killing sessions, admin password reset flow, config/template/achievement/settings management, maintenance mode, audit logs, logout, idempotent `initDatabase()`.

### Manual checklist (after deployment)

**Authentication**
- [ ] Register with Gmail, Yahoo and Outlook addresses; codes arrive within a minute
- [ ] Password checklist ticks each rule live; eye icon shows/hides both password fields
- [ ] Wrong code shows attempts left; 6th try says "request a new one"; resend button counts down 60 s
- [ ] Code older than 5 minutes is refused
- [ ] Sign in with email and with username; **Remember me** survives closing the browser, without it the session ends with the tab session
- [ ] 5 wrong passwords lock the account for 15 minutes
- [ ] Forgot password → code → new password → old password no longer works, other devices are signed out
- [ ] Sign out returns to the login page and the old token no longer works

**Roles & admin**
- [ ] A normal user opening `/admin/` is sent back to the app; calling an admin action with their token returns FORBIDDEN (check in DevTools)
- [ ] Admin can search/filter/paginate users, open details, deactivate, suspend (user is signed out immediately), reactivate, send a reset code, change roles
- [ ] Admin cannot change their own status/role
- [ ] Editing EXP rewards / rank requirements / templates / achievements / settings is reflected for users and appears in the logs
- [ ] Maintenance mode blocks normal users and keeps admins working

**Game logic**
- [ ] Create, edit, start, update progress, cancel, fail, complete and delete quests
- [ ] Completing gives the configured EXP; double-clicking "Complete" (or two tabs at once) gives EXP only once
- [ ] Level-up window shows old → new level, EXP gained and stats; rank-up shows the new badge
- [ ] Daily quests can be completed once per day and reset the next day (in the user's time zone)
- [ ] Missing a day shows the recovery suggestion and resets the streak
- [ ] Achievements unlock (First Awakening on the first completion) and show a toast

**Experience**
- [ ] Switch ID ⇄ EN on auth pages, app and admin; preference is remembered after sign-in on another device
- [ ] Light / Dark / System themes; no wrong-theme flash on reload
- [ ] Phone (≤ 767 px): bottom navigation, no horizontal scroll, safe areas on notched phones; tablet: icon sidebar; desktop: collapsible sidebar + status panel
- [ ] Install as PWA; turn the network off: app shell opens with the offline bar; offline page appears for uncached pages
- [ ] Deploy a change with a bumped `VERSION`: "new version available" appears and **Update** reloads
- [ ] Keyboard only: skip link, focus rings, all buttons reachable; screen reader reads toasts

**Data**
- [ ] Rows appear in the right sheets; `PasswordHash`, `Salt`, `OTPHash`, `TokenHash` are hex, no plain passwords or codes anywhere
- [ ] `validateDatabase()` reports every sheet `ok`

---

## 12. Troubleshooting & known limits

| Symptom | Fix |
|---|---|
| "The app is not connected to its backend yet" | set `API_URL` in `assets/js/config.js` |
| Network error / CORS error in the console | the deployment must be **Execute as: Me** and **Who has access: Anyone**; use the `/exec` URL, not `/dev`; redeploy a **new version** after code changes |
| `Missing sheet …. Run initDatabase()` | run `initDatabase` in the editor |
| `PEPPER script property is missing` | run `initDatabase` or add `PEPPER` manually (before any user registers) |
| No OTP email | check spam, `MailApp.getRemainingDailyQuota()`, and the Executions page for errors |
| Sign-in takes several seconds | normal cold start plus PBKDF2; lower `PBKDF2_ITERATIONS` only if `benchmarkPbkdf2` shows more than ~2 s |
| Old files after deploying | bump `VERSION` in `service-worker.js` |
| "The system is busy" | the script lock waited 20 s; heavy concurrent use. Retry, or spread load |

Known limits (by design of the chosen stack):
- Google Sheets is not a relational database. Reads scan whole sheets; this stays fast up to tens of thousands of rows. For larger installs, archive old `QUEST_HISTORY`, `DAILY_ACTIVITY` and `ACTIVITY_LOGS` rows (look for `shortcut:` comments in the code).
- The rate limiter uses `CacheService`, which has no atomic increment, so a burst can slip one or two extra attempts through.
- Client IP addresses are not available to Apps Script web apps.
- Offline writes are not queued: progress must be validated by the server.

---

AWAKEN v1.0.0
