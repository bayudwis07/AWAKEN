/**
 * AWAKEN — Config.gs
 * Static configuration. Secrets live in Script Properties, never here or in the frontend.
 *
 * Script Properties used (Project Settings > Script properties):
 *   SPREADSHEET_ID          (optional when the script is bound to the spreadsheet)
 *   PEPPER                  long random string mixed into every password hash (required)
 *   PBKDF2_ITERATIONS       default 10000, see README "Choosing PBKDF2 iterations"
 *   MAIL_SENDER_NAME        default "AWAKEN System"
 *   ADMIN_EMAIL, ADMIN_USERNAME, ADMIN_INITIAL_PASSWORD   used once by createAdmin()
 */

var APP = {
  NAME: 'AWAKEN',
  VERSION: '1.0.0',
  DB_VERSION: 1,
  HASH_ALGORITHM: 'PBKDF2-HMAC-SHA256',
  HASH_VERSION: 1,
  DEFAULT_ITERATIONS: 10000,
  HASH_KEY_LENGTH: 32,
  OTP_TTL_MINUTES: 5,
  OTP_MAX_ATTEMPTS: 5,
  OTP_RESEND_COOLDOWN_SEC: 60,
  OTP_MAX_PER_HOUR: 6,
  LOGIN_MAX_FAILS: 5,
  LOGIN_LOCK_MINUTES: 15,
  SESSION_HOURS: 12,
  SESSION_REMEMBER_DAYS: 30,
  SESSION_CACHE_SECONDS: 21600, // CacheService maximum (6h)
  CONFIG_CACHE_SECONDS: 600,
  MAX_PAGE_SIZE: 100,
  DEFAULT_TIMEZONE: 'Asia/Bangkok',
  LANGUAGES: ['id', 'en'],
  THEMES: ['light', 'dark', 'system']
};

var SHEETS = {
  USERS: ['UserID', 'Username', 'FullName', 'DisplayName', 'Email', 'PasswordHash', 'Salt', 'HashAlgorithm', 'HashVersion',
    'Iterations', 'PasswordWrap', 'Role', 'Occupation', 'Language', 'Theme', 'TimeZone', 'DateOfBirth', 'Bio', 'Avatar',
    'Level', 'TotalEXP', 'Rank', 'Status', 'FailedLogins', 'LockedUntil', 'LastLoginAt', 'LastRolloverDate', 'CreatedAt', 'UpdatedAt'],
  QUESTS: ['QuestID', 'UserID', 'QuestTitle', 'Description', 'Category', 'Difficulty', 'QuestType', 'EXPReward', 'RelatedStat',
    'Deadline', 'Status', 'Progress', 'RecurringSchedule', 'LastCompletedPeriod', 'CompletionDate', 'TemplateID', 'CreatedAt', 'UpdatedAt'],
  QUEST_HISTORY: ['HistoryID', 'QuestID', 'UserID', 'PeriodKey', 'CompletionDate', 'EXPGranted', 'CompletionStatus', 'Category',
    'Difficulty', 'QuestType', 'RelatedStat', 'LocalHour', 'VerifiedAt'],
  CHARACTER_STATS: ['StatID', 'UserID', 'STR', 'INT', 'VIT', 'AGI', 'WIS', 'DISC', 'UpdatedAt'],
  ACHIEVEMENTS: ['AchievementID', 'AchievementName', 'AchievementNameID', 'Description', 'DescriptionID', 'Rarity', 'Icon',
    'RequirementType', 'RequirementValue', 'Active'],
  USER_ACHIEVEMENTS: ['ID', 'UserID', 'AchievementID', 'UnlockedAt'],
  OTP_VERIFICATION: ['OTP_ID', 'UserID', 'Email', 'Purpose', 'OTPHash', 'ExpiresAt', 'Attempts', 'Status', 'CreatedAt'],
  DAILY_ACTIVITY: ['ActivityID', 'UserID', 'ActivityDate', 'ActivityName', 'QuestID', 'Status', 'EXPReward'],
  ACTIVITY_LOGS: ['LogID', 'UserID', 'Action', 'Description', 'Timestamp', 'IPAddress'],
  SETTINGS: ['SettingID', 'SettingKey', 'SettingValue', 'UpdatedAt'],
  SYSTEM_CONFIG: ['ConfigID', 'ConfigKey', 'ConfigValue', 'UpdatedAt'],
  SESSIONS: ['SessionID', 'TokenHash', 'UserID', 'ExpiresAt', 'Remember', 'Status', 'CreatedAt'],
  QUEST_TEMPLATES: ['TemplateID', 'Occupation', 'QuestTitle', 'Description', 'Category', 'Difficulty', 'QuestType', 'RelatedStat', 'Active', 'CreatedAt']
};

var ROLES = { USER: 'USER', ADMIN: 'ADMIN' };
var USER_STATUS = { PENDING: 'PENDING', ACTIVE: 'ACTIVE', INACTIVE: 'INACTIVE', SUSPENDED: 'SUSPENDED' };
var QUEST_STATUS = { AVAILABLE: 'Available', IN_PROGRESS: 'In Progress', COMPLETED: 'Completed', FAILED: 'Failed', EXPIRED: 'Expired' };

var CATEGORIES = ['Education', 'Career', 'Financial', 'Health', 'Fitness', 'Spiritual', 'Productivity', 'Social', 'Personal Development', 'Daily Habits'];
var QUEST_TYPES = ['Daily', 'Weekly', 'Monthly', 'Main', 'Side', 'Special', 'Challenge'];
var DIFFICULTIES = ['Easy', 'Normal', 'Hard', 'Epic', 'Legendary'];
var STATS = ['STR', 'INT', 'VIT', 'AGI', 'WIS', 'DISC'];
var OCCUPATIONS = ['Student', 'University Student', 'Employee', 'Entrepreneur', 'Freelancer', 'Government Employee',
  'Job Seeker', 'Professional', 'Homemaker', 'General', 'Other'];
var RARITIES = ['Common', 'Rare', 'Epic', 'Legendary', 'Mythical'];
var RECURRING = { Daily: 'DAILY', Weekly: 'WEEKLY', Monthly: 'MONTHLY' };

/** Defaults written to SYSTEM_CONFIG by initDatabase(); admins edit them afterwards. */
var DEFAULT_CONFIG = {
  EXP_REWARDS: { Easy: 10, Normal: 25, Hard: 50, Epic: 100, Legendary: 250 },
  STAT_POINTS: { Easy: 1, Normal: 2, Hard: 3, Epic: 5, Legendary: 10 },
  MAX_DAILY_EXP: 1500,
  LEVEL_BASE: 100,
  LEVEL_EXPONENT: 1.5,
  RANK_REQUIREMENTS: [
    { rank: 'F', title: 'Beginner', minLevel: 1, minAchievements: 0 },
    { rank: 'E', title: 'Novice', minLevel: 5, minAchievements: 1 },
    { rank: 'D', title: 'Apprentice', minLevel: 10, minAchievements: 2 },
    { rank: 'C', title: 'Adept', minLevel: 20, minAchievements: 4 },
    { rank: 'B', title: 'Expert', minLevel: 30, minAchievements: 6 },
    { rank: 'A', title: 'Master', minLevel: 40, minAchievements: 8 },
    { rank: 'S', title: 'Elite', minLevel: 50, minAchievements: 10 },
    { rank: 'SS', title: 'Transcendent', minLevel: 65, minAchievements: 12 },
    { rank: 'SSS', title: 'Mythical', minLevel: 80, minAchievements: 14 },
    { rank: 'Monarch', title: 'Ultimate', minLevel: 100, minAchievements: 16 }
  ]
};

var DEFAULT_SETTINGS = {
  APP_NAME: 'AWAKEN',
  REGISTRATION_OPEN: 'true',
  MAINTENANCE_MODE: 'false',
  DEFAULT_LANGUAGE: 'id',
  SUPPORT_EMAIL: '',
  ANNOUNCEMENT: ''
};

var DEFAULT_ACHIEVEMENTS = [
  ['ACH_FIRST', 'First Awakening', 'Kebangkitan Pertama', 'Complete your first quest.', 'Selesaikan quest pertamamu.', 'Common', 'bi-stars', 'QUESTS_COMPLETED', 1],
  ['ACH_TEN', 'Getting Started', 'Mulai Melangkah', 'Complete 10 quests.', 'Selesaikan 10 quest.', 'Common', 'bi-flag', 'QUESTS_COMPLETED', 10],
  ['ACH_EARLY', 'Early Bird', 'Burung Pagi', 'Complete a quest before 08:00.', 'Selesaikan quest sebelum pukul 08.00.', 'Common', 'bi-sunrise', 'MORNING_QUEST', 1],
  ['ACH_STREAK7', 'Consistency', 'Konsisten', 'Maintain a 7-day streak.', 'Pertahankan streak 7 hari.', 'Rare', 'bi-fire', 'STREAK', 7],
  ['ACH_DAILY30', 'Daily Devotee', 'Setia Harian', 'Complete 30 daily quests.', 'Selesaikan 30 quest harian.', 'Rare', 'bi-calendar-check', 'DAILY_COMPLETED', 30],
  ['ACH_HUNTER', 'Quest Hunter', 'Pemburu Quest', 'Complete 100 quests.', 'Selesaikan 100 quest.', 'Rare', 'bi-bullseye', 'QUESTS_COMPLETED', 100],
  ['ACH_MONEY', 'Money Master', 'Ahli Keuangan', 'Complete 30 financial quests.', 'Selesaikan 30 quest keuangan.', 'Rare', 'bi-cash-coin', 'CATEGORY_Financial', 30],
  ['ACH_HEALTH', 'Healthy Body', 'Tubuh Sehat', 'Complete 20 health quests.', 'Selesaikan 20 quest kesehatan.', 'Rare', 'bi-heart-pulse', 'CATEGORY_Health', 20],
  ['ACH_SPIRIT', 'Spirit Path', 'Jalan Spiritual', 'Complete 20 spiritual quests.', 'Selesaikan 20 quest spiritual.', 'Rare', 'bi-moon-stars', 'CATEGORY_Spiritual', 20],
  ['ACH_SOCIAL', 'Social Link', 'Jalinan Sosial', 'Complete 20 social quests.', 'Selesaikan 20 quest sosial.', 'Rare', 'bi-people', 'CATEGORY_Social', 20],
  ['ACH_CAREER', 'Career Climber', 'Pendaki Karier', 'Complete 30 career quests.', 'Selesaikan 30 quest karier.', 'Rare', 'bi-briefcase', 'CATEGORY_Career', 30],
  ['ACH_STREAK30', 'Iron Will', 'Tekad Baja', 'Maintain a 30-day streak.', 'Pertahankan streak 30 hari.', 'Epic', 'bi-shield-check', 'STREAK', 30],
  ['ACH_WARRIOR', 'Warrior', 'Pejuang', 'Complete 50 fitness quests.', 'Selesaikan 50 quest kebugaran.', 'Epic', 'bi-lightning-charge', 'CATEGORY_Fitness', 50],
  ['ACH_SCHOLAR', 'Scholar', 'Cendekiawan', 'Complete 50 learning quests.', 'Selesaikan 50 quest belajar.', 'Epic', 'bi-book', 'CATEGORY_Education', 50],
  ['ACH_LEGEND1', 'Legendary Feat', 'Prestasi Legendaris', 'Complete a Legendary quest.', 'Selesaikan quest Legendaris.', 'Epic', 'bi-gem', 'DIFFICULTY_Legendary', 1],
  ['ACH_LV25', 'Unstoppable', 'Tak Terhentikan', 'Reach Level 25.', 'Capai Level 25.', 'Epic', 'bi-graph-up-arrow', 'LEVEL', 25],
  ['ACH_LV50', 'The Awakening', 'Sang Terbangun', 'Reach Level 50.', 'Capai Level 50.', 'Legendary', 'bi-brightness-high', 'LEVEL', 50],
  ['ACH_500', 'Legend in the Making', 'Calon Legenda', 'Complete 500 quests.', 'Selesaikan 500 quest.', 'Legendary', 'bi-trophy', 'QUESTS_COMPLETED', 500],
  ['ACH_STREAK100', 'Unbroken', 'Tak Terpatahkan', 'Maintain a 100-day streak.', 'Pertahankan streak 100 hari.', 'Mythical', 'bi-infinity', 'STREAK', 100],
  ['ACH_LV100', "Monarch's Path", 'Jalan Sang Monarch', 'Reach Level 100.', 'Capai Level 100.', 'Mythical', 'bi-award', 'LEVEL', 100]
];

/** Default quest templates per occupation: [occupation, title, description, category, difficulty, type, stat]. */
var DEFAULT_TEMPLATES = [
  ['General', 'Exercise 30 minutes', 'Any movement counts: walk, run, gym or home workout.', 'Fitness', 'Normal', 'Daily', 'STR'],
  ['General', 'Read 10 pages', 'Read at least 10 pages of a book.', 'Education', 'Easy', 'Daily', 'INT'],
  ['General', 'Drink enough water', 'Around 8 glasses through the day.', 'Health', 'Easy', 'Daily', 'VIT'],
  ['General', 'Sleep on schedule', 'Go to bed at your planned time.', 'Daily Habits', 'Easy', 'Daily', 'DISC'],
  ['General', 'Complete your most important task', 'Finish the one task that moves your day forward.', 'Productivity', 'Normal', 'Daily', 'AGI'],
  ['General', 'Weekly reflection', 'Review your week and plan the next one.', 'Personal Development', 'Normal', 'Weekly', 'WIS'],
  ['Student', 'Study for 1 hour', 'Focused study without distractions.', 'Education', 'Normal', 'Daily', 'INT'],
  ['Student', 'Finish homework', 'Complete today\'s assignments.', 'Education', 'Normal', 'Daily', 'DISC'],
  ['University Student', 'Study for 1 hour', 'Focused study session.', 'Education', 'Normal', 'Daily', 'INT'],
  ['University Student', 'Work on thesis or project', 'Make measurable progress on a big assignment.', 'Education', 'Hard', 'Weekly', 'INT'],
  ['Employee', 'Plan tomorrow', 'Write tomorrow\'s top 3 tasks before you stop work.', 'Career', 'Easy', 'Daily', 'WIS'],
  ['Employee', 'Learn a work skill', 'Spend 30 minutes on a course or skill.', 'Career', 'Normal', 'Weekly', 'INT'],
  ['Entrepreneur', 'Review cash flow', 'Check income and expenses for the week.', 'Financial', 'Normal', 'Weekly', 'WIS'],
  ['Entrepreneur', 'Talk to a customer', 'Get real feedback from one customer.', 'Career', 'Normal', 'Weekly', 'AGI'],
  ['Freelancer', 'Send invoices', 'Make sure finished work is billed.', 'Financial', 'Normal', 'Weekly', 'DISC'],
  ['Freelancer', 'Update portfolio', 'Add one recent piece of work.', 'Career', 'Normal', 'Monthly', 'AGI'],
  ['Government Employee', 'Clear priority documents', 'Finish the most important paperwork.', 'Career', 'Normal', 'Daily', 'AGI'],
  ['Job Seeker', 'Apply to one job', 'Send one tailored application.', 'Career', 'Normal', 'Daily', 'AGI'],
  ['Job Seeker', 'Practice an interview', 'Rehearse answers for 20 minutes.', 'Career', 'Normal', 'Weekly', 'WIS'],
  ['Professional', 'Deep work block', '90 minutes of focused work.', 'Productivity', 'Hard', 'Daily', 'AGI'],
  ['Homemaker', 'Plan the week\'s meals', 'Plan meals and the shopping list.', 'Daily Habits', 'Normal', 'Weekly', 'WIS'],
  ['Homemaker', 'Take 30 minutes for yourself', 'Read, rest or do a hobby.', 'Personal Development', 'Easy', 'Daily', 'VIT']
];
