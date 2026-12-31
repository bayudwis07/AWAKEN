/**
 * AWAKEN — translations.js
 * Central dictionary (Indonesian + English) and the I18n helper.
 * Markup uses data-i18n (text), data-i18n-html (trusted dictionary HTML only), data-i18n-aria and data-i18n-placeholder.
 * Placeholders use {name}. Guests' choice is kept in localStorage; signed-in users' choice is also saved on the server.
 */
(function () {
  'use strict';
  const EN = {
    'common.save': 'Save', 'common.cancel': 'Cancel', 'common.close': 'Close', 'common.confirm': 'Confirm', 'common.continue': 'Continue',
    'common.delete': 'Delete', 'common.edit': 'Edit', 'common.view': 'View', 'common.viewAll': 'View all', 'common.more': 'More actions',
    'common.retry': 'Try again', 'common.search': 'Search…', 'common.filter': 'Filter', 'common.optional': '(optional)', 'common.days': 'days',
    'common.date': 'Date', 'common.time': 'Time', 'common.result': 'Result', 'common.next': 'Next page', 'common.prev': 'Previous page',
    'common.pageOf': 'Page {page} of {pages} · {total} total', 'common.total': '{n} total', 'common.skip': 'Skip to content',
    'common.chartUnavailable': 'Chart unavailable right now.',

    'nav.main': 'Main navigation', 'nav.dashboard': 'Dashboard', 'nav.quests': 'Quests', 'nav.daily': 'Daily', 'nav.achievements': 'Achievements',
    'nav.profile': 'Profile', 'nav.settings': 'Settings', 'nav.admin': 'Admin', 'nav.adminPanel': 'Admin panel', 'nav.adminDashboard': 'Admin dashboard',
    'nav.users': 'Users', 'nav.questTemplates': 'Quests & rewards', 'nav.app': 'App', 'nav.backToApp': 'Back to app', 'nav.account': 'Account menu',
    'nav.toggleSidebar': 'Collapse or expand sidebar',

    'side.system': 'A new player has been detected.', 'side.quote': 'Your life is your game. <em>Level up</em> every day.', 'side.footer': 'Quests · EXP · Ranks · Achievements',

    'auth.loginKicker': 'WELCOME BACK, PLAYER', 'auth.loginTitle': 'Sign in', 'auth.loginSub': 'Continue your journey where you left off.',
    'auth.identifier': 'Email or username', 'auth.password': 'Password', 'auth.remember': 'Remember me', 'auth.forgot': 'Forgot password?',
    'auth.login': 'Sign in', 'auth.logout': 'Sign out', 'auth.noAccount': 'New here?', 'auth.register': 'Create an account', 'auth.haveAccount': 'Already have an account?',
    'auth.registerKicker': 'PLAYER REGISTRATION', 'auth.registerTitle': 'Create your account', 'auth.registerSub': 'Set up your character. You will confirm your email with a 6-digit code.',
    'auth.fullName': 'Full name', 'auth.username': 'Username', 'auth.email': 'Email', 'auth.confirmPassword': 'Confirm password', 'auth.occupation': 'Occupation',
    'auth.dob': 'Date of birth', 'auth.language': 'Preferred language', 'auth.timeZone': 'Time zone', 'auth.createAccount': 'Create account',
    'auth.showPassword': 'Show password', 'auth.hidePassword': 'Hide password', 'auth.backToLogin': 'Back to sign in', 'auth.resetDone': 'Password updated. Sign in with your new password.',

    'pw.length': 'At least 8 characters', 'pw.upper': 'One uppercase letter', 'pw.lower': 'One lowercase letter', 'pw.number': 'One number',
    'pw.special': 'One special character', 'pw.match': 'Passwords match',

    'val.required': 'This field is required.', 'val.fullName': 'Enter your name (2–80 characters).', 'val.username': '3–20 letters, numbers, _ or .',
    'val.email': 'Enter a valid email address.', 'val.title': 'Enter a title (2–100 characters).', 'val.passwordRules': 'Your password does not meet every requirement yet.',

    'otp.kicker': 'IDENTITY VERIFICATION', 'otp.title': 'Check your email', 'otp.sub': 'We sent a 6-digit code to', 'otp.code': 'Verification code',
    'otp.help': 'The code expires in 5 minutes. Check your spam folder if it has not arrived.', 'otp.verify': 'Verify and continue', 'otp.resend': 'Resend code',
    'otp.resendIn': 'Resend in {s}s', 'otp.sent': 'A new code is on its way.', 'otp.sentIfExists': 'If an account exists for that email, a new code is on its way.',
    'otp.verified': 'Email verified. Welcome to AWAKEN!', 'otp.enter6': 'Enter the 6-digit code.', 'otp.attemptsLeft': '{n} attempts left.', 'otp.wrongEmail': 'Wrong email? Register again',

    'forgot.kicker': 'ACCOUNT RECOVERY', 'forgot.title': 'Forgot your password?', 'forgot.sub': 'Enter your email and we will send you a 6-digit reset code.',
    'forgot.send': 'Send reset code', 'forgot.haveCode': 'I already have a code',
    'reset.kicker': 'ACCOUNT RECOVERY', 'reset.title': 'Set a new password', 'reset.sub': 'Enter the code from your email and choose a new password.', 'reset.submit': 'Update password',

    'theme.light': 'Light', 'theme.dark': 'Dark', 'theme.system': 'System',
    'dash.morning': 'Good morning', 'dash.afternoon': 'Good afternoon', 'dash.evening': 'Good evening', 'dash.night': 'Good night',
    'dash.streak': 'Streak', 'dash.best': 'Best: {n} days', 'dash.completed': 'Quests completed', 'dash.allTime': 'All time', 'dash.expToday': 'EXP today',
    'dash.cap': 'Daily cap {n}', 'dash.unlocked': 'Unlocked', 'dash.productivity': 'Productivity', 'dash.last30': 'Last 30 days', 'dash.weekly': 'This week',
    'dash.consistency': '{n}% consistency', 'dash.analytics': 'Quest analytics', 'dash.monthRate': '{n}% daily completion (30 d)', 'dash.noData': 'No data yet.',
    'dash.recentAch': 'Recent achievements', 'dash.activity': 'Activity history', 'dash.noActivity': 'No activity yet.', 'dash.noAchievements': 'Complete quests to unlock achievements.',
    'dash.questsDone': 'Quests done',

    'level.short': 'Lv', 'level.totalExp': '{exp} total EXP', 'level.toNext': 'to Lv {n}', 'level.progressLabel': 'Progress to next level',
    'level.levelUp': 'Level up!', 'level.expGained': '+{exp} EXP gained',
    'rank.label': 'Rank {rank}', 'rank.rankOf': 'Rank {rank} · {title}', 'rank.next': 'Next rank {rank}', 'rank.needLevel': 'reach Lv {n}', 'rank.needAch': '{n} achievements',
    'rank.readySoon': 'requirements met', 'rank.maxReached': 'Highest rank reached', 'rank.rankUp': 'Rank up!', 'rank.ladder': 'Rank progression',
    'rank.history': 'Rank history', 'rank.noHistory': 'No rank changes yet.',
    'rankTitle.F': 'Beginner', 'rankTitle.E': 'Novice', 'rankTitle.D': 'Apprentice', 'rankTitle.C': 'Adept', 'rankTitle.B': 'Expert', 'rankTitle.A': 'Master',
    'rankTitle.S': 'Elite', 'rankTitle.SS': 'Transcendent', 'rankTitle.SSS': 'Mythical', 'rankTitle.Monarch': 'Ultimate',
    'system.notification': 'System notification',

    'stat.title': 'Character stats', 'stat.STR': 'Strength · physical development and fitness', 'stat.INT': 'Intelligence · learning and knowledge',
    'stat.VIT': 'Vitality · health habits', 'stat.AGI': 'Agility · productivity and execution', 'stat.WIS': 'Wisdom · growth and decisions', 'stat.DISC': 'Discipline · consistency and self-control',

    'daily.title': 'Daily quest', 'daily.empty': 'No daily quests yet. Add a few habits to build your streak.', 'daily.setup': 'Set up daily quests',
    'daily.missedYesterday': 'You missed {n} daily quest(s) yesterday.', 'daily.recoveryLink': 'Take a recovery quest',
    'daily.missedTitle': 'Yesterday slipped, and that is okay.', 'daily.missedBody': '{n} daily quest(s) were missed. Your streak restarts today. A small recovery quest can help you get back on track.',
    'daily.addRecovery': 'Add recovery quest', 'daily.recoveryAdded': 'Recovery quest added for today.', 'daily.recoveryExists': 'Your recovery quest is already on the board.',
    'daily.today': 'Today', 'daily.doneOf': '{done} of {total} done', 'daily.last7': 'Last 7 days', 'daily.streakN': '{n}-day streak',
    'daily.dayTitle': '{done} completed, {missed} missed', 'daily.weekConsistency': 'Weekly consistency', 'daily.monthRate': 'Monthly performance', 'daily.missed30': 'Missed (30 days)',
    'daily.checklist': 'Today\'s checklist', 'daily.add': 'Add daily quest', 'daily.manageHint': 'Daily quests reset every day in your time zone.', 'daily.manage': 'Manage daily quests',

    'quest.new': 'New quest', 'quest.edit': 'Edit quest', 'quest.view': 'Quest view', 'quest.board': 'Board', 'quest.history': 'History',
    'quest.fTitle': 'Quest title', 'quest.fDesc': 'Description', 'quest.fCategory': 'Category', 'quest.fType': 'Quest type', 'quest.fDifficulty': 'Difficulty',
    'quest.fStat': 'Related stat', 'quest.fDeadline': 'Deadline', 'quest.fStatus': 'Status', 'quest.allStatus': 'All statuses', 'quest.allTypes': 'All types', 'quest.allCategories': 'All categories',
    'quest.start': 'Start', 'quest.complete': 'Complete', 'quest.cancel': 'Cancel', 'quest.progress': 'Progress', 'quest.updateProgress': 'Update progress', 'quest.markFailed': 'Mark as failed',
    'quest.count': '{n} quests', 'quest.empty': 'No quests yet. Create your first one.', 'quest.noMatch': 'No quests match these filters.', 'quest.noHistory': 'No completed quests yet.',
    'quest.created': 'Quest created.', 'quest.saved': 'Quest saved.', 'quest.deleted': 'Quest deleted.', 'quest.confirmDelete': 'Delete "{title}"? EXP you already earned is kept.',
    'quest.confirmFail': 'Mark this quest as failed? It will not give EXP.', 'quest.completedToast': 'Quest complete! +{exp} EXP', 'quest.capped': 'Quest complete. Daily EXP cap reached, +{exp} EXP granted.',
    'quest.completeLabel': 'Complete {title}', 'quest.doneLabel': '{title} is done', 'quest.doneThisPeriod': 'Done for this period ({date})', 'quest.completedOn': 'Completed {date}',
    'quest.onceNote': 'Completes once.', 'quest.recurNote.Daily': 'Resets every day.', 'quest.recurNote.Weekly': 'Resets every week (Monday).', 'quest.recurNote.Monthly': 'Resets every month.',

    'status.Available': 'Available', 'status.In Progress': 'In progress', 'status.Completed': 'Completed', 'status.Failed': 'Failed', 'status.Expired': 'Expired',
    'qtype.Daily': 'Daily', 'qtype.Weekly': 'Weekly', 'qtype.Monthly': 'Monthly', 'qtype.Main': 'Main', 'qtype.Side': 'Side', 'qtype.Special': 'Special', 'qtype.Challenge': 'Challenge',
    'diff.Easy': 'Easy', 'diff.Normal': 'Normal', 'diff.Hard': 'Hard', 'diff.Epic': 'Epic', 'diff.Legendary': 'Legendary',
    'cat.Education': 'Education', 'cat.Career': 'Career', 'cat.Financial': 'Financial', 'cat.Health': 'Health', 'cat.Fitness': 'Fitness', 'cat.Spiritual': 'Spiritual',
    'cat.Productivity': 'Productivity', 'cat.Social': 'Social', 'cat.Personal Development': 'Personal development', 'cat.Daily Habits': 'Daily habits',
    'occ.Student': 'Student', 'occ.University Student': 'University student', 'occ.Employee': 'Employee', 'occ.Entrepreneur': 'Entrepreneur', 'occ.Freelancer': 'Freelancer',
    'occ.Government Employee': 'Government employee', 'occ.Job Seeker': 'Job seeker', 'occ.Professional': 'Professional', 'occ.Homemaker': 'Homemaker', 'occ.General': 'General', 'occ.Other': 'Other',
    'rarity.Common': 'Common', 'rarity.Rare': 'Rare', 'rarity.Epic': 'Epic', 'rarity.Legendary': 'Legendary', 'rarity.Mythical': 'Mythical',

    'ach.collection': 'Collection', 'ach.f.all': 'All', 'ach.f.unlocked': 'Unlocked', 'ach.f.locked': 'Locked', 'ach.none': 'Nothing here yet.',
    'ach.unlockedOn': 'Unlocked {date}', 'ach.unlockedToast': 'Achievement unlocked: {name}',

    'profile.edit': 'Edit profile', 'profile.noBio': 'No bio yet.', 'profile.joined': 'Joined', 'profile.level': 'Level', 'profile.totalExp': 'Total EXP', 'profile.rank': 'Rank',
    'profile.streakVal': '{n} days (best {best})', 'profile.avatar': 'Avatar', 'profile.displayName': 'Display name', 'profile.bio': 'Bio', 'profile.saved': 'Profile saved.',

    'settings.preferences': 'Preferences', 'settings.language': 'Language', 'settings.theme': 'Theme', 'settings.tzHint': 'Daily quests and streaks follow this time zone.',
    'settings.app': 'App', 'settings.installHint': 'Install AWAKEN on your phone or desktop for one-tap access.', 'settings.changePassword': 'Change password',
    'settings.currentPassword': 'Current password', 'settings.newPassword': 'New password', 'settings.updatePassword': 'Update password',
    'settings.passwordChanged': 'Password changed. Other devices were signed out.', 'settings.session': 'Session', 'settings.sessionHint': 'Sign out of AWAKEN on this device.', 'settings.saved': 'Saved.',

    'pwa.install': 'Install app', 'pwa.installed': 'AWAKEN installed.', 'pwa.offline': 'You are offline. Changes cannot be saved until you reconnect.',
    'pwa.updateAvailable': 'A new version of AWAKEN is available.', 'pwa.reload': 'Update',

    'ustatus.ACTIVE': 'Active', 'ustatus.PENDING': 'Unverified', 'ustatus.INACTIVE': 'Inactive', 'ustatus.SUSPENDED': 'Suspended',
    'admin.totalUsers': 'Registered users', 'admin.activeN': '{n} active', 'admin.activeToday': 'Active today', 'admin.completedToday': 'completed a quest today',
    'admin.questsCompleted': 'Quests completed', 'admin.questsTotal': '{n} quests created', 'admin.expGranted': 'EXP granted', 'admin.registrations': 'Registrations',
    'admin.byRank': 'Users by rank', 'admin.byStatus': 'By status', 'admin.byOccupation': 'By occupation', 'admin.logs': 'System activity logs', 'admin.action': 'Action',
    'admin.allActions': 'All actions', 'admin.user': 'User', 'admin.details': 'Details', 'admin.searchUsers': 'Search name, username or email', 'admin.allOccupations': 'All occupations',
    'admin.allRanks': 'All ranks', 'admin.allStatus': 'All statuses', 'admin.sort': 'Sort', 'admin.sortNewest': 'Newest', 'admin.sortExp': 'Most EXP', 'admin.sortLevel': 'Highest level',
    'admin.sortName': 'Username A–Z', 'admin.noUsers': 'No users found.', 'admin.userDetails': 'User details', 'admin.lastLogin': 'Last sign-in', 'admin.lockedUntil': 'Locked until',
    'admin.selfNote': 'This is your own account. Another admin must change its status or role.', 'admin.activate': 'Activate', 'admin.deactivate': 'Deactivate', 'admin.suspend': 'Suspend',
    'admin.resetPassword': 'Send password reset', 'admin.makeAdmin': 'Make admin', 'admin.makeUser': 'Remove admin', 'admin.done': 'Done.',
    'admin.confirmStatus': 'Set @{user} to {status}? Their current sessions end if they are no longer active.',
    'admin.confirmReset': 'Email @{user} a password reset code and sign them out everywhere? You will never see their password.',
    'admin.confirmRole': 'Change @{user} role to {role}? They will need to sign in again.',
    'admin.expRewards': 'EXP rewards & progression', 'admin.statPoints': 'stat points', 'admin.dailyCap': 'Daily EXP cap', 'admin.dailyCapHint': '0 means no cap. Stops EXP farming.',
    'admin.levelBase': 'Level curve base', 'admin.levelExp': 'Level curve exponent', 'admin.levelFormula': 'EXP to next level = base × level^exponent',
    'admin.newTemplate': 'New template', 'admin.editTemplate': 'Edit template', 'admin.templatesHint': 'New users get the active templates for their occupation plus General when they verify their email.',
    'admin.active': 'Active', 'admin.confirmDeleteTpl': 'Delete template "{title}"? Quests already given to users stay.',
    'admin.newAchievement': 'New achievement', 'admin.editAchievement': 'Edit achievement', 'admin.achievement': 'Achievement', 'admin.rarity': 'Rarity', 'admin.requirement': 'Requirement',
    'admin.unlockedBy': 'Unlocked by', 'admin.nameEn': 'Name (English)', 'admin.nameId': 'Name (Indonesian)', 'admin.descEn': 'Description (English)', 'admin.descId': 'Description (Indonesian)',
    'admin.icon': 'Icon', 'admin.value': 'Value', 'admin.confirmDeleteAch': 'Delete "{name}"? This only works if nobody has unlocked it.',
    'admin.appSettings': 'Application settings', 'admin.appName': 'App name', 'admin.defaultLanguage': 'Default language', 'admin.supportEmail': 'Support email',
    'admin.announcement': 'Dashboard announcement', 'admin.registrationOpen': 'Registration open', 'admin.maintenance': 'Maintenance mode',
    'admin.maintenanceHint': 'Only admins can use the app while this is on.', 'admin.rankRequirements': 'Rank requirements',
    'admin.rankHint': 'A rank needs both the level and the number of achievements. Ranks are earned in order and cannot be set by hand.',
    'admin.title': 'Title', 'admin.minLevel': 'Min level', 'admin.minAch': 'Min achievements',

    'log.LOGIN': 'Signed in', 'log.LOGOUT': 'Signed out', 'log.LOGIN_FAILED': 'Failed sign-in', 'log.REGISTER': 'Registered', 'log.VERIFY': 'Email verified',
    'log.PASSWORD_RESET': 'Password reset', 'log.RESET_REQUEST': 'Reset requested', 'log.PASSWORD_CHANGE': 'Password changed', 'log.PROFILE_UPDATE': 'Profile updated',
    'log.QUEST_CREATE': 'Quest created', 'log.QUEST_DELETE': 'Quest deleted', 'log.QUEST_COMPLETE': 'Quest completed', 'log.LEVEL_UP': 'Level up', 'log.RANK_UP': 'Rank up',
    'log.ACHIEVEMENT': 'Achievement', 'log.ACCESS_DENIED': 'Access denied',

    'err.EMAIL_TAKEN': 'This email is already registered.', 'err.USERNAME_TAKEN': 'This username is taken.', 'err.INVALID_EMAIL': 'Please enter a valid email address.',
    'err.WEAK_PASSWORD': 'Your password does not meet every requirement.', 'err.PASSWORD_MISMATCH': 'Passwords do not match.', 'err.REGISTRATION_CLOSED': 'Registration is currently closed.',
    'err.RATE_LIMITED': 'Too many attempts. Please wait a moment and try again.', 'err.OTP_COOLDOWN': 'Please wait {retryAfter} seconds before requesting a new code.',
    'err.INVALID_OTP': 'That code is not valid.', 'err.OTP_EXPIRED': 'This code has expired. Request a new one.', 'err.OTP_LOCKED': 'Too many wrong codes. Request a new one.',
    'err.INVALID_CREDENTIALS': 'Incorrect email/username or password.', 'err.ACCOUNT_LOCKED': 'Too many failed attempts. Try again in 15 minutes.',
    'err.NOT_VERIFIED': 'Please verify your email first.', 'err.ACCOUNT_SUSPENDED': 'This account is suspended. Contact support.', 'err.ACCOUNT_INACTIVE': 'This account is inactive. Contact support.',
    'err.UNAUTHORIZED': 'Your session has ended. Please sign in again.', 'err.FORBIDDEN': 'You do not have permission to do that.', 'err.NOT_FOUND': 'Not found.',
    'err.INVALID_STATE': 'This action is not available for this quest right now.', 'err.ALREADY_COMPLETED': 'Already completed for this period.', 'err.LIMIT': 'You have reached the limit.',
    'err.BUSY': 'The system is busy. Please try again.', 'err.MAINTENANCE': 'AWAKEN is under maintenance. Please try again later.', 'err.INTERNAL': 'Something went wrong. Please try again.',
    'err.NETWORK': 'Could not reach the server. Check your connection.', 'err.TIMEOUT': 'The server took too long to answer. Please try again.', 'err.OFFLINE': 'You are offline.',
    'err.NOT_CONFIGURED': 'The app is not connected to its backend yet (API_URL in assets/js/config.js).', 'err.IN_USE': 'It is in use and cannot be deleted.'
  };

  const ID = {
    'common.save': 'Simpan', 'common.cancel': 'Batal', 'common.close': 'Tutup', 'common.confirm': 'Konfirmasi', 'common.continue': 'Lanjut',
    'common.delete': 'Hapus', 'common.edit': 'Ubah', 'common.view': 'Lihat', 'common.viewAll': 'Lihat semua', 'common.more': 'Aksi lain',
    'common.retry': 'Coba lagi', 'common.search': 'Cari…', 'common.filter': 'Filter', 'common.optional': '(opsional)', 'common.days': 'hari',
    'common.date': 'Tanggal', 'common.time': 'Waktu', 'common.result': 'Hasil', 'common.next': 'Halaman berikutnya', 'common.prev': 'Halaman sebelumnya',
    'common.pageOf': 'Halaman {page} dari {pages} · total {total}', 'common.total': 'total {n}', 'common.skip': 'Langsung ke konten',
    'common.chartUnavailable': 'Grafik belum bisa ditampilkan.',

    'nav.main': 'Navigasi utama', 'nav.dashboard': 'Dasbor', 'nav.quests': 'Quest', 'nav.daily': 'Harian', 'nav.achievements': 'Pencapaian',
    'nav.profile': 'Profil', 'nav.settings': 'Pengaturan', 'nav.admin': 'Admin', 'nav.adminPanel': 'Panel admin', 'nav.adminDashboard': 'Dasbor admin',
    'nav.users': 'Pengguna', 'nav.questTemplates': 'Quest & hadiah', 'nav.app': 'Aplikasi', 'nav.backToApp': 'Kembali ke aplikasi', 'nav.account': 'Menu akun',
    'nav.toggleSidebar': 'Ciutkan atau buka sidebar',

    'side.system': 'Pemain baru terdeteksi.', 'side.quote': 'Hidupmu adalah game-mu. <em>Naik level</em> setiap hari.', 'side.footer': 'Quest · EXP · Rank · Pencapaian',

    'auth.loginKicker': 'SELAMAT DATANG KEMBALI, PEMAIN', 'auth.loginTitle': 'Masuk', 'auth.loginSub': 'Lanjutkan perjalananmu dari titik terakhir.',
    'auth.identifier': 'Email atau username', 'auth.password': 'Kata sandi', 'auth.remember': 'Ingat saya', 'auth.forgot': 'Lupa kata sandi?',
    'auth.login': 'Masuk', 'auth.logout': 'Keluar', 'auth.noAccount': 'Baru di sini?', 'auth.register': 'Buat akun', 'auth.haveAccount': 'Sudah punya akun?',
    'auth.registerKicker': 'PENDAFTARAN PEMAIN', 'auth.registerTitle': 'Buat akunmu', 'auth.registerSub': 'Siapkan karaktermu. Kamu akan mengonfirmasi email dengan kode 6 digit.',
    'auth.fullName': 'Nama lengkap', 'auth.username': 'Username', 'auth.email': 'Email', 'auth.confirmPassword': 'Konfirmasi kata sandi', 'auth.occupation': 'Pekerjaan',
    'auth.dob': 'Tanggal lahir', 'auth.language': 'Bahasa pilihan', 'auth.timeZone': 'Zona waktu', 'auth.createAccount': 'Buat akun',
    'auth.showPassword': 'Tampilkan kata sandi', 'auth.hidePassword': 'Sembunyikan kata sandi', 'auth.backToLogin': 'Kembali ke halaman masuk', 'auth.resetDone': 'Kata sandi diperbarui. Masuk dengan kata sandi baru.',

    'pw.length': 'Minimal 8 karakter', 'pw.upper': 'Satu huruf besar', 'pw.lower': 'Satu huruf kecil', 'pw.number': 'Satu angka',
    'pw.special': 'Satu karakter khusus', 'pw.match': 'Kata sandi cocok',

    'val.required': 'Kolom ini wajib diisi.', 'val.fullName': 'Masukkan nama (2–80 karakter).', 'val.username': '3–20 huruf, angka, _ atau .',
    'val.email': 'Masukkan alamat email yang valid.', 'val.title': 'Masukkan judul (2–100 karakter).', 'val.passwordRules': 'Kata sandi belum memenuhi semua syarat.',

    'otp.kicker': 'VERIFIKASI IDENTITAS', 'otp.title': 'Cek email kamu', 'otp.sub': 'Kami mengirim kode 6 digit ke', 'otp.code': 'Kode verifikasi',
    'otp.help': 'Kode berlaku 5 menit. Cek folder spam jika belum masuk.', 'otp.verify': 'Verifikasi dan lanjut', 'otp.resend': 'Kirim ulang kode',
    'otp.resendIn': 'Kirim ulang dalam {s} dtk', 'otp.sent': 'Kode baru sedang dikirim.', 'otp.sentIfExists': 'Jika akun dengan email itu ada, kode baru sedang dikirim.',
    'otp.verified': 'Email terverifikasi. Selamat datang di AWAKEN!', 'otp.enter6': 'Masukkan kode 6 digit.', 'otp.attemptsLeft': 'Sisa {n} percobaan.', 'otp.wrongEmail': 'Salah email? Daftar ulang',

    'forgot.kicker': 'PEMULIHAN AKUN', 'forgot.title': 'Lupa kata sandi?', 'forgot.sub': 'Masukkan email kamu dan kami akan mengirim kode reset 6 digit.',
    'forgot.send': 'Kirim kode reset', 'forgot.haveCode': 'Saya sudah punya kode',
    'reset.kicker': 'PEMULIHAN AKUN', 'reset.title': 'Atur kata sandi baru', 'reset.sub': 'Masukkan kode dari email dan pilih kata sandi baru.', 'reset.submit': 'Perbarui kata sandi',

    'theme.light': 'Terang', 'theme.dark': 'Gelap', 'theme.system': 'Ikuti sistem',
    'dash.morning': 'Selamat pagi', 'dash.afternoon': 'Selamat siang', 'dash.evening': 'Selamat sore', 'dash.night': 'Selamat malam',
    'dash.streak': 'Streak', 'dash.best': 'Terbaik: {n} hari', 'dash.completed': 'Quest selesai', 'dash.allTime': 'Sepanjang waktu', 'dash.expToday': 'EXP hari ini',
    'dash.cap': 'Batas harian {n}', 'dash.unlocked': 'Terbuka', 'dash.productivity': 'Produktivitas', 'dash.last30': '30 hari terakhir', 'dash.weekly': 'Minggu ini',
    'dash.consistency': 'Konsistensi {n}%', 'dash.analytics': 'Analitik quest', 'dash.monthRate': '{n}% quest harian selesai (30 hr)', 'dash.noData': 'Belum ada data.',
    'dash.recentAch': 'Pencapaian terbaru', 'dash.activity': 'Riwayat aktivitas', 'dash.noActivity': 'Belum ada aktivitas.', 'dash.noAchievements': 'Selesaikan quest untuk membuka pencapaian.',
    'dash.questsDone': 'Quest selesai',

    'level.short': 'Lv', 'level.totalExp': 'total {exp} EXP', 'level.toNext': 'menuju Lv {n}', 'level.progressLabel': 'Progres ke level berikutnya',
    'level.levelUp': 'Naik level!', 'level.expGained': '+{exp} EXP didapat',
    'rank.label': 'Rank {rank}', 'rank.rankOf': 'Rank {rank} · {title}', 'rank.next': 'Rank berikutnya {rank}', 'rank.needLevel': 'capai Lv {n}', 'rank.needAch': '{n} pencapaian',
    'rank.readySoon': 'syarat terpenuhi', 'rank.maxReached': 'Rank tertinggi tercapai', 'rank.rankUp': 'Naik rank!', 'rank.ladder': 'Progres rank',
    'rank.history': 'Riwayat rank', 'rank.noHistory': 'Belum ada perubahan rank.',
    'rankTitle.F': 'Pemula', 'rankTitle.E': 'Novis', 'rankTitle.D': 'Murid', 'rankTitle.C': 'Mahir', 'rankTitle.B': 'Ahli', 'rankTitle.A': 'Master',
    'rankTitle.S': 'Elite', 'rankTitle.SS': 'Transenden', 'rankTitle.SSS': 'Mitos', 'rankTitle.Monarch': 'Tertinggi',
    'system.notification': 'Notifikasi sistem',

    'stat.title': 'Statistik karakter', 'stat.STR': 'Kekuatan · fisik dan kebugaran', 'stat.INT': 'Kecerdasan · belajar dan pengetahuan',
    'stat.VIT': 'Vitalitas · kebiasaan sehat', 'stat.AGI': 'Kelincahan · produktivitas dan eksekusi', 'stat.WIS': 'Kebijaksanaan · pertumbuhan dan keputusan', 'stat.DISC': 'Disiplin · konsistensi dan kendali diri',

    'daily.title': 'Quest harian', 'daily.empty': 'Belum ada quest harian. Tambahkan beberapa kebiasaan untuk membangun streak.', 'daily.setup': 'Atur quest harian',
    'daily.missedYesterday': 'Kemarin ada {n} quest harian yang terlewat.', 'daily.recoveryLink': 'Ambil quest pemulihan',
    'daily.missedTitle': 'Kemarin terlewat, dan itu tidak apa-apa.', 'daily.missedBody': '{n} quest harian terlewat. Streak dimulai lagi hari ini. Quest pemulihan kecil bisa membantumu kembali ke jalur.',
    'daily.addRecovery': 'Tambah quest pemulihan', 'daily.recoveryAdded': 'Quest pemulihan ditambahkan untuk hari ini.', 'daily.recoveryExists': 'Quest pemulihanmu sudah ada di papan.',
    'daily.today': 'Hari ini', 'daily.doneOf': '{done} dari {total} selesai', 'daily.last7': '7 hari terakhir', 'daily.streakN': 'Streak {n} hari',
    'daily.dayTitle': '{done} selesai, {missed} terlewat', 'daily.weekConsistency': 'Konsistensi mingguan', 'daily.monthRate': 'Performa bulanan', 'daily.missed30': 'Terlewat (30 hari)',
    'daily.checklist': 'Checklist hari ini', 'daily.add': 'Tambah quest harian', 'daily.manageHint': 'Quest harian di-reset setiap hari sesuai zona waktumu.', 'daily.manage': 'Kelola quest harian',

    'quest.new': 'Quest baru', 'quest.edit': 'Ubah quest', 'quest.view': 'Tampilan quest', 'quest.board': 'Papan', 'quest.history': 'Riwayat',
    'quest.fTitle': 'Judul quest', 'quest.fDesc': 'Deskripsi', 'quest.fCategory': 'Kategori', 'quest.fType': 'Jenis quest', 'quest.fDifficulty': 'Tingkat kesulitan',
    'quest.fStat': 'Stat terkait', 'quest.fDeadline': 'Tenggat', 'quest.fStatus': 'Status', 'quest.allStatus': 'Semua status', 'quest.allTypes': 'Semua jenis', 'quest.allCategories': 'Semua kategori',
    'quest.start': 'Mulai', 'quest.complete': 'Selesai', 'quest.cancel': 'Batalkan', 'quest.progress': 'Progres', 'quest.updateProgress': 'Perbarui progres', 'quest.markFailed': 'Tandai gagal',
    'quest.count': '{n} quest', 'quest.empty': 'Belum ada quest. Buat quest pertamamu.', 'quest.noMatch': 'Tidak ada quest yang cocok dengan filter.', 'quest.noHistory': 'Belum ada quest yang selesai.',
    'quest.created': 'Quest dibuat.', 'quest.saved': 'Quest disimpan.', 'quest.deleted': 'Quest dihapus.', 'quest.confirmDelete': 'Hapus "{title}"? EXP yang sudah didapat tetap tersimpan.',
    'quest.confirmFail': 'Tandai quest ini gagal? Quest ini tidak memberi EXP.', 'quest.completedToast': 'Quest selesai! +{exp} EXP', 'quest.capped': 'Quest selesai. Batas EXP harian tercapai, +{exp} EXP diberikan.',
    'quest.completeLabel': 'Selesaikan {title}', 'quest.doneLabel': '{title} sudah selesai', 'quest.doneThisPeriod': 'Selesai untuk periode ini ({date})', 'quest.completedOn': 'Selesai {date}',
    'quest.onceNote': 'Selesai satu kali.', 'quest.recurNote.Daily': 'Di-reset setiap hari.', 'quest.recurNote.Weekly': 'Di-reset setiap minggu (Senin).', 'quest.recurNote.Monthly': 'Di-reset setiap bulan.',

    'status.Available': 'Tersedia', 'status.In Progress': 'Berjalan', 'status.Completed': 'Selesai', 'status.Failed': 'Gagal', 'status.Expired': 'Kedaluwarsa',
    'qtype.Daily': 'Harian', 'qtype.Weekly': 'Mingguan', 'qtype.Monthly': 'Bulanan', 'qtype.Main': 'Utama', 'qtype.Side': 'Sampingan', 'qtype.Special': 'Spesial', 'qtype.Challenge': 'Tantangan',
    'diff.Easy': 'Mudah', 'diff.Normal': 'Normal', 'diff.Hard': 'Sulit', 'diff.Epic': 'Epik', 'diff.Legendary': 'Legendaris',
    'cat.Education': 'Pendidikan', 'cat.Career': 'Karier', 'cat.Financial': 'Keuangan', 'cat.Health': 'Kesehatan', 'cat.Fitness': 'Kebugaran', 'cat.Spiritual': 'Spiritual',
    'cat.Productivity': 'Produktivitas', 'cat.Social': 'Sosial', 'cat.Personal Development': 'Pengembangan diri', 'cat.Daily Habits': 'Kebiasaan harian',
    'occ.Student': 'Pelajar', 'occ.University Student': 'Mahasiswa', 'occ.Employee': 'Karyawan', 'occ.Entrepreneur': 'Pengusaha', 'occ.Freelancer': 'Freelancer',
    'occ.Government Employee': 'ASN', 'occ.Job Seeker': 'Pencari kerja', 'occ.Professional': 'Profesional', 'occ.Homemaker': 'Ibu rumah tangga', 'occ.General': 'Umum', 'occ.Other': 'Lainnya',
    'rarity.Common': 'Biasa', 'rarity.Rare': 'Langka', 'rarity.Epic': 'Epik', 'rarity.Legendary': 'Legendaris', 'rarity.Mythical': 'Mitos',

    'ach.collection': 'Koleksi', 'ach.f.all': 'Semua', 'ach.f.unlocked': 'Terbuka', 'ach.f.locked': 'Terkunci', 'ach.none': 'Belum ada apa-apa di sini.',
    'ach.unlockedOn': 'Terbuka {date}', 'ach.unlockedToast': 'Pencapaian terbuka: {name}',

    'profile.edit': 'Ubah profil', 'profile.noBio': 'Belum ada bio.', 'profile.joined': 'Bergabung', 'profile.level': 'Level', 'profile.totalExp': 'Total EXP', 'profile.rank': 'Rank',
    'profile.streakVal': '{n} hari (terbaik {best})', 'profile.avatar': 'Avatar', 'profile.displayName': 'Nama tampilan', 'profile.bio': 'Bio', 'profile.saved': 'Profil disimpan.',

    'settings.preferences': 'Preferensi', 'settings.language': 'Bahasa', 'settings.theme': 'Tema', 'settings.tzHint': 'Quest harian dan streak mengikuti zona waktu ini.',
    'settings.app': 'Aplikasi', 'settings.installHint': 'Pasang AWAKEN di ponsel atau desktop agar bisa dibuka dengan sekali ketuk.', 'settings.changePassword': 'Ganti kata sandi',
    'settings.currentPassword': 'Kata sandi saat ini', 'settings.newPassword': 'Kata sandi baru', 'settings.updatePassword': 'Perbarui kata sandi',
    'settings.passwordChanged': 'Kata sandi diganti. Perangkat lain sudah dikeluarkan.', 'settings.session': 'Sesi', 'settings.sessionHint': 'Keluar dari AWAKEN di perangkat ini.', 'settings.saved': 'Tersimpan.',

    'pwa.install': 'Pasang aplikasi', 'pwa.installed': 'AWAKEN terpasang.', 'pwa.offline': 'Kamu sedang offline. Perubahan tidak bisa disimpan sampai tersambung lagi.',
    'pwa.updateAvailable': 'Versi baru AWAKEN tersedia.', 'pwa.reload': 'Perbarui',

    'ustatus.ACTIVE': 'Aktif', 'ustatus.PENDING': 'Belum verifikasi', 'ustatus.INACTIVE': 'Nonaktif', 'ustatus.SUSPENDED': 'Ditangguhkan',
    'admin.totalUsers': 'Pengguna terdaftar', 'admin.activeN': '{n} aktif', 'admin.activeToday': 'Aktif hari ini', 'admin.completedToday': 'menyelesaikan quest hari ini',
    'admin.questsCompleted': 'Quest selesai', 'admin.questsTotal': '{n} quest dibuat', 'admin.expGranted': 'EXP diberikan', 'admin.registrations': 'Pendaftaran',
    'admin.byRank': 'Pengguna per rank', 'admin.byStatus': 'Per status', 'admin.byOccupation': 'Per pekerjaan', 'admin.logs': 'Log aktivitas sistem', 'admin.action': 'Aksi',
    'admin.allActions': 'Semua aksi', 'admin.user': 'Pengguna', 'admin.details': 'Detail', 'admin.searchUsers': 'Cari nama, username, atau email', 'admin.allOccupations': 'Semua pekerjaan',
    'admin.allRanks': 'Semua rank', 'admin.allStatus': 'Semua status', 'admin.sort': 'Urutkan', 'admin.sortNewest': 'Terbaru', 'admin.sortExp': 'EXP terbanyak', 'admin.sortLevel': 'Level tertinggi',
    'admin.sortName': 'Username A–Z', 'admin.noUsers': 'Pengguna tidak ditemukan.', 'admin.userDetails': 'Detail pengguna', 'admin.lastLogin': 'Terakhir masuk', 'admin.lockedUntil': 'Terkunci sampai',
    'admin.selfNote': 'Ini akunmu sendiri. Admin lain yang harus mengubah status atau perannya.', 'admin.activate': 'Aktifkan', 'admin.deactivate': 'Nonaktifkan', 'admin.suspend': 'Tangguhkan',
    'admin.resetPassword': 'Kirim reset kata sandi', 'admin.makeAdmin': 'Jadikan admin', 'admin.makeUser': 'Cabut admin', 'admin.done': 'Selesai.',
    'admin.confirmStatus': 'Ubah @{user} menjadi {status}? Sesi mereka berakhir jika tidak lagi aktif.',
    'admin.confirmReset': 'Kirim kode reset kata sandi ke email @{user} dan keluarkan dari semua perangkat? Kamu tidak akan pernah melihat kata sandinya.',
    'admin.confirmRole': 'Ubah peran @{user} menjadi {role}? Mereka perlu masuk lagi.',
    'admin.expRewards': 'Hadiah EXP & progres', 'admin.statPoints': 'poin stat', 'admin.dailyCap': 'Batas EXP harian', 'admin.dailyCapHint': '0 berarti tanpa batas. Mencegah farming EXP.',
    'admin.levelBase': 'Basis kurva level', 'admin.levelExp': 'Eksponen kurva level', 'admin.levelFormula': 'EXP ke level berikutnya = basis × level^eksponen',
    'admin.newTemplate': 'Template baru', 'admin.editTemplate': 'Ubah template', 'admin.templatesHint': 'Pengguna baru mendapat template aktif sesuai pekerjaannya plus Umum saat email terverifikasi.',
    'admin.active': 'Aktif', 'admin.confirmDeleteTpl': 'Hapus template "{title}"? Quest yang sudah diberikan ke pengguna tetap ada.',
    'admin.newAchievement': 'Pencapaian baru', 'admin.editAchievement': 'Ubah pencapaian', 'admin.achievement': 'Pencapaian', 'admin.rarity': 'Kelangkaan', 'admin.requirement': 'Syarat',
    'admin.unlockedBy': 'Dibuka oleh', 'admin.nameEn': 'Nama (Inggris)', 'admin.nameId': 'Nama (Indonesia)', 'admin.descEn': 'Deskripsi (Inggris)', 'admin.descId': 'Deskripsi (Indonesia)',
    'admin.icon': 'Ikon', 'admin.value': 'Nilai', 'admin.confirmDeleteAch': 'Hapus "{name}"? Hanya bisa jika belum ada yang membukanya.',
    'admin.appSettings': 'Pengaturan aplikasi', 'admin.appName': 'Nama aplikasi', 'admin.defaultLanguage': 'Bahasa bawaan', 'admin.supportEmail': 'Email dukungan',
    'admin.announcement': 'Pengumuman dasbor', 'admin.registrationOpen': 'Pendaftaran dibuka', 'admin.maintenance': 'Mode perawatan',
    'admin.maintenanceHint': 'Hanya admin yang bisa memakai aplikasi saat ini aktif.', 'admin.rankRequirements': 'Syarat rank',
    'admin.rankHint': 'Rank membutuhkan level dan jumlah pencapaian. Rank didapat berurutan dan tidak bisa diatur manual.',
    'admin.title': 'Gelar', 'admin.minLevel': 'Level min.', 'admin.minAch': 'Pencapaian min.',

    'log.LOGIN': 'Masuk', 'log.LOGOUT': 'Keluar', 'log.LOGIN_FAILED': 'Gagal masuk', 'log.REGISTER': 'Mendaftar', 'log.VERIFY': 'Email terverifikasi',
    'log.PASSWORD_RESET': 'Reset kata sandi', 'log.RESET_REQUEST': 'Minta reset', 'log.PASSWORD_CHANGE': 'Ganti kata sandi', 'log.PROFILE_UPDATE': 'Profil diperbarui',
    'log.QUEST_CREATE': 'Quest dibuat', 'log.QUEST_DELETE': 'Quest dihapus', 'log.QUEST_COMPLETE': 'Quest selesai', 'log.LEVEL_UP': 'Naik level', 'log.RANK_UP': 'Naik rank',
    'log.ACHIEVEMENT': 'Pencapaian', 'log.ACCESS_DENIED': 'Akses ditolak',

    'err.EMAIL_TAKEN': 'Email ini sudah terdaftar.', 'err.USERNAME_TAKEN': 'Username ini sudah dipakai.', 'err.INVALID_EMAIL': 'Masukkan alamat email yang valid.',
    'err.WEAK_PASSWORD': 'Kata sandi belum memenuhi semua syarat.', 'err.PASSWORD_MISMATCH': 'Kata sandi tidak cocok.', 'err.REGISTRATION_CLOSED': 'Pendaftaran sedang ditutup.',
    'err.RATE_LIMITED': 'Terlalu banyak percobaan. Tunggu sebentar lalu coba lagi.', 'err.OTP_COOLDOWN': 'Tunggu {retryAfter} detik sebelum meminta kode baru.',
    'err.INVALID_OTP': 'Kode tidak valid.', 'err.OTP_EXPIRED': 'Kode sudah kedaluwarsa. Minta kode baru.', 'err.OTP_LOCKED': 'Terlalu banyak kode salah. Minta kode baru.',
    'err.INVALID_CREDENTIALS': 'Email/username atau kata sandi salah.', 'err.ACCOUNT_LOCKED': 'Terlalu banyak percobaan gagal. Coba lagi dalam 15 menit.',
    'err.NOT_VERIFIED': 'Verifikasi email kamu terlebih dahulu.', 'err.ACCOUNT_SUSPENDED': 'Akun ini ditangguhkan. Hubungi dukungan.', 'err.ACCOUNT_INACTIVE': 'Akun ini nonaktif. Hubungi dukungan.',
    'err.UNAUTHORIZED': 'Sesimu telah berakhir. Silakan masuk lagi.', 'err.FORBIDDEN': 'Kamu tidak punya izin untuk itu.', 'err.NOT_FOUND': 'Tidak ditemukan.',
    'err.INVALID_STATE': 'Aksi ini belum tersedia untuk quest ini.', 'err.ALREADY_COMPLETED': 'Sudah selesai untuk periode ini.', 'err.LIMIT': 'Kamu sudah mencapai batas.',
    'err.BUSY': 'Sistem sedang sibuk. Silakan coba lagi.', 'err.MAINTENANCE': 'AWAKEN sedang dalam perawatan. Coba lagi nanti.', 'err.INTERNAL': 'Terjadi kesalahan. Silakan coba lagi.',
    'err.NETWORK': 'Tidak bisa terhubung ke server. Periksa koneksimu.', 'err.TIMEOUT': 'Server terlalu lama merespons. Silakan coba lagi.', 'err.OFFLINE': 'Kamu sedang offline.',
    'err.NOT_CONFIGURED': 'Aplikasi belum tersambung ke backend (API_URL di assets/js/config.js).', 'err.IN_USE': 'Sedang dipakai sehingga tidak bisa dihapus.'
  };

  const DICT = { en: EN, id: ID };

  const I18n = {
    lang: 'id',
    dict: DICT,
    has(key) { return key in DICT[this.lang] || key in EN; },
    /** t(key, vars, fallback): looks up the current language, then English, then fallback/key. */
    t(key, vars, fallback) {
      let s = DICT[this.lang][key];
      if (s === undefined) s = EN[key];
      if (s === undefined) return fallback !== undefined ? fallback : key;
      return vars ? s.replace(/\{(\w+)\}/g, (m, k) => (vars[k] !== undefined && vars[k] !== null ? vars[k] : m)) : s;
    },
    apply(root) {
      root = root || document;
      root.querySelectorAll('[data-i18n]').forEach((el) => { el.textContent = this.t(el.dataset.i18n); });
      root.querySelectorAll('[data-i18n-html]').forEach((el) => { el.innerHTML = this.t(el.dataset.i18nHtml); }); // dictionary strings only, never user data
      root.querySelectorAll('[data-i18n-aria]').forEach((el) => { el.setAttribute('aria-label', this.t(el.dataset.i18nAria)); });
      root.querySelectorAll('[data-i18n-placeholder]').forEach((el) => { el.setAttribute('placeholder', this.t(el.dataset.i18nPlaceholder)); });
    },
    setLang(lang) {
      if (!DICT[lang]) return;
      this.lang = lang;
      localStorage.setItem('awaken.lang', lang);
      document.documentElement.lang = lang;
      this.apply();
      window.dispatchEvent(new CustomEvent('awaken:lang', { detail: lang }));
    },
    init() {
      const saved = localStorage.getItem('awaken.lang');
      const def = (window.AWAKEN_CONFIG && window.AWAKEN_CONFIG.DEFAULT_LANGUAGE) || 'id';
      this.lang = DICT[saved] ? saved : (DICT[def] ? def : 'id');
      document.documentElement.lang = this.lang;
      this.apply();
    }
  };

  window.I18n = I18n;
})();
