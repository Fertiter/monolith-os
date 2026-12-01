import { ensureSyncSchema } from './syncSchema';

export interface SqliteStatement {
  run: (...params: any[]) => any;
  get: (...params: any[]) => any;
  all: (...params: any[]) => any[];
}

export interface SqliteDatabase {
  exec: (sql: string) => void;
  prepare: (sql: string) => SqliteStatement;
  close?: () => void;
}

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

function fmtDate(d: Date): string {
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

function createRng(seed = 20261129) {
  let state = seed >>> 0;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

function getTimeOfDay(hour: number): 'Утро' | 'День' | 'Вечер' | 'Ночь' {
  if (hour >= 5 && hour < 12) return 'Утро';
  if (hour >= 12 && hour < 18) return 'День';
  if (hour >= 18 && hour < 23) return 'Вечер';
  return 'Ночь';
}

export function getDefaultSettings(): Record<string, string> {
  const now = new Date();
  return {
    daily_spend_limit: '85',
    starting_balance: '0',
    currency_symbol: 'BYN',
    heatmap_start_date: `${now.getFullYear()}-01-01`,
    onboarding_completed: 'false',
    user_name: '',
    user_age: '25',
    user_occupation: '',
    wake_time: '06:30',
    sleep_time: '23:30',
    ai_provider: 'gemini',
    ai_api_key: '',
    ai_base_url: 'https://api.openai.com/v1',
    ai_model: 'gemini-4-hydrogen',
    strict_mode: 'true',
    notifications_enabled: 'true',
    minimize_to_tray: 'true',
    day_start_hour: '5',
    day_end_hour: '23',
    ui_theme: 'obsidian',
    ui_compact: 'false',
    auto_apply_weekly_template: 'true',
    sync_device_id: '',
    sync_role: '',
    sync_tg_bot_token: '',
    sync_tg_pc_channel_id: '',
    sync_tg_android_channel_id: '',
    sync_secret_key: '',
    sync_auto_enabled: 'true',
    sync_last_at: '',
    sync_last_status: '',
    sync_last_remote_file_id: '',
    sync_last_local_hash: '',
    settings_updated_at: '',
  };
}

export const DEFAULT_SETTINGS: Record<string, string> = getDefaultSettings();

export function initializeCleanDatabase(db: SqliteDatabase): void {
  const insertSetting = db.prepare('INSERT OR IGNORE INTO settings (key, value) VALUES (?, ?)');
  for (const [k, v] of Object.entries(getDefaultSettings())) {
    if (k === 'sync_role' && !v) continue;
    insertSetting.run(k, v);
  }
}

export function resetCleanDatabase(db: SqliteDatabase): void {
  const prevRole = (
    db.prepare("SELECT value FROM settings WHERE key = 'sync_role'").get() as
      | { value: string }
      | undefined
  )?.value;
  const role: 'PC' | 'ANDROID' = prevRole === 'ANDROID' ? 'ANDROID' : 'PC';

  db.exec('BEGIN TRANSACTION');
  try {
    db.exec(`
      DELETE FROM weekly_template_slots;
      DELETE FROM daily_checkins;
      DELETE FROM urge_logs;
      DELETE FROM savings_operations;
      DELETE FROM dreams;
      DELETE FROM ai_audits;
      DELETE FROM transactions;
      DELETE FROM relapses;
      DELETE FROM habit_logs;
      DELETE FROM habits;
      DELETE FROM tasks;
      DELETE FROM settings;
    `);
    initializeCleanDatabase(db);
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
  ensureSyncSchema(db, role);
}

export function seedDreamsAndSavings(db: SqliteDatabase): void {
  const existingDreams = db.prepare('SELECT COUNT(*) as cnt FROM dreams').get() as
    | { cnt: number }
    | undefined;
  if (existingDreams && existingDreams.cnt > 0) return;

  const insertDream = db.prepare(`
    INSERT INTO dreams (title, target_amount, deadline, motivation_note, is_primary, achieved, created_at)
    VALUES (?, ?, ?, ?, ?, 0, ?)
  `);

  const res1 = insertDream.run(
    'Собственная студия и финансовая подушка',
    45000,
    '2027-09-01',
    'Полная автономность, рабочее пространство без шума и 18 месяцев финансовой безопасности. Каждый отказ от мусорной траты приближает ключ от двери.',
    1,
    '2025-01-10T08:00:00.000Z'
  );
  const primaryDreamId = Number(res1.lastInsertRowid);

  insertDream.run(
    'Автомобиль для свободы передвижения',
    68000,
    '2028-06-01',
    'Мобильность без компромиссов и результат системной дисциплины на дистанции 2–3 лет.',
    0,
    '2025-03-15T08:00:00.000Z'
  );

  const insertOp = db.prepare(`
    INSERT INTO savings_operations (date, timestamp, type, amount, purpose, dream_id, affects_balance)
    VALUES (?, ?, ?, ?, ?, ?, 0)
  `);

  const ops: Array<{ date: string; type: 'DEPOSIT' | 'WITHDRAW'; amount: number; purpose: string; dream: number | null }> = [
    { date: '2025-06-06', type: 'DEPOSIT', amount: 1400, purpose: 'Ежемесячный резерв с дохода (июнь)', dream: primaryDreamId },
    { date: '2025-08-06', type: 'DEPOSIT', amount: 1600, purpose: 'Резерв с основного дохода (август)', dream: primaryDreamId },
    { date: '2025-10-06', type: 'DEPOSIT', amount: 1850, purpose: 'Накопление в фонд цели', dream: primaryDreamId },
    { date: '2025-11-18', type: 'WITHDRAW', amount: 1650, purpose: 'Рабочий 4K монитор и эргономичное кресло', dream: primaryDreamId },
    { date: '2025-12-06', type: 'DEPOSIT', amount: 2100, purpose: 'Годовой бонус в накопления', dream: primaryDreamId },
    { date: '2026-02-06', type: 'DEPOSIT', amount: 1900, purpose: 'Плановое пополнение (февраль)', dream: primaryDreamId },
    { date: '2026-04-06', type: 'DEPOSIT', amount: 2250, purpose: 'Перевод свободного остатка (апрель)', dream: primaryDreamId },
    { date: '2026-05-14', type: 'WITHDRAW', amount: 920, purpose: 'Обучение и профильная сертификация', dream: primaryDreamId },
    { date: '2026-07-06', type: 'DEPOSIT', amount: 2400, purpose: 'Резерв с проектов (июль)', dream: primaryDreamId },
    { date: '2026-09-06', type: 'DEPOSIT', amount: 2650, purpose: 'Системный взнос в мечту (сентябрь)', dream: primaryDreamId },
    { date: '2026-10-21', type: 'DEPOSIT', amount: 1800, purpose: 'Фриланс-бонус в накопительный счет', dream: primaryDreamId },
    { date: '2026-11-06', type: 'DEPOSIT', amount: 2450, purpose: 'Ноябрьский взнос в фонд цели', dream: primaryDreamId },
  ];

  for (const op of ops) {
    insertOp.run(
      op.date,
      `${op.date}T18:00:00.000Z`,
      op.type,
      op.amount,
      op.purpose,
      op.dream
    );
  }
}

export function seedDatabase(
  db: SqliteDatabase,
  forceReset = false,
  defaultRole?: 'PC' | 'ANDROID'
): void {
  const existingRoleRow = db
    .prepare("SELECT value FROM settings WHERE key = 'sync_role'")
    .get() as { value: string } | undefined;
  const resolvedRole: 'PC' | 'ANDROID' =
    defaultRole || (existingRoleRow?.value === 'ANDROID' ? 'ANDROID' : 'PC');

  const existingCountRow = db.prepare('SELECT COUNT(*) as cnt FROM tasks').get() as
    | { cnt: number }
    | undefined;
  if (!forceReset && existingCountRow && existingCountRow.cnt > 0) {
    // Ensure new dreams/savings tables and defaults exist even on existing DBs
    seedDreamsAndSavings(db);
    const insertSetting = db.prepare('INSERT OR IGNORE INTO settings (key, value) VALUES (?, ?)');
    for (const [k, v] of Object.entries(getDefaultSettings())) {
      insertSetting.run(k, v);
    }
    return;
  }

  const rng = createRng(42026);
  const now = new Date();
  const todayStr = fmtDate(now);
  const startDate = new Date(2024, 0, 1);

  db.exec('BEGIN TRANSACTION');
  try {
    if (forceReset) {
      db.exec(`
        DELETE FROM weekly_template_slots;
        DELETE FROM daily_checkins;
        DELETE FROM urge_logs;
        DELETE FROM savings_operations;
        DELETE FROM dreams;
        DELETE FROM ai_audits;
        DELETE FROM transactions;
        DELETE FROM relapses;
        DELETE FROM habit_logs;
        DELETE FROM habits;
        DELETE FROM tasks;
        DELETE FROM settings;
      `);
    }

    const insertSetting = db.prepare(
      'INSERT OR IGNORE INTO settings (key, value) VALUES (?, ?)'
    );
    const demoDefaults: Record<string, string> = {
      ...getDefaultSettings(),
      sync_role: resolvedRole,
      starting_balance: '6500',
      onboarding_completed: 'true',
    };
    for (const [k, v] of Object.entries(demoDefaults)) {
      insertSetting.run(k, v);
    }

    // 1. Seed Habits (4 Positive, 4 Negative)
    const insertHabit = db.prepare(`
      INSERT INTO habits (name, type, target_frequency, counter_action, clean_since, best_clean_seconds, active, created_at)
      VALUES (?, ?, ?, ?, ?, ?, 1, ?)
    `);

    const positiveHabits = [
      'Силовая тренировка / Кардио',
      'Глубокий код / Работа (90 мин+)',
      'Чтение профильной литературы (30 стр)',
      'Отбой до 23:30 / Сон 7.5ч',
    ];

    const posHabitIds: number[] = [];
    for (const name of positiveHabits) {
      const res = insertHabit.run(name, 'POSITIVE', 'DAILY', '', null, 0, '2024-01-01T06:00:00.000Z');
      posHabitIds.push(Number(res.lastInsertRowid));
    }

    const negativeHabits = [
      {
        name: 'Бесцельный скроллинг / Соцсети',
        counter: 'Положить телефон в другую комнату на 20 мин + 25 отжиманий + таймер 15 мин',
        cleanDaysAgo: 12,
        cleanHoursOffset: 4,
        bestDays: 31,
      },
      {
        name: 'Прокрастинация / Откладывание старта',
        counter: 'Правило 5 минут: открыть целевой файл и выполнить ровно 1 атомарное действие',
        cleanDaysAgo: 19,
        cleanHoursOffset: 7,
        bestDays: 38,
      },
      {
        name: 'Фастфуд и рафинированный сахар',
        counter: 'Выпить 500 мл воды + белковый прием пищи + 10 мин быстрой ходьбы',
        cleanDaysAgo: 41,
        cleanHoursOffset: 2,
        bestDays: 41,
      },
      {
        name: 'Импульсивные покупки',
        counter: 'Заморозка покупки на 72 часа: проверить, сколько дней это отнимет у мечты',
        cleanDaysAgo: 8,
        cleanHoursOffset: 11,
        bestDays: 26,
      },
    ];

    const negHabitIds: number[] = [];
    for (const nh of negativeHabits) {
      const cleanDate = new Date(
        now.getTime() - (nh.cleanDaysAgo * 86400 + nh.cleanHoursOffset * 3600 + 1920) * 1000
      );
      const res = insertHabit.run(
        nh.name,
        'NEGATIVE',
        'DAILY',
        nh.counter,
        cleanDate.toISOString(),
        nh.bestDays * 86400,
        '2024-01-01T06:00:00.000Z'
      );
      negHabitIds.push(Number(res.lastInsertRowid));
    }

    const insertTask = db.prepare(`
      INSERT INTO tasks (title, date, start_time, end_time, status, strict_locked, category, notes, completed_at, created_at)
      VALUES (?, ?, ?, ?, ?, 1, ?, '', ?, ?)
    `);

    const insertHabitLog = db.prepare(`
      INSERT OR IGNORE INTO habit_logs (habit_id, date, completed, logged_at)
      VALUES (?, ?, ?, ?)
    `);

    const insertRelapse = db.prepare(`
      INSERT INTO relapses (habit_id, occurred_at, date, hour_of_day, day_of_week, time_of_day, trigger, counter_action_used, previous_clean_seconds)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    const insertTx = db.prepare(`
      INSERT INTO transactions (date, timestamp, type, amount, category, necessity, description)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `);

    const dailyTaskTemplates = [
      { title: 'Утренний протокол и планирование', start: '06:30', end: '07:15', cat: 'ДИСЦИПЛИНА' },
      { title: 'Глубокий фокус: ключевая архитектура', start: '08:00', end: '09:30', cat: 'ФОКУС' },
      { title: 'Силовая тренировка / Физическая нагрузка', start: '10:00', end: '11:30', cat: 'ЗДОРОВЬЕ' },
      { title: 'Операционные задачи и код-ревью', start: '13:00', end: '15:00', cat: 'ФОКУС' },
      { title: 'Обучение / Разбор алгоритмов', start: '16:30', end: '18:00', cat: 'ОБУЧЕНИЕ' },
      { title: 'Вечерний аудит дня и закрытие долгов', start: '20:00', end: '21:00', cat: 'ДИСЦИПЛИНА' },
    ];

    const triggers: Array<'Стресс' | 'Усталость' | 'Скука' | 'Окружение' | 'Позднее время'> = [
      'Стресс',
      'Усталость',
      'Скука',
      'Окружение',
      'Позднее время',
    ];

    const lastRelapseTimeByHabit: Record<number, number> = {};
    for (const hid of negHabitIds) {
      lastRelapseTimeByHabit[hid] = startDate.getTime();
    }

    const cursor = new Date(startDate.getTime());
    const todayMidnight = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();

    while (cursor.getTime() < todayMidnight) {
      const dateStr = fmtDate(cursor);
      const year = cursor.getFullYear();
      const month = cursor.getMonth();
      const jsDow = cursor.getDay();
      const monDow = (jsDow + 6) % 7;

      let idealProb = 0.22;
      if (year === 2024) {
        idealProb = month < 6 ? 0.10 : 0.24;
      } else if (year === 2025) {
        idealProb = 0.36 + month * 0.025;
      } else if (year === 2026) {
        idealProb = 0.72 + month * 0.015;
      }

      if (monDow === 4 || monDow === 6) idealProb -= 0.05;

      const isIntendedIdeal = rng() < idealProb;
      const morningFailed = isIntendedIdeal ? false : rng() < 0.72;

      const tasksToday = dailyTaskTemplates.slice(0, rng() < 0.5 ? 5 : 6);
      for (let idx = 0; idx < tasksToday.length; idx++) {
        const tpl = tasksToday[idx];
        let done = true;
        if (idx === 1 && morningFailed) {
          done = false;
        } else if (isIntendedIdeal) {
          done = idx === 5 && tasksToday.length === 6 ? rng() < 0.85 : true;
        } else {
          done = rng() < (morningFailed ? 0.42 : 0.62);
        }
        const status = done ? 'DONE' : 'FAILED';
        const completedAt = done ? `${dateStr}T${tpl.end}:00.000Z` : null;
        insertTask.run(
          tpl.title,
          dateStr,
          tpl.start,
          tpl.end,
          status,
          tpl.cat,
          completedAt,
          `${dateStr}T05:30:00.000Z`
        );
      }

      for (let h = 0; h < posHabitIds.length; h++) {
        const completed = isIntendedIdeal ? rng() < 0.94 : rng() < (morningFailed ? 0.45 : 0.65);
        insertHabitLog.run(posHabitIds[h], dateStr, completed ? 1 : 0, `${dateStr}T22:15:00.000Z`);
      }

      const daysToToday = Math.round((todayMidnight - cursor.getTime()) / 86400000);
      let hadRelapseToday = false;
      if (!isIntendedIdeal) {
        const relapseProb = morningFailed ? 0.64 : 0.34;
        if (rng() < relapseProb) {
          const eligibleIndices: number[] = [];
          for (let i = 0; i < negHabitIds.length; i++) {
            if (daysToToday > negativeHabits[i].cleanDaysAgo + 1) {
              eligibleIndices.push(i);
            }
          }
          if (eligibleIndices.length > 0) {
            const pickIdx = eligibleIndices[Math.floor(rng() * eligibleIndices.length)];
            const habitId = negHabitIds[pickIdx];
            const rHour = rng();
            let hour = 22;
            if (rHour < 0.42) hour = 21 + Math.floor(rng() * 3);
            else if (rHour < 0.65) hour = 18 + Math.floor(rng() * 3);
            else if (rHour < 0.80) hour = rng() < 0.5 ? 0 : 1;
            else hour = 13 + Math.floor(rng() * 5);

            const minute = Math.floor(rng() * 60);
            const occDate = new Date(cursor.getFullYear(), cursor.getMonth(), cursor.getDate(), hour, minute, 0);
            const occMs = occDate.getTime();
            const prevCleanSec = Math.max(3600, Math.floor((occMs - lastRelapseTimeByHabit[habitId]) / 1000));
            lastRelapseTimeByHabit[habitId] = occMs;

            let trigger: (typeof triggers)[number] = 'Усталость';
            if (hour >= 22 || hour <= 1) {
              trigger = rng() < 0.55 ? 'Позднее время' : 'Усталость';
            } else if (morningFailed) {
              trigger = rng() < 0.6 ? 'Стресс' : 'Скука';
            } else {
              trigger = triggers[Math.floor(rng() * triggers.length)];
            }

            insertRelapse.run(
              habitId,
              occDate.toISOString(),
              dateStr,
              hour,
              monDow,
              getTimeOfDay(hour),
              trigger,
              rng() < 0.4 ? negativeHabits[pickIdx].counter : '',
              prevCleanSec
            );
            hadRelapseToday = true;
          }
        }
      }

      // Belarusian Ruble (BYN) Transactions
      const dayOfMonth = cursor.getDate();
      if (dayOfMonth === 5) {
        const baseSalary = year === 2024 ? 4100 : year === 2025 ? 5200 : 6400;
        insertTx.run(
          dateStr,
          `${dateStr}T12:00:00.000Z`,
          'INCOME',
          baseSalary,
          'Доход/Зарплата',
          'INCOME',
          'Основной доход (BYN)'
        );
      }
      if (dayOfMonth === 20 && rng() < 0.85) {
        const bonus = Math.round((700 + rng() * 1400) / 10) * 10;
        insertTx.run(
          dateStr,
          `${dateStr}T15:30:00.000Z`,
          'INCOME',
          bonus,
          'Фриланс/Проекты',
          'INCOME',
          'Консалтинг / Разработка'
        );
      }

      const foodCost = Number((18 + rng() * 24).toFixed(2));
      insertTx.run(
        dateStr,
        `${dateStr}T13:45:00.000Z`,
        'EXPENSE',
        foodCost,
        'Еда',
        'ESSENTIAL',
        'Продукты и рацион'
      );

      if (dayOfMonth === 1) {
        insertTx.run(
          dateStr,
          `${dateStr}T10:00:00.000Z`,
          'EXPENSE',
          1250,
          'Базовые нужды',
          'ESSENTIAL',
          'Жилье, коммунальные, связь'
        );
      }

      if (dayOfMonth === 10 || dayOfMonth === 25) {
        insertTx.run(
          dateStr,
          `${dateStr}T11:20:00.000Z`,
          'EXPENSE',
          year === 2024 ? 350 : year === 2025 ? 750 : 1150,
          'Инвестиции/Обучение',
          'INVESTMENT',
          'Инвестиционный резерв / Обучение'
        );
      }

      const wasteProb = morningFailed || hadRelapseToday ? 0.58 : isIntendedIdeal ? 0.08 : 0.25;
      if (rng() < wasteProb) {
        const wasteAmount =
          morningFailed || hadRelapseToday
            ? Math.round((45 + rng() * 68) * 2) / 2
            : Math.round((14 + rng() * 22) * 2) / 2;
        const wasteCat = rng() < 0.65 ? 'Импульсивные траты' : 'Развлечения';
        const wasteDesc =
          wasteCat === 'Импульсивные траты'
            ? 'Доставка / Спонтанная покупка'
            : 'Подписки / Развлечения';
        insertTx.run(
          dateStr,
          `${dateStr}T21:15:00.000Z`,
          'EXPENSE',
          wasteAmount,
          wasteCat,
          'WASTE',
          wasteDesc
        );
      }

      cursor.setDate(cursor.getDate() + 1);
    }

    // 2. Today's dynamic slots
    const curHour = now.getHours();
    const curMin = now.getMinutes();

    const buildTodaySlots = () => {
      const toMinutes = (hhmm: string) => {
        const [h, m] = hhmm.split(':').map(Number);
        return h * 60 + m;
      };

      const baselineSlots: Array<{ title: string; start: string; end: string; cat: string; status: string }> = [
        { title: 'Утренний протокол: вода, замер веса, план дня', start: '06:30', end: '07:15', cat: 'ДИСЦИПЛИНА', status: 'DONE' },
        { title: 'Глубокий фокус: критическая задача #1', start: '08:00', end: '09:45', cat: 'ФОКУС', status: 'DONE' },
        { title: 'Силовая тренировка и кардио-сессия', start: '10:30', end: '12:00', cat: 'ЗДОРОВЬЕ', status: 'DONE' },
        { title: 'Операционная разработка и код-ревью', start: '13:30', end: '15:30', cat: 'ФОКУС', status: 'DONE' },
        { title: 'Проработка аналитики и финансовый учет', start: '16:30', end: '17:45', cat: 'ОБУЧЕНИЕ', status: 'FAILED' },
        { title: 'Стратегическое чтение и разбор заметок', start: '19:00', end: '20:30', cat: 'ОБУЧЕНИЕ', status: 'PENDING' },
        { title: 'Вечерний дебрифинг и подготовка слотов на завтра', start: '21:15', end: '22:00', cat: 'ДИСЦИПЛИНА', status: 'PENDING' },
      ];

      // After midnight before 05:00 the daytime schedule hasn't started yet; seed full 05:00-23:59 day as PENDING.
      if (curHour < 5) {
        return baselineSlots.map((s) => ({ ...s, status: 'PENDING' }));
      }

      const activeStartH = curHour;
      const activeEndMinTotal = Math.min(23 * 60 + 45, activeStartH * 60 + 60);
      const activeStartStr = `${pad2(activeStartH)}:00`;
      const activeEndStr = `${pad2(Math.floor(activeEndMinTotal / 60))}:${pad2(activeEndMinTotal % 60)}`;

      const result = baselineSlots.filter((s) => toMinutes(s.end) <= activeStartH * 60);

      if (activeStartH * 60 < activeEndMinTotal) {
        result.push({
          title: 'Lock-in сессия: финальная сборка и системный аудит',
          start: activeStartStr,
          end: activeEndStr,
          cat: 'ФОКУС',
          status: curMin < 59 ? 'ACTIVE' : 'PENDING',
        });
      }

      const futureSlots = baselineSlots
        .filter((s) => toMinutes(s.start) >= activeEndMinTotal)
        .map((s) => ({ ...s, status: 'PENDING' }));

      if (futureSlots.length > 0) {
        result.push(...futureSlots);
      } else if (activeEndMinTotal + 15 <= 23 * 60 + 55) {
        const nextStart = activeEndMinTotal;
        const nextEnd = Math.min(23 * 60 + 55, nextStart + 45);
        result.push({
          title: 'Вечерний дебрифинг и подготовка слотов на завтра',
          start: `${pad2(Math.floor(nextStart / 60))}:${pad2(nextStart % 60)}`,
          end: `${pad2(Math.floor(nextEnd / 60))}:${pad2(nextEnd % 60)}`,
          cat: 'ДИСЦИПЛИНА',
          status: 'PENDING',
        });
      }

      return result;
    };

    for (const s of buildTodaySlots()) {
      insertTask.run(
        s.title,
        todayStr,
        s.start,
        s.end,
        s.status,
        s.cat,
        s.status === 'DONE' ? `${todayStr}T${s.end}:00.000Z` : null,
        `${todayStr}T05:30:00.000Z`
      );
    }

    insertHabitLog.run(posHabitIds[0], todayStr, 1, `${todayStr}T12:05:00.000Z`);
    insertHabitLog.run(posHabitIds[1], todayStr, 1, `${todayStr}T15:35:00.000Z`);
    insertHabitLog.run(posHabitIds[2], todayStr, 1, `${todayStr}T19:10:00.000Z`);
    insertHabitLog.run(posHabitIds[3], todayStr, 0, `${todayStr}T06:00:00.000Z`);

    insertTx.run(
      todayStr,
      `${todayStr}T13:15:00.000Z`,
      'EXPENSE',
      28.5,
      'Еда',
      'ESSENTIAL',
      'Обед и базовые продукты'
    );
    insertTx.run(
      todayStr,
      `${todayStr}T17:40:00.000Z`,
      'EXPENSE',
      14.0,
      'Базовые нужды',
      'ESSENTIAL',
      'Транспорт / Связь'
    );

    // 3. Historical AI Audits (BYN)
    const insertAudit = db.prepare(`
      INSERT INTO ai_audits (
        period_type, period_start, period_end, summary, correlations_json, correction_plan_json,
        stress_resilience, impulsivity, willpower, financial_rationality, consistency,
        provider, model, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    insertAudit.run(
      'MONTH',
      '2024-11-01',
      '2024-11-30',
      'Системный провал базовой дисциплины. Закрыто менее 48% временных слотов, утренний блок 08:00 сорван 19 раз из 30. После каждого пропуска утреннего фокуса к вечеру следует срыв по соцсетям и импульсивные расходы.',
      JSON.stringify([
        'При провале слота 08:00–09:30 вероятность срыва по негативной привычке вырастает до 68% против 18% в чистые дни.',
        'Более 71% мусорных трат (WASTE) совершаются после 21:00 на фоне триггера "Усталость".',
        'Отсутствие фиксированного времени отбоя сдвигает подъем и разрушает утренний контур.'
      ]),
      JSON.stringify([
        'Жесткая блокировка телефона вне рабочей зоны с 07:45 до 09:45 без исключений.',
        'Лимит WASTE-трат: 0 BYN в будние дни, 72-часовой карантин на любую покупку свыше 35 BYN.',
        'Запуск принудительного Lock-in таймера на первый утренний слот сразу после подъема.'
      ]),
      42, 74, 38, 45, 34, 'local-diagnostic', 'monolith-stats-v1', '2024-12-01T08:00:00.000Z'
    );

    insertAudit.run(
      'MONTH',
      '2025-11-01',
      '2025-11-30',
      'Переходная фаза: доля идеальных дней выросла до 57%, норма накоплений стабилизировалась выше 35%. Сохраняется уязвимость в четверг и пятницу после 21:30 — накопленная усталость выливается в прокрастинацию и перерасход бюджета.',
      JSON.stringify([
        'В четверг и пятницу КПД вечерних слотов падает на 29% относительно понедельника–среды.',
        'Срыв по импульсивным покупкам в 82% случаев совпадает с днями перерасхода дневного лимита.',
        'Регулярность тренировок снизила индекс импульсивности с 74 до 48 пунктов за год.'
      ]),
      JSON.stringify([
        'Перенести тяжелые когнитивные задачи с пятничного вечера на период 08:00–12:00.',
        'При возникновении триггера "Усталость" после 21:00 запускать контр-действие немедленного завершения экрана.',
        'Автоматизировать перевод 20% дохода в накопления на мечту в день поступления.'
      ]),
      64, 48, 62, 69, 59, 'local-diagnostic', 'monolith-stats-v1', '2025-12-01T08:00:00.000Z'
    );

    insertAudit.run(
      'WEEK',
      '2026-11-16',
      '2026-11-22',
      'Высокий операционный стандарт: 84% выполнения расписания и чистая серия по ключевым зависимостям. Единственное слабое звено — послеобеденный слот 16:30–18:00, где сосредоточено 60% всех провалов недели и остаточный риск WASTE-расходов.',
      JSON.stringify([
        'В дни с проваленным утренним слотом 08:00 вероятность срыва возрастает в 3.1 раза, а WASTE-траты выше в 2.3 раза.',
        '78% всех исторических срывов сосредоточены в окне 21:00–00:59 при триггерах "Позднее время" и "Усталость".',
        'Стабильная связка "Утренний фокус + Тренировка" дает 94% вероятность идеального закрытия дня.'
      ]),
      JSON.stringify([
        'Сократить дневной слот 16:30–18:00 до жесткого 60-минутного блока с Lock-in режимом.',
        'Установить жесткий отбой экрана в 22:45 для ликвидации ночного окна уязвимости.',
        'Свести долю WASTE-расходов к < 4% от месячного оборота и направлять разницу в фонд мечты.'
      ]),
      78, 29, 81, 84, 79, 'local-diagnostic', 'monolith-stats-v1', '2026-11-23T08:00:00.000Z'
    );

    seedDreamsAndSavings(db);

    const insertUrge = db.prepare(`
      INSERT INTO urge_logs (habit_id, occurred_at, date, note)
      VALUES (?, ?, ?, ?)
    `);
    for (let u = 0; u < negHabitIds.length; u++) {
      const hid = negHabitIds[u];
      const d1 = new Date(now.getTime() - (u + 2) * 86400000);
      const d2 = new Date(now.getTime() - (u + 5) * 86400000);
      insertUrge.run(hid, d1.toISOString(), fmtDate(d1), negativeHabits[u].counter);
      insertUrge.run(hid, d2.toISOString(), fmtDate(d2), negativeHabits[u].counter);
    }

    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
  ensureSyncSchema(db, resolvedRole);
}
