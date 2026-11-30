import type { SqliteDatabase } from '../db/seed';
import type {
  BehavioralFactsSnapshot,
  DailyCheckin,
  DaySummary,
  DayVerdict,
  Dream,
  FinanceSummary,
  MonthlyTaskMatrix,
  MonthlyTaskRow,
  PeriodReport,
  PeriodType,
  RelapseTrigger,
  RollingHeatmapData,
  SavingsAndDreamsSummary,
  SavingsOperation,
  ScheduleWorkload,
  Task,
  TimeOfDay,
  VulnerabilityMatrix,
  WorkloadDayItem,
  WorkloadMode,
  YearHeatmapData,
} from '../types';

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

export function fmtDate(d: Date): string {
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

function parseDate(dateStr: string): Date {
  const [y, m, d] = dateStr.split('-').map(Number);
  return new Date(y, m - 1, d);
}

function addDays(dateStr: string, delta: number): string {
  const d = parseDate(dateStr);
  d.setDate(d.getDate() + delta);
  return fmtDate(d);
}

function daysInYear(year: number): number {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0 ? 366 : 365;
}

export function getSettingValue(db: SqliteDatabase, key: string, fallback: string): string {
  const row = db.prepare('SELECT value FROM settings WHERE key = ?').get(key) as
    | { value: string }
    | undefined;
  return row ? row.value : fallback;
}

export function getNumericSetting(db: SqliteDatabase, key: string, fallback: number): number {
  const raw = getSettingValue(db, key, String(fallback));
  const num = Number(raw);
  return Number.isFinite(num) ? num : fallback;
}

function computeDaySummaryMap(
  db: SqliteDatabase,
  startDate: string,
  endDate: string,
  dailyLimit: number,
  todayStr: string
): Map<string, DaySummary> {
  const taskRows = db
    .prepare(
      `SELECT date,
              COUNT(*) as total,
              SUM(CASE WHEN status = 'DONE' THEN 1 ELSE 0 END) as done,
              SUM(CASE WHEN status = 'FAILED' THEN 1 ELSE 0 END) as failed
       FROM tasks
       WHERE date >= ? AND date <= ? AND deleted_at IS NULL
       GROUP BY date`
    )
    .all(startDate, endDate) as Array<{ date: string; total: number; done: number; failed: number }>;

  const relapseRows = db
    .prepare(
      `SELECT date, COUNT(*) as cnt
       FROM relapses
       WHERE date >= ? AND date <= ? AND deleted_at IS NULL
         AND habit_id IN (SELECT id FROM habits WHERE deleted_at IS NULL)
       GROUP BY date`
    )
    .all(startDate, endDate) as Array<{ date: string; cnt: number }>;

  const habitRows = db
    .prepare(
      `SELECT hl.date,
              COUNT(*) as total,
              SUM(CASE WHEN hl.completed = 1 THEN 1 ELSE 0 END) as done
       FROM habit_logs hl
       JOIN habits h ON h.id = hl.habit_id
       WHERE h.type = 'POSITIVE' AND h.active = 1 AND h.deleted_at IS NULL AND hl.deleted_at IS NULL AND hl.date >= ? AND hl.date <= ?
       GROUP BY hl.date`
    )
    .all(startDate, endDate) as Array<{ date: string; total: number; done: number }>;

  const txRows = db
    .prepare(
      `SELECT date,
              SUM(CASE WHEN type = 'EXPENSE' AND necessity != 'INVESTMENT' THEN amount ELSE 0 END) as expense,
              SUM(CASE WHEN type = 'EXPENSE' AND necessity = 'INVESTMENT' THEN amount ELSE 0 END) as inv,
              SUM(CASE WHEN type = 'EXPENSE' AND necessity = 'WASTE' THEN amount ELSE 0 END) as waste,
              SUM(CASE WHEN type = 'INCOME' THEN amount ELSE 0 END) as income
       FROM transactions
       WHERE date >= ? AND date <= ? AND deleted_at IS NULL
       GROUP BY date`
    )
    .all(startDate, endDate) as Array<{
    date: string;
    expense: number;
    inv: number;
    waste: number;
    income: number;
  }>;

  const taskMap = new Map(taskRows.map((r) => [r.date, r]));
  const relapseMap = new Map(relapseRows.map((r) => [r.date, r.cnt]));
  const habitMap = new Map(habitRows.map((r) => [r.date, r]));
  const txMap = new Map(txRows.map((r) => [r.date, r]));

  const result = new Map<string, DaySummary>();
  let cur = startDate;
  while (cur <= endDate) {
    const t = taskMap.get(cur);
    const rCnt = relapseMap.get(cur) || 0;
    const h = habitMap.get(cur);
    const tx = txMap.get(cur);

    const totalTasks = t ? Number(t.total) : 0;
    const doneTasks = t ? Number(t.done) : 0;
    const failedTasks = t ? Number(t.failed) : 0;
    const positiveDone = h ? Number(h.done) : 0;
    const positiveTotal = h ? Number(h.total) : 0;
    const totalExpense = tx ? Number(tx.expense) : 0;
    const investmentExpense = tx ? Number(tx.inv) : 0;
    const wasteExpense = tx ? Number(tx.waste) : 0;
    const totalIncome = tx ? Number(tx.income) : 0;

    const isFuture = cur > todayStr;
    const hasData =
      totalTasks > 0 || rCnt > 0 || totalExpense > 0 || investmentExpense > 0 || totalIncome > 0 || positiveTotal > 0;
    const taskCompletionPct = totalTasks > 0 ? Math.round((doneTasks / totalTasks) * 100) : 0;

    const failReasons: string[] = [];
    let status: DayVerdict = 'NODATA';

    if (!isFuture && hasData) {
      const tasksFinalized = cur < todayStr || failedTasks > 0 || doneTasks + failedTasks === totalTasks;
      if (totalTasks > 0 && taskCompletionPct < 80 && tasksFinalized) {
        failReasons.push(`ЗАДАЧИ ${taskCompletionPct}% < 80%`);
      }
      if (rCnt > 0) {
        failReasons.push(`СРЫВ x${rCnt}`);
      }
      if (totalExpense > dailyLimit) {
        failReasons.push(`ПЕРЕРАСХОД ЛИМИТА`);
      }
      if (failReasons.length > 0) {
        status = 'FAILED';
      } else if (cur < todayStr ? totalTasks > 0 || positiveTotal > 0 : doneTasks > 0 || positiveDone > 0) {
        status = 'IDEAL';
      }
    }

    result.set(cur, {
      date: cur,
      totalTasks,
      doneTasks,
      failedTasks,
      taskCompletionPct,
      relapseCount: rCnt,
      positiveDone,
      positiveTotal,
      totalExpense,
      wasteExpense,
      investmentExpense,
      totalIncome,
      dailyLimit,
      status,
      failReasons,
    });

    cur = addDays(cur, 1);
  }

  return result;
}

export function getHeatmapYears(db: SqliteDatabase, requestedYears?: number[]): YearHeatmapData[] {
  const dailyLimit = getNumericSetting(db, 'daily_spend_limit', 85);
  const todayStr = fmtDate(new Date());
  const currentYear = new Date().getFullYear();

  const years =
    requestedYears && requestedYears.length > 0
      ? requestedYears
      : [currentYear, currentYear - 1, currentYear - 2];

  const minYear = Math.min(...years);
  const maxYear = Math.max(...years);
  const map = computeDaySummaryMap(db, `${minYear}-01-01`, `${maxYear}-12-31`, dailyLimit, todayStr);

  return years.map((year) => {
    const days: DaySummary[] = [];
    let cur = `${year}-01-01`;
    const end = `${year}-12-31`;
    let idealDays = 0;
    let failedDays = 0;
    let trackedDays = 0;
    let currentStreak = 0;
    let longestStreak = 0;
    let running = 0;

    while (cur <= end) {
      const summary = map.get(cur)!;
      days.push(summary);
      if (summary.status !== 'NODATA') {
        trackedDays++;
        if (summary.status === 'IDEAL') {
          idealDays++;
          running++;
          if (running > longestStreak) longestStreak = running;
        } else {
          failedDays++;
          running = 0;
        }
      }
      cur = addDays(cur, 1);
    }

    // Current active streak counting backwards from latest non-NODATA day in that year
    for (let i = days.length - 1; i >= 0; i--) {
      if (days[i].status === 'NODATA') continue;
      if (days[i].status === 'IDEAL') {
        currentStreak++;
      } else {
        break;
      }
    }

    return {
      year,
      idealDays,
      failedDays,
      trackedDays,
      totalDaysInYear: daysInYear(year),
      currentStreak,
      longestStreak,
      days,
    };
  });
}

export function getRollingHeatmap(db: SqliteDatabase, startDateInput: string): RollingHeatmapData {
  const dailyLimit = getNumericSetting(db, 'daily_spend_limit', 85);
  const todayStr = fmtDate(new Date());

  const parsedStart = parseDate(startDateInput);
  const safeStart = Number.isNaN(parsedStart.getTime())
    ? `${new Date().getFullYear()}-01-01`
    : startDateInput;
  const sDate = parseDate(safeStart);
  const eDate = new Date(sDate.getFullYear() + 1, sDate.getMonth(), sDate.getDate() - 1);
  const endDate = fmtDate(eDate);

  const map = computeDaySummaryMap(db, safeStart, endDate, dailyLimit, todayStr);
  const days: DaySummary[] = [];
  let cur = safeStart;
  let idealDays = 0;
  let failedDays = 0;
  let trackedDays = 0;
  let currentStreak = 0;
  let longestStreak = 0;
  let running = 0;

  while (cur <= endDate) {
    const summary = map.get(cur)!;
    days.push(summary);
    if (summary.status !== 'NODATA') {
      trackedDays++;
      if (summary.status === 'IDEAL') {
        idealDays++;
        running++;
        if (running > longestStreak) longestStreak = running;
      } else {
        failedDays++;
        running = 0;
      }
    }
    cur = addDays(cur, 1);
  }

  for (let i = days.length - 1; i >= 0; i--) {
    if (days[i].status === 'NODATA') continue;
    if (days[i].status === 'IDEAL') {
      currentStreak++;
    } else {
      break;
    }
  }

  return {
    startDate: safeStart,
    endDate,
    idealDays,
    failedDays,
    trackedDays,
    totalDaysInRange: days.length,
    currentStreak,
    longestStreak,
    days,
  };
}

export function getMonthlyTaskMatrix(db: SqliteDatabase, monthStr: string): MonthlyTaskMatrix {
  const [yStr, mStr] = monthStr.split('-');
  const y = Number(yStr) || new Date().getFullYear();
  const m = Number(mStr) || new Date().getMonth() + 1;
  const normalizedMonth = `${y}-${pad2(m)}`;
  const daysInMonth = new Date(y, m, 0).getDate();
  const startDate = `${normalizedMonth}-01`;
  const endDate = `${normalizedMonth}-${pad2(daysInMonth)}`;
  const todayStr = fmtDate(new Date());
  const dailyLimit = getNumericSetting(db, 'daily_spend_limit', 85);

  const habits = db
    .prepare(
      "SELECT id, name FROM habits WHERE type = 'POSITIVE' AND active = 1 AND deleted_at IS NULL ORDER BY id ASC"
    )
    .all() as Array<{ id: number; name: string }>;

  const historyStart = addDays(todayStr, -180);
  const logStart = startDate < historyStart ? startDate : historyStart;
  const logEnd = endDate > todayStr ? endDate : todayStr;

  const allLogs = db
    .prepare(
      `SELECT habit_id, date, completed
       FROM habit_logs
       WHERE date >= ? AND date <= ? AND deleted_at IS NULL`
    )
    .all(logStart, logEnd) as Array<{
    habit_id: number;
    date: string;
    completed: number;
  }>;

  const doneByHabit = new Map<number, Set<string>>();
  for (const l of allLogs) {
    if (l.completed !== 1) continue;
    if (!doneByHabit.has(l.habit_id)) doneByHabit.set(l.habit_id, new Set());
    doneByHabit.get(l.habit_id)!.add(l.date);
  }

  const dayMap = computeDaySummaryMap(db, startDate, endDate, dailyLimit, todayStr);

  const rows: MonthlyTaskRow[] = habits.map((h) => {
    const doneSet = doneByHabit.get(h.id) || new Set<string>();
    const cells: MonthlyTaskRow['cells'] = [];
    let doneCount = 0;
    let trackableDays = 0;

    for (let day = 1; day <= daysInMonth; day++) {
      const dateStr = `${normalizedMonth}-${pad2(day)}`;
      const isFuture = dateStr > todayStr;
      const completed = doneSet.has(dateStr);
      if (!isFuture) {
        trackableDays++;
        if (completed) doneCount++;
      }
      cells.push({ day, date: dateStr, completed, isFuture });
    }

    // Current streak up to today
    let streakDays = 0;
    let cursor = doneSet.has(todayStr) ? todayStr : addDays(todayStr, -1);
    while (doneSet.has(cursor)) {
      streakDays++;
      cursor = addDays(cursor, -1);
    }

    const ratePct = trackableDays > 0 ? Math.round((doneCount / trackableDays) * 100) : 0;

    return {
      habitId: h.id,
      name: h.name,
      streakDays,
      doneCount,
      trackableDays,
      ratePct,
      cells,
    };
  });

  const dailyTotals: MonthlyTaskMatrix['dailyTotals'] = [];
  for (let day = 1; day <= daysInMonth; day++) {
    const dateStr = `${normalizedMonth}-${pad2(day)}`;
    const isFuture = dateStr > todayStr;
    const habitTotal = rows.length;
    const habitDone = rows.reduce((acc, r) => acc + (r.cells[day - 1]?.completed ? 1 : 0), 0);
    const habitPct = habitTotal > 0 ? Math.round((habitDone / habitTotal) * 100) : 0;
    const daySum = dayMap.get(dateStr);
    dailyTotals.push({
      day,
      date: dateStr,
      habitDone,
      habitTotal,
      habitPct,
      taskPct: daySum ? daySum.taskCompletionPct : 0,
      verdict: daySum ? daySum.status : 'NODATA',
      isFuture,
    });
  }

  return {
    month: normalizedMonth,
    daysInMonth,
    rows,
    dailyTotals,
  };
}

export function getSavingsAndDreamsSummary(db: SqliteDatabase): SavingsAndDreamsSummary {
  const todayStr = fmtDate(new Date());
  const start30 = addDays(todayStr, -29);
  const start180 = addDays(todayStr, -179);

  const ops = db
    .prepare(
      `SELECT so.*, d.title as dream_title
       FROM savings_operations so
       LEFT JOIN dreams d ON d.id = so.dream_id
       WHERE so.deleted_at IS NULL
       ORDER BY so.date DESC, so.id DESC
       LIMIT 100`
    )
    .all() as SavingsOperation[];

  const sums = db
    .prepare(
      `SELECT
         SUM(CASE WHEN type = 'DEPOSIT' THEN amount ELSE 0 END) as deposited,
         SUM(CASE WHEN type = 'WITHDRAW' THEN amount ELSE 0 END) as withdrawn
       FROM savings_operations
       WHERE deleted_at IS NULL`
    )
    .get() as { deposited: number | null; withdrawn: number | null };

  const totalDeposited = round2(sums.deposited || 0);
  const totalWithdrawn = round2(sums.withdrawn || 0);
  const savingsTotal = round2(Math.max(0, totalDeposited - totalWithdrawn));

  const recentNet = db
    .prepare(
      `SELECT
         SUM(CASE WHEN type = 'DEPOSIT' THEN amount ELSE -amount END) as net
       FROM savings_operations
       WHERE date >= ? AND deleted_at IS NULL`
    )
    .get(start180) as { net: number | null };

  const avgMonthlySavings = round2(Math.max(0, (recentNet.net || 0) / 6));

  const wasteRow = db
    .prepare(
      `SELECT SUM(amount) as waste
       FROM transactions
       WHERE type = 'EXPENSE' AND necessity = 'WASTE' AND date >= ? AND date <= ? AND deleted_at IS NULL`
    )
    .get(start30, todayStr) as { waste: number | null };
  const wasteLast30d = round2(wasteRow.waste || 0);

  const dreams = db
    .prepare('SELECT * FROM dreams WHERE deleted_at IS NULL ORDER BY achieved ASC, is_primary DESC, id ASC')
    .all() as Dream[];

  const primaryDream =
    dreams.find((d) => d.is_primary === 1 && d.achieved === 0) ||
    dreams.find((d) => d.achieved === 0) ||
    dreams[0] ||
    null;

  const primaryTarget = primaryDream ? Math.max(1, primaryDream.target_amount) : 1;
  const primaryProgressPct = primaryDream
    ? Math.min(100, Number(((savingsTotal / primaryTarget) * 100).toFixed(1)))
    : 0;
  const primaryRemainingAmount = primaryDream
    ? round2(Math.max(0, primaryDream.target_amount - savingsTotal))
    : 0;

  const estimatedMonthsLeft =
    primaryDream && primaryRemainingAmount > 0 && avgMonthlySavings > 0
      ? Math.ceil(primaryRemainingAmount / avgMonthlySavings)
      : primaryRemainingAmount === 0 && primaryDream
      ? 0
      : null;

  const dailySaveRate = avgMonthlySavings > 0 ? avgMonthlySavings / 30 : 0;
  const wasteDelayDays =
    dailySaveRate > 0 && wasteLast30d > 0 ? Math.round(wasteLast30d / dailySaveRate) : 0;

  return {
    savingsTotal,
    totalDeposited,
    totalWithdrawn,
    avgMonthlySavings,
    wasteLast30d,
    dreams,
    primaryDream,
    primaryProgressPct,
    primaryRemainingAmount,
    estimatedMonthsLeft,
    wasteDelayDays,
    operations: ops,
  };
}

export function getVulnerabilityMatrix(db: SqliteDatabase): VulnerabilityMatrix {
  const grid: number[][] = Array.from({ length: 7 }, () => Array(24).fill(0));
  const rows = db
    .prepare(
      'SELECT day_of_week, hour_of_day, time_of_day, trigger FROM relapses WHERE deleted_at IS NULL AND habit_id IN (SELECT id FROM habits WHERE deleted_at IS NULL)'
    )
    .all() as Array<{
    day_of_week: number;
    hour_of_day: number;
    time_of_day: TimeOfDay;
    trigger: RelapseTrigger;
  }>;

  const triggerCounts = new Map<RelapseTrigger, number>();
  const todCounts = new Map<TimeOfDay, number>();
  const hourBuckets = Array(24).fill(0);

  let maxCount = 0;
  for (const r of rows) {
    const dow = Math.max(0, Math.min(6, Number(r.day_of_week)));
    const hr = Math.max(0, Math.min(23, Number(r.hour_of_day)));
    grid[dow][hr] += 1;
    hourBuckets[hr] += 1;
    if (grid[dow][hr] > maxCount) maxCount = grid[dow][hr];

    triggerCounts.set(r.trigger, (triggerCounts.get(r.trigger) || 0) + 1);
    todCounts.set(r.time_of_day, (todCounts.get(r.time_of_day) || 0) + 1);
  }

  const totalRelapses = rows.length;
  let peakHour = 22;
  let peakVal = -1;
  for (let h = 0; h < 24; h++) {
    if (hourBuckets[h] > peakVal) {
      peakVal = hourBuckets[h];
      peakHour = h;
    }
  }
  const peakWindow =
    totalRelapses > 0
      ? `${pad2(peakHour)}:00 – ${pad2((peakHour + 2) % 24)}:00`
      : 'NO DATA';

  const allTriggers: RelapseTrigger[] = [
    'Стресс',
    'Усталость',
    'Скука',
    'Окружение',
    'Позднее время',
  ];
  const topTriggers = allTriggers
    .map((trigger) => {
      const count = triggerCounts.get(trigger) || 0;
      return {
        trigger,
        count,
        pct: totalRelapses > 0 ? Math.round((count / totalRelapses) * 100) : 0,
      };
    })
    .sort((a, b) => b.count - a.count);

  const tods: TimeOfDay[] = ['Утро', 'День', 'Вечер', 'Ночь'];
  const timeOfDayBreakdown = tods.map((label) => {
    const count = todCounts.get(label) || 0;
    return {
      label,
      count,
      pct: totalRelapses > 0 ? Math.round((count / totalRelapses) * 100) : 0,
    };
  });

  return {
    grid,
    maxCount,
    totalRelapses,
    peakWindow,
    topTriggers,
    timeOfDayBreakdown,
  };
}

export function getFinanceSummary(db: SqliteDatabase, rangeDays = 90): FinanceSummary {
  const startingBalance = getNumericSetting(db, 'starting_balance', 0);
  const dailyLimit = getNumericSetting(db, 'daily_spend_limit', 85);
  const now = new Date();
  const todayStr = fmtDate(now);
  const monthStart = `${now.getFullYear()}-${pad2(now.getMonth() + 1)}-01`;
  const burnStart = addDays(todayStr, -29);
  const seriesStart = addDays(todayStr, -(rangeDays - 1));

  const totals = db
    .prepare(
      `SELECT
         SUM(CASE WHEN type = 'INCOME' THEN amount ELSE 0 END) as total_inc,
         SUM(CASE WHEN type = 'EXPENSE' THEN amount ELSE 0 END) as total_exp
       FROM transactions
       WHERE deleted_at IS NULL`
    )
    .get() as { total_inc: number | null; total_exp: number | null };

  const balance = startingBalance + (totals.total_inc || 0) - (totals.total_exp || 0);

  const todayRow = db
    .prepare(
      `SELECT
         SUM(CASE WHEN type = 'EXPENSE' AND necessity != 'INVESTMENT' THEN amount ELSE 0 END) as exp,
         SUM(CASE WHEN type = 'EXPENSE' AND necessity = 'WASTE' THEN amount ELSE 0 END) as waste,
         SUM(CASE WHEN type = 'INCOME' THEN amount ELSE 0 END) as inc
       FROM transactions WHERE date = ? AND deleted_at IS NULL`
    )
    .get(todayStr) as { exp: number | null; waste: number | null; inc: number | null };

  const burnRow = db
    .prepare(
      `SELECT SUM(amount) as exp
       FROM transactions
       WHERE type = 'EXPENSE' AND necessity != 'INVESTMENT' AND date >= ? AND date <= ? AND deleted_at IS NULL`
    )
    .get(burnStart, todayStr) as { exp: number | null };

  const monthRow = db
    .prepare(
      `SELECT
         SUM(CASE WHEN type = 'INCOME' THEN amount ELSE 0 END) as inc,
         SUM(CASE WHEN type = 'EXPENSE' AND necessity != 'INVESTMENT' THEN amount ELSE 0 END) as exp,
         SUM(CASE WHEN type = 'EXPENSE' AND necessity = 'WASTE' THEN amount ELSE 0 END) as waste
       FROM transactions WHERE date >= ? AND date <= ? AND deleted_at IS NULL`
    )
    .get(monthStart, todayStr) as { inc: number | null; exp: number | null; waste: number | null };

  const monthIncome = monthRow.inc || 0;
  const monthExpense = monthRow.exp || 0;
  const monthWaste = monthRow.waste || 0;
  const savingsRateMonth =
    monthIncome > 0 ? Math.round(((monthIncome - monthExpense) / monthIncome) * 100) : 0;

  // Balance right before seriesStart
  const priorRow = db
    .prepare(
      `SELECT
         SUM(CASE WHEN type = 'INCOME' THEN amount ELSE -amount END) as net
       FROM transactions WHERE date < ? AND deleted_at IS NULL`
    )
    .get(seriesStart) as { net: number | null };

  let runningBalance = startingBalance + (priorRow.net || 0);
  const dailyNets = db
    .prepare(
      `SELECT date,
              SUM(CASE WHEN type = 'INCOME' THEN amount ELSE -amount END) as net
       FROM transactions
       WHERE date >= ? AND date <= ? AND deleted_at IS NULL
       GROUP BY date`
    )
    .all(seriesStart, todayStr) as Array<{ date: string; net: number }>;

  const netMap = new Map(dailyNets.map((r) => [r.date, r.net]));
  const capitalSeries: { date: string; balance: number; dailyNet: number }[] = [];

  let cur = seriesStart;
  while (cur <= todayStr) {
    const net = netMap.get(cur) || 0;
    runningBalance += net;
    capitalSeries.push({
      date: cur,
      balance: round2(runningBalance),
      dailyNet: round2(net),
    });
    cur = addDays(cur, 1);
  }

  const catStart = addDays(todayStr, -29);
  const catRows = db
    .prepare(
      `SELECT category,
              SUM(amount) as total,
              SUM(CASE WHEN necessity = 'WASTE' THEN amount ELSE 0 END) as waste,
              SUM(CASE WHEN necessity = 'ESSENTIAL' THEN amount ELSE 0 END) as essential,
              SUM(CASE WHEN necessity = 'INVESTMENT' THEN amount ELSE 0 END) as investment
       FROM transactions
       WHERE type = 'EXPENSE' AND date >= ? AND date <= ? AND deleted_at IS NULL
       GROUP BY category
       ORDER BY total DESC`
    )
    .all(catStart, todayStr) as Array<{
    category: string;
    total: number;
    waste: number;
    essential: number;
    investment: number;
  }>;

  return {
    balance: round2(balance),
    todayExpense: round2(todayRow.exp || 0),
    todayWaste: round2(todayRow.waste || 0),
    todayIncome: round2(todayRow.inc || 0),
    dailyLimit,
    burnRate30d: round2((burnRow.exp || 0) / 30),
    savingsRateMonth,
    monthIncome: round2(monthIncome),
    monthExpense: round2(monthExpense),
    monthWaste: round2(monthWaste),
    capitalSeries,
    categoryBreakdown: catRows,
  };
}

function getPeriodBounds(period: PeriodType, anchorDate: string): {
  startDate: string;
  endDate: string;
  prevStartDate: string;
  prevEndDate: string;
  label: string;
} {
  const d = parseDate(anchorDate);
  if (period === 'DAY') {
    const prev = addDays(anchorDate, -1);
    return {
      startDate: anchorDate,
      endDate: anchorDate,
      prevStartDate: prev,
      prevEndDate: prev,
      label: anchorDate,
    };
  }

  if (period === 'WEEK') {
    const monDow = (d.getDay() + 6) % 7;
    const start = addDays(anchorDate, -monDow);
    const end = addDays(start, 6);
    const prevStart = addDays(start, -7);
    const prevEnd = addDays(start, -1);
    return {
      startDate: start,
      endDate: end,
      prevStartDate: prevStart,
      prevEndDate: prevEnd,
      label: `${start} — ${end}`,
    };
  }

  if (period === 'MONTH') {
    const y = d.getFullYear();
    const m = d.getMonth();
    const start = fmtDate(new Date(y, m, 1));
    const end = fmtDate(new Date(y, m + 1, 0));
    const prevStart = fmtDate(new Date(y, m - 1, 1));
    const prevEnd = fmtDate(new Date(y, m, 0));
    return {
      startDate: start,
      endDate: end,
      prevStartDate: prevStart,
      prevEndDate: prevEnd,
      label: `${y}-${pad2(m + 1)}`,
    };
  }

  const y = d.getFullYear();
  return {
    startDate: `${y}-01-01`,
    endDate: `${y}-12-31`,
    prevStartDate: `${y - 1}-01-01`,
    prevEndDate: `${y - 1}-12-31`,
    label: `${y}`,
  };
}

export function getPeriodReport(
  db: SqliteDatabase,
  period: PeriodType,
  anchorDate: string
): PeriodReport {
  const dailyLimit = getNumericSetting(db, 'daily_spend_limit', 85);
  const startingBalance = getNumericSetting(db, 'starting_balance', 0);
  const todayStr = fmtDate(new Date());
  const bounds = getPeriodBounds(period, anchorDate);

  const clampedEnd = bounds.endDate > todayStr ? todayStr : bounds.endDate;
  const dayMap = computeDaySummaryMap(
    db,
    bounds.startDate,
    bounds.endDate,
    dailyLimit,
    todayStr
  );
  const prevMap = computeDaySummaryMap(
    db,
    bounds.prevStartDate,
    bounds.prevEndDate,
    dailyLimit,
    todayStr
  );

  let totalTasks = 0;
  let doneTasks = 0;
  let failedTasks = 0;
  let posDone = 0;
  let posTotal = 0;
  let relapseCount = 0;
  let totalIncome = 0;
  let totalExpense = 0;
  let wasteExpense = 0;
  let trackedDays = 0;
  let underLimitDays = 0;

  for (const s of dayMap.values()) {
    totalTasks += s.totalTasks;
    doneTasks += s.doneTasks;
    failedTasks += s.failedTasks;
    posDone += s.positiveDone;
    posTotal += s.positiveTotal;
    relapseCount += s.relapseCount;
    totalIncome += s.totalIncome;
    totalExpense += s.totalExpense;
    wasteExpense += s.wasteExpense;
    if (s.status !== 'NODATA') {
      trackedDays++;
      if (s.totalExpense <= dailyLimit) underLimitDays++;
    }
  }

  let prevTasks = 0;
  let prevDone = 0;
  let prevExp = 0;
  for (const s of prevMap.values()) {
    prevTasks += s.totalTasks;
    prevDone += s.doneTasks;
    prevExp += s.totalExpense;
  }

  const taskEfficiencyPct = totalTasks > 0 ? Math.round((doneTasks / totalTasks) * 100) : 0;
  const prevEffPct = prevTasks > 0 ? (prevDone / prevTasks) * 100 : null;
  const efficiencyDeltaPct =
    prevEffPct !== null && totalTasks > 0 ? Number((taskEfficiencyPct - prevEffPct).toFixed(1)) : null;

  const spendDeltaPct =
    prevExp > 0 ? Number((((totalExpense - prevExp) / prevExp) * 100).toFixed(1)) : null;

  const habitConsistencyPct = posTotal > 0 ? Math.round((posDone / posTotal) * 100) : 0;
  const budgetAdherencePct = trackedDays > 0 ? Math.round((underLimitDays / trackedDays) * 100) : 100;
  const savingsRatePct =
    totalIncome > 0 ? Math.round(((totalIncome - totalExpense) / totalIncome) * 100) : 0;

  const disciplineIndex =
    trackedDays > 0
      ? Math.max(
          0,
          Math.min(
            100,
            Math.round(
              taskEfficiencyPct * 0.45 +
                habitConsistencyPct * 0.30 +
                budgetAdherencePct * 0.25 -
                Math.min(25, relapseCount * 4)
            )
          )
        )
      : 0;

  // Main Time Leak
  const timeLeakRow = db
    .prepare(
      `SELECT (start_time || ' · ' || category) as label, COUNT(*) as cnt
       FROM tasks
       WHERE date >= ? AND date <= ? AND status = 'FAILED' AND deleted_at IS NULL
       GROUP BY start_time, category
       ORDER BY cnt DESC
       LIMIT 1`
    )
    .get(bounds.startDate, bounds.endDate) as { label: string; cnt: number } | undefined;

  // Main Money Leak (prioritize WASTE)
  const moneyLeakRow = db
    .prepare(
      `SELECT category, SUM(amount) as amt
       FROM transactions
       WHERE date >= ? AND date <= ? AND type = 'EXPENSE' AND necessity = 'WASTE' AND deleted_at IS NULL
       GROUP BY category
       ORDER BY amt DESC
       LIMIT 1`
    )
    .get(bounds.startDate, bounds.endDate) as { category: string; amt: number } | undefined;

  const fallbackMoneyRow =
    moneyLeakRow ||
    (db
      .prepare(
        `SELECT category, SUM(amount) as amt
         FROM transactions
         WHERE date >= ? AND date <= ? AND type = 'EXPENSE' AND deleted_at IS NULL
         GROUP BY category
         ORDER BY amt DESC
         LIMIT 1`
      )
      .get(bounds.startDate, bounds.endDate) as { category: string; amt: number } | undefined);

  // Daily / Monthly bars
  const dailyBars: PeriodReport['dailyBars'] = [];
  if (period === 'YEAR') {
    const y = parseDate(anchorDate).getFullYear();
    const monthNames = ['Янв', 'Фев', 'Мар', 'Апр', 'Май', 'Июн', 'Июл', 'Авг', 'Сен', 'Окт', 'Ноя', 'Дек'];
    for (let m = 0; m < 12; m++) {
      const mPrefix = `${y}-${pad2(m + 1)}`;
      let mt = 0, md = 0, mpd = 0, mpt = 0, mexp = 0, mw = 0, mrel = 0, mIdeal = 0, mFailed = 0;
      for (const [dt, s] of dayMap.entries()) {
        if (!dt.startsWith(mPrefix)) continue;
        mt += s.totalTasks;
        md += s.doneTasks;
        mpd += s.positiveDone;
        mpt += s.positiveTotal;
        mexp += s.totalExpense;
        mw += s.wasteExpense;
        mrel += s.relapseCount;
        if (s.status === 'IDEAL') mIdeal++;
        if (s.status === 'FAILED') mFailed++;
      }
      dailyBars.push({
        date: `${mPrefix}-01`,
        shortLabel: monthNames[m],
        taskPct: mt > 0 ? Math.round((md / mt) * 100) : 0,
        habitPct: mpt > 0 ? Math.round((mpd / mpt) * 100) : 0,
        expense: round2(mexp),
        waste: round2(mw),
        relapses: mrel,
        status: mIdeal + mFailed === 0 ? 'NODATA' : mIdeal >= mFailed ? 'IDEAL' : 'FAILED',
      });
    }
  } else {
    const shortDow = ['ВС', 'ПН', 'ВТ', 'СР', 'ЧТ', 'ПТ', 'СБ'];
    for (const [dt, s] of dayMap.entries()) {
      const dObj = parseDate(dt);
      dailyBars.push({
        date: dt,
        shortLabel: period === 'WEEK' ? `${shortDow[dObj.getDay()]} ${dt.slice(8)}` : dt.slice(8),
        taskPct: s.taskCompletionPct,
        habitPct: s.positiveTotal > 0 ? Math.round((s.positiveDone / s.positiveTotal) * 100) : 0,
        expense: round2(s.totalExpense),
        waste: round2(s.wasteExpense),
        relapses: s.relapseCount,
        status: s.status,
      });
    }
  }

  // Capital trend across period
  const priorNetRow = db
    .prepare(
      `SELECT SUM(CASE WHEN type = 'INCOME' THEN amount ELSE -amount END) as net
       FROM transactions WHERE date < ? AND deleted_at IS NULL`
    )
    .get(bounds.startDate) as { net: number | null };

  let runBal = startingBalance + (priorNetRow.net || 0);
  const capitalTrend: { date: string; balance: number }[] = [];
  for (const [dt, s] of dayMap.entries()) {
    if (dt > todayStr) break;
    runBal += s.totalIncome - s.totalExpense - (s.investmentExpense || 0);
    capitalTrend.push({ date: dt, balance: round2(runBal) });
  }

  // Relapse trend (monthly for YEAR, weekly buckets for MONTH, daily for DAY/WEEK)
  const relapseTrend: { label: string; count: number }[] = [];
  if (period === 'YEAR') {
    for (const bar of dailyBars) {
      relapseTrend.push({ label: bar.shortLabel, count: bar.relapses });
    }
  } else if (period === 'MONTH') {
    const entries = Array.from(dayMap.entries()).filter(([dt]) => dt <= clampedEnd);
    for (let i = 0; i < entries.length; i += 7) {
      const slice = entries.slice(i, i + 7);
      const sum = slice.reduce((acc, [, s]) => acc + s.relapseCount, 0);
      relapseTrend.push({ label: `Н${Math.floor(i / 7) + 1}`, count: sum });
    }
  } else {
    for (const bar of dailyBars) {
      relapseTrend.push({ label: bar.shortLabel, count: bar.relapses });
    }
  }

  const tasksInPeriod =
    period === 'DAY'
      ? (db
          .prepare('SELECT * FROM tasks WHERE date = ? AND deleted_at IS NULL ORDER BY start_time ASC')
          .all(anchorDate) as Task[])
      : [];

  return {
    period,
    startDate: bounds.startDate,
    endDate: bounds.endDate,
    label: bounds.label,
    disciplineIndex,
    taskEfficiencyPct,
    totalTasks,
    doneTasks,
    failedTasks,
    habitConsistencyPct,
    relapseCount,
    totalIncome: round2(totalIncome),
    totalExpense: round2(totalExpense),
    wasteExpense: round2(wasteExpense),
    dailyLimit,
    savingsRatePct,
    efficiencyDeltaPct,
    spendDeltaPct,
    mainTimeLeak: timeLeakRow ? { label: timeLeakRow.label, count: timeLeakRow.cnt } : null,
    mainMoneyLeak: fallbackMoneyRow
      ? { category: fallbackMoneyRow.category, amount: round2(fallbackMoneyRow.amt) }
      : null,
    dailyBars,
    capitalTrend,
    relapseTrend,
    tasksInPeriod,
  };
}

export function buildBehavioralSnapshot(db: SqliteDatabase): BehavioralFactsSnapshot {
  const now = new Date();
  const todayStr = fmtDate(now);
  const start30 = addDays(todayStr, -29);
  const dailyLimit = getNumericSetting(db, 'daily_spend_limit', 85);

  const taskTotals = db
    .prepare(
      `SELECT COUNT(*) as total,
              SUM(CASE WHEN status = 'DONE' THEN 1 ELSE 0 END) as done,
              SUM(CASE WHEN status = 'FAILED' THEN 1 ELSE 0 END) as failed
       FROM tasks WHERE date >= ? AND date <= ? AND deleted_at IS NULL`
    )
    .get(start30, todayStr) as { total: number; done: number; failed: number };

  // Check morning slot correlation (slots starting 07:00 - 09:30)
  const dayMorningRows = db
    .prepare(
      `SELECT date,
              MAX(CASE WHEN start_time >= '07:00' AND start_time <= '09:30' AND status = 'FAILED' THEN 1 ELSE 0 END) as morning_failed,
              MAX(CASE WHEN start_time >= '07:00' AND start_time <= '09:30' THEN 1 ELSE 0 END) as has_morning
       FROM tasks
       WHERE date >= ? AND date <= ? AND deleted_at IS NULL
       GROUP BY date`
    )
    .all(addDays(todayStr, -180), todayStr) as Array<{
    date: string;
    morning_failed: number;
    has_morning: number;
  }>;

  const relapseDates = new Set(
    (
      db
        .prepare(
          'SELECT DISTINCT date FROM relapses WHERE date >= ? AND date <= ? AND deleted_at IS NULL AND habit_id IN (SELECT id FROM habits WHERE deleted_at IS NULL)'
        )
        .all(addDays(todayStr, -180), todayStr) as Array<{ date: string }>
    ).map((r) => r.date)
  );

  const wasteByDate = new Map(
    (
      db
        .prepare(
          `SELECT date, SUM(amount) as waste
           FROM transactions
           WHERE type = 'EXPENSE' AND necessity = 'WASTE' AND date >= ? AND date <= ? AND deleted_at IS NULL
           GROUP BY date`
        )
        .all(addDays(todayStr, -180), todayStr) as Array<{ date: string; waste: number }>
    ).map((r) => [r.date, r.waste])
  );

  let mFailDays = 0,
    mDoneDays = 0,
    relOnMFail = 0,
    relOnMDone = 0,
    wasteOnMFail = 0,
    wasteOnMDone = 0;

  for (const row of dayMorningRows) {
    if (!row.has_morning) continue;
    const w = wasteByDate.get(row.date) || 0;
    const hasRel = relapseDates.has(row.date);
    if (row.morning_failed) {
      mFailDays++;
      if (hasRel) relOnMFail++;
      wasteOnMFail += w;
    } else {
      mDoneDays++;
      if (hasRel) relOnMDone++;
      wasteOnMDone += w;
    }
  }

  const relapseCount30 = (
    db
      .prepare(
        'SELECT COUNT(*) as cnt FROM relapses WHERE date >= ? AND date <= ? AND deleted_at IS NULL AND habit_id IN (SELECT id FROM habits WHERE deleted_at IS NULL)'
      )
      .get(start30, todayStr) as { cnt: number }
  ).cnt;

  const tx30 = db
    .prepare(
      `SELECT
         SUM(CASE WHEN type = 'EXPENSE' AND necessity != 'INVESTMENT' THEN amount ELSE 0 END) as exp,
         SUM(CASE WHEN type = 'EXPENSE' AND necessity = 'WASTE' THEN amount ELSE 0 END) as waste,
         SUM(CASE WHEN type = 'INCOME' THEN amount ELSE 0 END) as inc
       FROM transactions WHERE date >= ? AND date <= ? AND deleted_at IS NULL`
    )
    .get(start30, todayStr) as { exp: number | null; waste: number | null; inc: number | null };

  const overLimitDays = (
    db
      .prepare(
        `SELECT COUNT(*) as cnt FROM (
           SELECT date, SUM(amount) as day_exp
           FROM transactions
           WHERE type = 'EXPENSE' AND necessity != 'INVESTMENT' AND date >= ? AND date <= ? AND deleted_at IS NULL
           GROUP BY date
           HAVING day_exp > ?
         )`
      )
      .get(start30, todayStr, dailyLimit) as { cnt: number }
  ).cnt;

  const topTrigRow = db
    .prepare(
      `SELECT trigger, COUNT(*) as cnt
       FROM relapses
       WHERE deleted_at IS NULL AND habit_id IN (SELECT id FROM habits WHERE deleted_at IS NULL)
       GROUP BY trigger
       ORDER BY cnt DESC LIMIT 1`
    )
    .get() as { trigger: string; cnt: number } | undefined;

  const peakHrRow = db
    .prepare(
      `SELECT hour_of_day, COUNT(*) as cnt
       FROM relapses
       WHERE deleted_at IS NULL AND habit_id IN (SELECT id FROM habits WHERE deleted_at IS NULL)
       GROUP BY hour_of_day
       ORDER BY cnt DESC LIMIT 1`
    )
    .get() as { hour_of_day: number; cnt: number } | undefined;

  const failCatRow = db
    .prepare(
      `SELECT category, COUNT(*) as cnt
       FROM tasks WHERE status = 'FAILED' AND date >= ? AND deleted_at IS NULL
       GROUP BY category ORDER BY cnt DESC LIMIT 1`
    )
    .get(start30) as { category: string; cnt: number } | undefined;

  const failSlotRow = db
    .prepare(
      `SELECT start_time, COUNT(*) as cnt
       FROM tasks WHERE status = 'FAILED' AND date >= ? AND deleted_at IS NULL
       GROUP BY start_time ORDER BY cnt DESC LIMIT 1`
    )
    .get(start30) as { start_time: string; cnt: number } | undefined;

  const recentFailedTasks = db
    .prepare(
      `SELECT date, start_time, title, category
       FROM tasks WHERE status = 'FAILED' AND deleted_at IS NULL
       ORDER BY date DESC, start_time DESC LIMIT 12`
    )
    .all() as Array<{ date: string; start_time: string; title: string; category: string }>;

  const recentRelapses = db
    .prepare(
      `SELECT r.date, r.time_of_day, r.trigger, h.name as habit_name
       FROM relapses r
       JOIN habits h ON h.id = r.habit_id
       WHERE r.deleted_at IS NULL AND h.deleted_at IS NULL
       ORDER BY r.occurred_at DESC LIMIT 12`
    )
    .all() as Array<{ date: string; time_of_day: string; trigger: string; habit_name: string }>;

  const recentWasteTransactions = db
    .prepare(
      `SELECT date, amount, category, description
       FROM transactions
       WHERE necessity = 'WASTE' AND deleted_at IS NULL
       ORDER BY date DESC, id DESC LIMIT 12`
    )
    .all() as Array<{ date: string; amount: number; category: string; description: string }>;

  const habits = db
    .prepare('SELECT id, name, type, clean_since FROM habits WHERE active = 1 AND deleted_at IS NULL')
    .all() as Array<{ id: number; name: string; type: 'POSITIVE' | 'NEGATIVE'; clean_since: string | null }>;

  const habitStates = habits.map((h) => {
    if (h.type === 'NEGATIVE') {
      const cleanDays = h.clean_since
        ? Math.max(0, Math.floor((now.getTime() - new Date(h.clean_since).getTime()) / 86400000))
        : 0;
      const rel30 = (
        db
          .prepare('SELECT COUNT(*) as cnt FROM relapses WHERE habit_id = ? AND date >= ? AND deleted_at IS NULL')
          .get(h.id, start30) as { cnt: number }
      ).cnt;
      return { name: h.name, type: h.type, streakOrCleanDays: cleanDays, rate30d: Math.max(0, 100 - rel30 * 10) };
    }
    const done30 = (
      db
        .prepare('SELECT COUNT(*) as cnt FROM habit_logs WHERE habit_id = ? AND date >= ? AND completed = 1 AND deleted_at IS NULL')
        .get(h.id, start30) as { cnt: number }
    ).cnt;
    return { name: h.name, type: h.type, streakOrCleanDays: done30, rate30d: Math.round((done30 / 30) * 100) };
  });

  const morningFailRate =
    mFailDays + mDoneDays > 0 ? Math.round((mFailDays / (mFailDays + mDoneDays)) * 100) : 0;

  const checkinRows = db
    .prepare(
      `SELECT id, date, mood, energy, focus_clarity, sleep_quality, factors_json, note, updated_at, created_at
       FROM daily_checkins
       WHERE date >= ? AND date <= ? AND deleted_at IS NULL
       ORDER BY date DESC`
    )
    .all(start30, todayStr) as Array<any>;

  const checkinsCount = checkinRows.length;
  const avgMood =
    checkinsCount > 0
      ? round2(checkinRows.reduce((s, r) => s + Number(r.mood || 3), 0) / checkinsCount)
      : 0;
  const avgEnergy =
    checkinsCount > 0
      ? round2(checkinRows.reduce((s, r) => s + Number(r.energy || 3), 0) / checkinsCount)
      : 0;
  let latestCheckin: DailyCheckin | null = null;
  if (checkinRows[0]) {
    let f: string[] = [];
    try {
      const p = JSON.parse(checkinRows[0].factors_json || '[]');
      if (Array.isArray(p)) f = p.map(String);
    } catch {
      f = [];
    }
    latestCheckin = {
      id: Number(checkinRows[0].id),
      date: String(checkinRows[0].date),
      mood: Number(checkinRows[0].mood) || 3,
      energy: Number(checkinRows[0].energy) || 3,
      focus_clarity: String(checkinRows[0].focus_clarity || 'НОРМА'),
      sleep_quality: String(checkinRows[0].sleep_quality || 'НОРМА'),
      factors: f,
      note: String(checkinRows[0].note || ''),
      updated_at: String(checkinRows[0].updated_at || ''),
      created_at: String(checkinRows[0].created_at || ''),
    };
  }

  return {
    generatedAt: now.toISOString(),
    today: todayStr,
    stats30d: {
      totalTasks: taskTotals.total || 0,
      doneTasks: taskTotals.done || 0,
      failedTasks: taskTotals.failed || 0,
      taskRatePct:
        taskTotals.total > 0 ? Math.round((taskTotals.done / taskTotals.total) * 100) : 0,
      morningSlotFailRatePct: morningFailRate,
      relapseCount: relapseCount30,
      relapseRateWhenMorningFailedPct:
        mFailDays > 0 ? Math.round((relOnMFail / mFailDays) * 100) : 0,
      relapseRateWhenMorningDonePct:
        mDoneDays > 0 ? Math.round((relOnMDone / mDoneDays) * 100) : 0,
      wasteSpendOnFailedMorningAvg: mFailDays > 0 ? Math.round(wasteOnMFail / mFailDays) : 0,
      wasteSpendOnCleanMorningAvg: mDoneDays > 0 ? Math.round(wasteOnMDone / mDoneDays) : 0,
      totalSpend: Math.round(tx30.exp || 0),
      totalWaste: Math.round(tx30.waste || 0),
      totalIncome: Math.round(tx30.inc || 0),
      dailyLimit,
      overLimitDays,
      topTrigger: topTrigRow ? topTrigRow.trigger : 'Нет данных',
      peakRelapseHourRange: peakHrRow
        ? `${pad2(peakHrRow.hour_of_day)}:00–${pad2((peakHrRow.hour_of_day + 1) % 24)}:00`
        : 'Нет данных',
      mostFailedCategory: failCatRow ? failCatRow.category : 'Нет данных',
      mostFailedSlotHour: failSlotRow ? failSlotRow.start_time : 'Нет данных',
    },
    recentFailedTasks,
    recentRelapses,
    recentWasteTransactions,
    habitStates,
    wellnessStats30d: {
      checkinsCount,
      avgMood,
      avgEnergy,
      latestCheckin,
    },
  };
}

function parseHHMMToMin(hhmm: string): number {
  const [h, m] = hhmm.split(':').map(Number);
  return (h || 0) * 60 + (m || 0);
}

export function getScheduleWorkload(
  db: SqliteDatabase,
  mode: WorkloadMode,
  anchorDate: string
): ScheduleWorkload {
  const d = parseDate(anchorDate);
  let startDate = anchorDate;
  let endDate = anchorDate;
  let label = anchorDate;

  if (mode === 'WEEK') {
    const monDow = (d.getDay() + 6) % 7;
    startDate = addDays(anchorDate, -monDow);
    endDate = addDays(startDate, 6);
    label = `${startDate} — ${endDate}`;
  } else if (mode === 'MONTH') {
    const y = d.getFullYear();
    const m = d.getMonth();
    startDate = fmtDate(new Date(y, m, 1));
    endDate = fmtDate(new Date(y, m + 1, 0));
    const monthsFull = [
      'Январь', 'Февраль', 'Март', 'Апрель', 'Май', 'Июнь',
      'Июль', 'Август', 'Сентябрь', 'Октябрь', 'Ноябрь', 'Декабрь',
    ];
    label = `${monthsFull[m]} ${y}`;
  }

  const allTasks = db
    .prepare('SELECT * FROM tasks WHERE date >= ? AND date <= ? AND deleted_at IS NULL ORDER BY date ASC, start_time ASC')
    .all(startDate, endDate) as Task[];

  const tasksByDate = new Map<string, Task[]>();
  for (const t of allTasks) {
    if (!tasksByDate.has(t.date)) tasksByDate.set(t.date, []);
    tasksByDate.get(t.date)!.push(t);
  }

  const dowShort = ['ВС', 'ПН', 'ВТ', 'СР', 'ЧТ', 'ПТ', 'СБ'];
  const wakingHoursPerDay = 19; // 05:00 to 23:59

  const days: WorkloadDayItem[] = [];
  const catAgg = new Map<string, { plannedMin: number; doneMin: number }>();
  const hourAgg = Array.from({ length: 19 }, (_, idx) => ({
    hour: idx + 5,
    label: `${pad2(idx + 5)}:00`,
    occupiedCount: 0,
    doneCount: 0,
  }));

  let totalPlannedMin = 0;
  let totalDoneMin = 0;
  let totalFailedMin = 0;
  let peakBusyDay: { date: string; hours: number } | null = null;

  let cur = startDate;
  while (cur <= endDate) {
    const dayTasks = tasksByDate.get(cur) || [];
    let dPlannedMin = 0;
    let dDoneMin = 0;
    let dFailedMin = 0;
    let dPendingMin = 0;
    let dDoneTasks = 0;

    for (const t of dayTasks) {
      const sM = Math.max(5 * 60, parseHHMMToMin(t.start_time));
      const eM = Math.min(24 * 60, parseHHMMToMin(t.end_time));
      const dur = Math.max(0, eM - sM);
      dPlannedMin += dur;

      if (t.status === 'DONE') {
        dDoneMin += dur;
        dDoneTasks++;
      } else if (t.status === 'FAILED') {
        dFailedMin += dur;
      } else {
        dPendingMin += dur;
      }

      const prevCat = catAgg.get(t.category) || { plannedMin: 0, doneMin: 0 };
      prevCat.plannedMin += dur;
      if (t.status === 'DONE') prevCat.doneMin += dur;
      catAgg.set(t.category, prevCat);

      for (let hr = 5; hr <= 23; hr++) {
        const hStart = hr * 60;
        const hEnd = (hr + 1) * 60;
        if (sM < hEnd && eM > hStart) {
          hourAgg[hr - 5].occupiedCount++;
          if (t.status === 'DONE') hourAgg[hr - 5].doneCount++;
        }
      }
    }

    const plannedHours = round2(dPlannedMin / 60);
    const doneHours = round2(dDoneMin / 60);
    const failedHours = round2(dFailedMin / 60);
    const pendingHours = round2(dPendingMin / 60);
    const freeHours = round2(Math.max(0, wakingHoursPerDay - plannedHours));
    const efficiencyPct =
      dayTasks.length > 0 ? Math.round((dDoneTasks / dayTasks.length) * 100) : 0;

    const dObj = parseDate(cur);
    const dowLabel = dowShort[dObj.getDay()];
    const shortLabel = mode === 'WEEK' ? `${dowLabel} ${cur.slice(8)}` : cur.slice(8);

    days.push({
      date: cur,
      shortLabel,
      dowLabel,
      plannedHours,
      doneHours,
      failedHours,
      pendingHours,
      freeHours,
      tasksCount: dayTasks.length,
      efficiencyPct,
      tasks: dayTasks,
    });

    totalPlannedMin += dPlannedMin;
    totalDoneMin += dDoneMin;
    totalFailedMin += dFailedMin;

    if (plannedHours > 0 && (!peakBusyDay || plannedHours > peakBusyDay.hours)) {
      peakBusyDay = { date: cur, hours: plannedHours };
    }

    cur = addDays(cur, 1);
  }

  const numDays = Math.max(1, days.length);
  const totalPlannedHours = round2(totalPlannedMin / 60);
  const totalDoneHours = round2(totalDoneMin / 60);
  const totalFailedHours = round2(totalFailedMin / 60);
  const totalFreeHours = round2(Math.max(0, numDays * wakingHoursPerDay - totalPlannedHours));
  const avgDailyBusyHours = round2(totalPlannedHours / numDays);

  const categoryHours = Array.from(catAgg.entries())
    .map(([category, v]) => ({
      category,
      plannedHours: round2(v.plannedMin / 60),
      doneHours: round2(v.doneMin / 60),
      pct:
        totalPlannedMin > 0
          ? Math.round((v.plannedMin / totalPlannedMin) * 100)
          : 0,
    }))
    .sort((a, b) => b.plannedHours - a.plannedHours);

  const hourlyLoad = hourAgg.map((h) => ({
    hour: h.hour,
    label: h.label,
    occupiedCount: h.occupiedCount,
    doneRatePct:
      h.occupiedCount > 0 ? Math.round((h.doneCount / h.occupiedCount) * 100) : 0,
  }));

  return {
    mode,
    startDate,
    endDate,
    label,
    totalPlannedHours,
    totalDoneHours,
    totalFailedHours,
    totalFreeHours,
    avgDailyBusyHours,
    peakBusyDay,
    categoryHours,
    days,
    hourlyLoad,
  };
}
