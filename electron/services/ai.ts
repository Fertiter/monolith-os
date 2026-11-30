import { GoogleGenAI } from '@google/genai';
import type { SqliteDatabase } from '../db/seed';
import type {
  AiAudit,
  AppSettings,
  BehavioralFactsSnapshot,
  ScheduledSuggestion,
  Task,
} from '../types';
import { buildBehavioralSnapshot, fmtDate, getSavingsAndDreamsSummary } from './analytics';
import { newSyncId } from '../db/syncSchema';
import type { TelegramNativeHttpClient } from './telegramSync';

let aiNativeHttp: TelegramNativeHttpClient | null = null;
export function setAiNativeHttp(client: TelegramNativeHttpClient | null): void {
  aiNativeHttp = client;
}

async function fetchJsonHttp(
  url: string,
  init?: { method?: string; headers?: Record<string, string>; bodyObj?: any }
): Promise<{ ok: boolean; status: number; data: any; rawText: string }> {
  if (aiNativeHttp) {
    const res = await aiNativeHttp.request({
      url,
      method: init?.method || 'GET',
      headers: init?.headers,
      data: init?.bodyObj,
      responseType: 'json',
      connectTimeout: 15000,
      readTimeout: 45000,
    });
    const rawText = typeof res.data === 'string' ? res.data : JSON.stringify(res.data ?? {});
    let data = res.data;
    if (typeof res.data === 'string') {
      try {
        data = JSON.parse(res.data);
      } catch {
        data = null;
      }
    }
    return { ok: res.status >= 200 && res.status < 300, status: res.status, data, rawText };
  }

  const res = await fetch(url, {
    method: init?.method || 'GET',
    headers: init?.headers,
    body: init?.bodyObj ? JSON.stringify(init.bodyObj) : undefined,
    signal: AbortSignal.timeout(45000),
  });
  const rawText = await res.text();
  let data: any = null;
  try {
    data = JSON.parse(rawText);
  } catch {
    data = null;
  }
  return { ok: res.ok, status: res.status, data, rawText };
}

export const RUTHLESS_SYSTEM_PROMPT =
  'Ты — беспощадный поведенческий аналитик, финансовый аудитор и стратег личной эффективности. ' +
  'Твоя задача — сделать из пользователя его сильнейшую версию через сухую правду. ' +
  'Никакой жалости, мотивационной воды, комплиментов и эмодзи. ' +
  'Опирайся исключительно на цифры из базы данных (проваленные слоты, триггеры срывов, импульсивные траты). ' +
  'Вскрывай самообман, находи скрытые связи между ленью, эмоциями и тратами, и давай четкие алгоритмы исправления.';

function clamp100(n: any, fallback = 50): number {
  const v = Number(n);
  if (!Number.isFinite(v)) return fallback;
  return Math.max(0, Math.min(100, Math.round(v)));
}

function extractJsonObject(text: string): any {
  const trimmed = text.trim();
  try {
    return JSON.parse(trimmed);
  } catch {
    const start = trimmed.indexOf('{');
    const end = trimmed.lastIndexOf('}');
    if (start !== -1 && end > start) {
      return JSON.parse(trimmed.slice(start, end + 1));
    }
    throw new Error('AI returned non-JSON response');
  }
}

async function callLlm(
  settings: AppSettings,
  systemInstruction: string,
  userPrompt: string,
  jsonSchema?: Record<string, any>
): Promise<{ text: string; provider: string; model: string }> {
  const provider = settings.ai_provider || 'gemini';

  if (provider === 'gemini') {
    if (!settings.ai_api_key.trim()) {
      throw new Error('NO_API_KEY');
    }
    const model = settings.ai_model?.trim() || 'gemini-4-hydrogen';
    const ai = new GoogleGenAI({ apiKey: settings.ai_api_key.trim() });
    const interaction = await Promise.race([
      ai.interactions.create({
        model,
        system_instruction: systemInstruction,
        input: userPrompt,
        store: false,
        response_format: jsonSchema
          ? {
              type: 'text',
              mime_type: 'application/json',
              schema: jsonSchema,
            }
          : undefined,
      }),
      new Promise<never>((_resolve, reject) =>
        setTimeout(() => reject(new Error('Gemini API timeout (45s)')), 45000)
      ),
    ]);
    const out = interaction.output_text;
    if (!out) throw new Error('Gemini returned empty output_text');
    return { text: out, provider: 'gemini', model };
  }

  if (provider === 'openai') {
    if (!settings.ai_api_key.trim()) {
      throw new Error('NO_API_KEY');
    }
    const baseUrl = (settings.ai_base_url || 'https://api.openai.com/v1').replace(/\/+$/, '');
    const model = settings.ai_model?.trim() || 'gpt-4o-mini';
    const body: any = {
      model,
      messages: [
        { role: 'system', content: systemInstruction },
        {
          role: 'user',
          content: jsonSchema
            ? `${userPrompt}\n\nВерни строго валидный JSON по схеме:\n${JSON.stringify(jsonSchema)}`
            : userPrompt,
        },
      ],
      temperature: 0.2,
    };
    if (jsonSchema) {
      body.response_format = { type: 'json_object' };
    }

    const res = await fetchJsonHttp(`${baseUrl}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${settings.ai_api_key.trim()}`,
      },
      bodyObj: body,
    });
    if (!res.ok) {
      throw new Error(`OpenAI HTTP ${res.status}: ${res.rawText.slice(0, 240)}`);
    }
    const text = res.data?.choices?.[0]?.message?.content;
    if (!text) throw new Error('OpenAI-compatible endpoint returned empty content');
    return { text, provider: 'openai', model };
  }

  // Ollama local
  const baseUrl = (settings.ai_base_url || 'http://127.0.0.1:11434').replace(/\/+$/, '');
  const model = settings.ai_model?.trim() || 'qwen2.5:14b';
  const res = await fetchJsonHttp(`${baseUrl}/api/chat`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    bodyObj: {
      model,
      stream: false,
      format: jsonSchema ? 'json' : undefined,
      messages: [
        { role: 'system', content: systemInstruction },
        {
          role: 'user',
          content: jsonSchema
            ? `${userPrompt}\n\nОтветь строго JSON объектом без markdown:\n${JSON.stringify(jsonSchema)}`
            : userPrompt,
        },
      ],
    },
  });
  if (!res.ok) {
    throw new Error(`Ollama HTTP ${res.status}: ${res.rawText.slice(0, 240)}`);
  }
  const text = res.data?.message?.content;
  if (!text) throw new Error('Ollama returned empty message content');
  return { text, provider: 'ollama', model };
}

export async function testAiConnection(
  settings: AppSettings
): Promise<{ ok: boolean; message: string; models?: string[] }> {
  try {
    if (settings.ai_provider === 'ollama') {
      const baseUrl = (settings.ai_base_url || 'http://127.0.0.1:11434').replace(/\/+$/, '');
      const res = await fetchJsonHttp(`${baseUrl}/api/tags`);
      if (!res.ok) {
        return { ok: false, message: `Ollama недоступна: HTTP ${res.status}` };
      }
      const data = (res.data || {}) as { models?: Array<{ name: string }> };
      const models = (data.models || []).map((m) => m.name);
      return {
        ok: true,
        message: models.length
          ? `Ollama онлайн. Доступно моделей: ${models.length}`
          : 'Ollama онлайн, но модели не загружены (ollama pull).',
        models,
      };
    }

    if (!settings.ai_api_key.trim()) {
      return { ok: false, message: 'API ключ не указан.' };
    }

    const reply = await callLlm(
      settings,
      RUTHLESS_SYSTEM_PROMPT,
      'Ответь одним словом: READY.'
    );
    return {
      ok: true,
      message: `Подключено (${reply.provider} / ${reply.model}): ${reply.text.trim().slice(0, 40)}`,
    };
  } catch (err: any) {
    return {
      ok: false,
      message: err?.message || 'Ошибка подключения к ИИ-провайдеру',
    };
  }
}

function buildLocalDiagnosticAudit(
  snapshot: BehavioralFactsSnapshot,
  periodType: 'WEEK' | 'MONTH' | 'AD_HOC',
  currency: string
) {
  const s = snapshot.stats30d;
  const wasteShare = s.totalSpend > 0 ? Math.round((s.totalWaste / s.totalSpend) * 100) : 0;
  const ratioWaste =
    s.wasteSpendOnCleanMorningAvg > 0
      ? (s.wasteSpendOnFailedMorningAvg / s.wasteSpendOnCleanMorningAvg).toFixed(1)
      : s.wasteSpendOnFailedMorningAvg > 0
      ? '3.0'
      : '1.0';

  const stressResilience = clamp100(85 - s.relapseCount * 4 - Math.round(s.morningSlotFailRatePct * 0.4));
  const impulsivity = clamp100(15 + wasteShare * 1.2 + s.relapseCount * 3);
  const willpower = clamp100(Math.round(s.taskRatePct * 0.75 + (100 - s.morningSlotFailRatePct) * 0.25));
  const financialRationality = clamp100(100 - wasteShare * 1.4 - s.overLimitDays * 3);
  const consistency = clamp100(
    Math.round(
      s.taskRatePct * 0.6 +
        (snapshot.habitStates.reduce((a, b) => a + b.rate30d, 0) /
          Math.max(1, snapshot.habitStates.length)) *
          0.4
    )
  );

  const wellnessSummary =
    snapshot.wellnessStats30d && snapshot.wellnessStats30d.checkinsCount > 0
      ? ` Самочувствие (${snapshot.wellnessStats30d.checkinsCount} отм.): среднее настроение ${snapshot.wellnessStats30d.avgMood}/5, энергия ${snapshot.wellnessStats30d.avgEnergy}/5.`
      : '';

  const summary =
    `Локальный статистический аудит за 30 дней (добавьте API ключ в Настройках для внешнего ИИ). ` +
    `Выполнено ${s.doneTasks} из ${s.totalTasks} слотов (${s.taskRatePct}%), зафиксировано ${s.failedTasks} провалов и ${s.relapseCount} срывов. ` +
    `Суммарные расходы: ${s.totalSpend} ${currency}, из них мусорные (WASTE): ${s.totalWaste} ${currency} (${wasteShare}%), дней с превышением лимита: ${s.overLimitDays}.` +
    wellnessSummary;

  const correlations = [
    `В дни провала утреннего слота (07:00–09:30) вероятность срыва по негативной привычке составляет ${s.relapseRateWhenMorningFailedPct}% против ${s.relapseRateWhenMorningDonePct}% в дни утреннего выполнения.`,
    `Средние WASTE-траты при проваленном утре: ${s.wasteSpendOnFailedMorningAvg} ${currency}/день против ${s.wasteSpendOnCleanMorningAvg} ${currency}/день в чистые дни (выше в ${ratioWaste}x).`,
    `Главное окно уязвимости: ${s.peakRelapseHourRange}, доминирующий триггер: "${s.topTrigger}", самый проблемный слот расписания: ${s.mostFailedSlotHour} (${s.mostFailedCategory}).`,
  ];

  const correctionPlan = [
    `Закрыть утренний слот ${s.mostFailedSlotHour !== 'Нет данных' ? s.mostFailedSlotHour : '08:00'} в принудительном Lock-in режиме 7 дней подряд без переносов.`,
    `Установить жесткий отбой экрана за 30 минут до окна уязвимости (${s.peakRelapseHourRange}) для блокировки триггера "${s.topTrigger}".`,
    `Срезать категорию WASTE с ${s.totalWaste} ${currency} до < ${Math.round(s.totalWaste * 0.35)} ${currency} через правило 72-часовой паузы и перевод остатка в накопления.`,
  ];

  return {
    period_type: periodType,
    summary,
    correlations,
    correction_plan: correctionPlan,
    stress_resilience: stressResilience,
    impulsivity,
    willpower,
    financial_rationality: financialRationality,
    consistency,
    provider: 'local-diagnostic',
    model: 'sqlite-statistical-engine',
  };
}

export async function runCharacterAudit(
  db: SqliteDatabase,
  settings: AppSettings,
  periodType: 'WEEK' | 'MONTH' | 'AD_HOC'
): Promise<AiAudit> {
  const snapshot = buildBehavioralSnapshot(db);
  const now = new Date();
  const todayStr = fmtDate(now);
  const periodStartDate = new Date(now);
  periodStartDate.setDate(periodStartDate.getDate() - (periodType === 'MONTH' ? 29 : 6));
  const periodStart = fmtDate(periodStartDate);

  const schema = {
    type: 'object',
    properties: {
      summary: { type: 'string', description: 'Жесткий, сухой аналитический вывод без воды (3-5 предложений).' },
      correlations: {
        type: 'array',
        items: { type: 'string' },
        description: '3-4 конкретные статистические связи из переданных данных с цифрами.',
      },
      correction_plan: {
        type: 'array',
        items: { type: 'string' },
        description: 'Ровно 3 конкретных операционных правила коррекции на следующую неделю.',
      },
      stress_resilience: { type: 'integer', description: 'Стрессоустойчивость от 0 до 100' },
      impulsivity: { type: 'integer', description: 'Импульсивность от 0 до 100 (выше = хуже)' },
      willpower: { type: 'integer', description: 'Волевой контроль от 0 до 100' },
      financial_rationality: { type: 'integer', description: 'Финансовая рациональность от 0 до 100' },
      consistency: { type: 'integer', description: 'Последовательность от 0 до 100' },
    },
    required: [
      'summary',
      'correlations',
      'correction_plan',
      'stress_resilience',
      'impulsivity',
      'willpower',
      'financial_rationality',
      'consistency',
    ],
  };

  let parsed: any;
  let usedProvider = 'local-diagnostic';
  let usedModel = 'sqlite-statistical-engine';

  const canCallRemote =
    settings.ai_provider === 'ollama' || Boolean(settings.ai_api_key?.trim());

  if (canCallRemote) {
    const profileCtx = settings.user_name
      ? `ОПЕРАТОР: ${settings.user_name}, ${settings.user_age} лет, ${settings.user_occupation || 'не указано'}, режим ${settings.wake_time}–${settings.sleep_time}.\n`
      : '';
    const prompt =
      `${profileCtx}Проведи жесткий поведенческий и финансовый аудит (${periodType}) исключительно по фактам из локальной БД SQLite.\n` +
      `ДАННЫЕ БД:\n${JSON.stringify(snapshot, null, 2)}\n\n` +
      `Сформируй сухой разбор самообмана, точные корреляции с цифрами, 5 объективных индексов (0-100) и план коррекции ровно из 3 пунктов.`;

    const res = await callLlm(settings, RUTHLESS_SYSTEM_PROMPT, prompt, schema);
    parsed = extractJsonObject(res.text);
    usedProvider = res.provider;
    usedModel = res.model;
  } else {
    parsed = buildLocalDiagnosticAudit(snapshot, periodType, settings.currency_symbol || 'BYN');
  }

  const correlations: string[] = Array.isArray(parsed.correlations)
    ? parsed.correlations.map(String).slice(0, 5)
    : [];
  const correctionPlan: string[] = Array.isArray(parsed.correction_plan)
    ? parsed.correction_plan.map(String).slice(0, 3)
    : [];

  const stress = clamp100(parsed.stress_resilience, 60);
  const impulsivity = clamp100(parsed.impulsivity, 40);
  const willpower = clamp100(parsed.willpower, 65);
  const finRat = clamp100(parsed.financial_rationality, 65);
  const consistency = clamp100(parsed.consistency, 65);
  const createdAt = now.toISOString();
  const auditSyncId = newSyncId();

  const insertRes = db
    .prepare(
      `INSERT INTO ai_audits (
        sync_id, updated_at, deleted_at, period_type, period_start, period_end, summary, correlations_json, correction_plan_json,
        stress_resilience, impulsivity, willpower, financial_rationality, consistency,
        provider, model, created_at
      ) VALUES (?, ?, NULL, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      auditSyncId,
      createdAt,
      periodType,
      periodStart,
      todayStr,
      String(parsed.summary || ''),
      JSON.stringify(correlations),
      JSON.stringify(correctionPlan),
      stress,
      impulsivity,
      willpower,
      finRat,
      consistency,
      usedProvider,
      usedModel,
      createdAt
    );

  return {
    id: Number(insertRes.lastInsertRowid),
    period_type: periodType,
    period_start: periodStart,
    period_end: todayStr,
    summary: String(parsed.summary || ''),
    correlations,
    correction_plan: correctionPlan,
    stress_resilience: stress,
    impulsivity,
    willpower,
    financial_rationality: finRat,
    consistency,
    provider: usedProvider,
    model: usedModel,
    created_at: createdAt,
  };
}

export async function askAiAnalyst(
  db: SqliteDatabase,
  settings: AppSettings,
  question: string
): Promise<{ answer: string; provider: string; model: string }> {
  const snapshot = buildBehavioralSnapshot(db);
  const canCallRemote =
    settings.ai_provider === 'ollama' || Boolean(settings.ai_api_key?.trim());

  if (!canCallRemote) {
    const s = snapshot.stats30d;
    const cur = settings.currency_symbol || 'BYN';
    return {
      provider: 'local-diagnostic',
      model: 'sqlite-statistical-engine',
      answer:
        `[ЛОКАЛЬНЫЙ АНАЛИТИК — Укажите API ключ в Настройках для подключения внешней модели]\n\n` +
        `Запрос: "${question}"\n` +
        `Сухая сводка за 30 дней:\n` +
        `- Выполнение расписания: ${s.doneTasks}/${s.totalTasks} (${s.taskRatePct}%), провалов: ${s.failedTasks}.\n` +
        `- Главная утечка времени: слот ${s.mostFailedSlotHour} (${s.mostFailedCategory}).\n` +
        `- Срывов: ${s.relapseCount}. Главный триггер: ${s.topTrigger} (пик ${s.peakRelapseHourRange}).\n` +
        `- Корреляция утра: при провале утреннего слота срывы случаются в ${s.relapseRateWhenMorningFailedPct}% дней (против ${s.relapseRateWhenMorningDonePct}%), а WASTE-траты составляют в среднем ${s.wasteSpendOnFailedMorningAvg} ${cur} против ${s.wasteSpendOnCleanMorningAvg} ${cur}.\n` +
        `- Расходы: ${s.totalSpend} ${cur}, WASTE: ${s.totalWaste} ${cur}, дней сверх лимита: ${s.overLimitDays}.` +
        (snapshot.wellnessStats30d && snapshot.wellnessStats30d.checkinsCount > 0
          ? `\n- Самочувствие (${snapshot.wellnessStats30d.checkinsCount} отм.): настроение ${snapshot.wellnessStats30d.avgMood}/5, энергия ${snapshot.wellnessStats30d.avgEnergy}/5.`
          : ''),
    };
  }

  const profileCtx = settings.user_name
    ? `ОПЕРАТОР: ${settings.user_name}, ${settings.user_age} лет (${settings.user_occupation || 'профиль'}), подъем ${settings.wake_time}, отбой ${settings.sleep_time}.\n`
    : '';
  const prompt =
    `${profileCtx}ВОПРОС ПОЛЬЗОВАТЕЛЯ: ${question}\n\n` +
    `АКТУАЛЬНЫЕ ДАННЫЕ ИЗ SQLITE БД:\n${JSON.stringify(snapshot, null, 2)}\n\n` +
    `Ответь жестко, кратко, структурно и исключительно опираясь на эти факты.`;

  const res = await callLlm(settings, RUTHLESS_SYSTEM_PROMPT, prompt);
  return {
    answer: res.text.trim(),
    provider: res.provider,
    model: res.model,
  };
}

function parseMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(':').map(Number);
  return (h || 0) * 60 + (m || 0);
}

function formatMin(total: number): string {
  const clamped = Math.max(5 * 60, Math.min(23 * 60 + 45, total));
  const h = Math.floor(clamped / 60);
  const m = clamped % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

function buildDeterministicSchedule(
  goals: string[],
  existingTasks: Task[],
  isToday: boolean
): { suggestions: ScheduledSuggestion[]; rationale: string } {
  const now = new Date();
  const minAllowedStart = isToday
    ? Math.ceil((now.getHours() * 60 + now.getMinutes() + 15) / 15) * 15
    : 8 * 60;

  const occupied = existingTasks.map((t) => ({
    start: parseMinutes(t.start_time),
    end: parseMinutes(t.end_time),
  }));

  const suggestions: ScheduledSuggestion[] = [];
  let cursor = Math.max(8 * 60, minAllowedStart);

  for (const rawGoal of goals) {
    const title = rawGoal.trim();
    if (!title) continue;
    const duration = title.length > 35 ? 90 : 60;

    // Find next free slot
    let placed = false;
    while (cursor + duration <= 23 * 60 + 30) {
      const candidateEnd = cursor + duration;
      const conflict = occupied.find(
        (o) => cursor < o.end && candidateEnd > o.start
      );
      if (!conflict) {
        occupied.push({ start: cursor, end: candidateEnd });
        suggestions.push({
          title,
          start_time: formatMin(cursor),
          end_time: formatMin(candidateEnd),
          category: 'DEEP_WORK',
          rationale: 'Размещено в ближайшее свободное окно с 15-мин буфером.',
        });
        cursor = candidateEnd + 15;
        placed = true;
        break;
      }
      cursor = Math.ceil((conflict.end + 15) / 15) * 15;
    }
    if (!placed) break;
  }

  return {
    suggestions,
    rationale:
      'Локальный авто-планировщик разместил задачи в свободные непересекающиеся слоты с учетом текущего времени и буфера 15 минут.',
  };
}

export async function aiAutoSchedule(
  db: SqliteDatabase,
  settings: AppSettings,
  date: string,
  rawGoals: string
): Promise<{ suggestions: ScheduledSuggestion[]; rationale: string; provider: string }> {
  const existingTasks = db
    .prepare('SELECT * FROM tasks WHERE date = ? AND deleted_at IS NULL ORDER BY start_time ASC')
    .all(date) as Task[];

  // Compute user's best productivity hours from DB
  const hourStats = db
    .prepare(
      `SELECT substr(start_time, 1, 2) as hr,
              COUNT(*) as total,
              SUM(CASE WHEN status = 'DONE' THEN 1 ELSE 0 END) as done
       FROM tasks
       WHERE deleted_at IS NULL
       GROUP BY hr
       ORDER BY hr ASC`
    )
    .all() as Array<{ hr: string; total: number; done: number }>;

  const goalsList = rawGoals
    .split(/\r?\n/)
    .map((l) => l.replace(/^[-*•\d.)\s]+/, '').trim())
    .filter(Boolean);

  const todayStr = fmtDate(new Date());
  const isToday = date === todayStr;

  const canCallRemote =
    settings.ai_provider === 'ollama' || Boolean(settings.ai_api_key?.trim());

  if (!canCallRemote || goalsList.length === 0) {
    const local = buildDeterministicSchedule(goalsList, existingTasks, isToday);
    return { ...local, provider: 'local-scheduler' };
  }

  const nowHHMM = `${String(new Date().getHours()).padStart(2, '0')}:${String(
    new Date().getMinutes()
  ).padStart(2, '0')}`;

  const schema = {
    type: 'object',
    properties: {
      rationale: { type: 'string', description: 'Краткое обоснование расстановки на основе пиков продуктивности.' },
      suggestions: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            title: { type: 'string' },
            start_time: { type: 'string', description: 'HH:MM кратно 15 мин, от 05:00 до 23:45' },
            end_time: { type: 'string', description: 'HH:MM кратно 15 мин, > start_time' },
            category: { type: 'string', description: 'DEEP_WORK | DISCIPLINE | HEALTH | LEARNING | OPS' },
            rationale: { type: 'string' },
          },
          required: ['title', 'start_time', 'end_time', 'category', 'rationale'],
        },
      },
    },
    required: ['rationale', 'suggestions'],
  };

  const prompt =
    `Распредели следующие задачи пользователя на дату ${date} (сейчас ${isToday ? nowHHMM : 'начало дня'}) в жесткие непересекающиеся временные слоты (шаг 15 минут, в пределах 05:00–23:55).\n` +
    `Занятые слоты на эту дату (НЕЛЬЗЯ пересекаться):\n${JSON.stringify(
      existingTasks.map((t) => ({ start: t.start_time, end: t.end_time, title: t.title, status: t.status }))
    )}\n` +
    `Историческая статистика выполнения по часам из SQLite:\n${JSON.stringify(hourStats)}\n` +
    `Список целей:\n${goalsList.map((g, i) => `${i + 1}. ${g}`).join('\n')}`;

  try {
    const res = await callLlm(settings, RUTHLESS_SYSTEM_PROMPT, prompt, schema);
    const parsed = extractJsonObject(res.text);
    const suggestions: ScheduledSuggestion[] = Array.isArray(parsed.suggestions)
      ? parsed.suggestions
          .filter((s: any) => s?.title && /^\d{2}:\d{2}$/.test(s.start_time) && /^\d{2}:\d{2}$/.test(s.end_time))
          .map((s: any) => ({
            title: String(s.title),
            start_time: String(s.start_time),
            end_time: String(s.end_time),
            category: String(s.category || 'DEEP_WORK'),
            rationale: String(s.rationale || ''),
          }))
      : [];
    return {
      suggestions,
      rationale: String(parsed.rationale || 'Слоты распределены по пикам продуктивности.'),
      provider: `${res.provider}:${res.model}`,
    };
  } catch {
    const fallback = buildDeterministicSchedule(goalsList, existingTasks, isToday);
    return { ...fallback, provider: 'local-scheduler' };
  }
}

export async function generateDreamMotivation(
  db: SqliteDatabase,
  settings: AppSettings,
  dreamId?: number
): Promise<{ message: string; provider: string }> {
  const summary = getSavingsAndDreamsSummary(db);
  const snapshot = buildBehavioralSnapshot(db);
  const cur = settings.currency_symbol || 'BYN';
  const dream =
    (dreamId ? summary.dreams.find((d) => d.id === dreamId) : summary.primaryDream) ||
    summary.primaryDream;

  if (!dream) {
    return {
      provider: 'local-diagnostic',
      message: 'Мечта не задана. Добавьте конкретную цель и сумму, чтобы система считала цену каждого решения.',
    };
  }

  const remaining = Math.max(0, Math.round((dream.target_amount - summary.savingsTotal) * 100) / 100);
  const pct = Math.min(100, (summary.savingsTotal / Math.max(1, dream.target_amount)) * 100).toFixed(1);

  const canCallRemote =
    settings.ai_provider === 'ollama' || Boolean(settings.ai_api_key?.trim());

  if (!canCallRemote) {
    return {
      provider: 'local-diagnostic',
      message:
        `Цель: «${dream.title}» (${pct}% — ${summary.savingsTotal} / ${dream.target_amount} ${cur}). Осталось: ${remaining} ${cur}` +
        (summary.estimatedMonthsLeft !== null
          ? ` (ориентир: ~${summary.estimatedMonthsLeft} мес. при темпе ${summary.avgMonthlySavings} ${cur}/мес). `
          : '. ') +
        `За последние 30 дней мусорные траты (WASTE: ${summary.wasteLast30d} ${cur}) отсрочили мечту примерно на +${summary.wasteDelayDays} дн. ` +
        (dream.motivation_note ? `Ваш якорь: «${dream.motivation_note}». ` : '') +
        `Откажитесь от ближайшей импульсивной траты и переведите освободившуюся сумму в фонд цели сегодня.`,
    };
  }

  const prompt =
    `Сформулируй сильное, конкретное и лишенное пустой воды мотивирующее напоминание о мечте пользователя на основе точных цифр из базы.\n` +
    `Мечта: ${dream.title}\n` +
    `Мотивационная заметка пользователя: ${dream.motivation_note || 'не указана'}\n` +
    `Целевая сумма: ${dream.target_amount} ${cur}, Накоплено: ${summary.savingsTotal} ${cur} (${pct}%), Осталось: ${remaining} ${cur}\n` +
    `Средний темп накоплений: ${summary.avgMonthlySavings} ${cur}/мес, Мусорные траты (WASTE) за 30 дней: ${summary.wasteLast30d} ${cur} (задержка цели на ~${summary.wasteDelayDays} дн.)\n` +
    `Выполнение расписания за 30 дней: ${snapshot.stats30d.taskRatePct}%, Срывов: ${snapshot.stats30d.relapseCount}.\n` +
    `Ответь в 3–4 жестких, вдохновляющих через конкретные цифры предложениях без эмодзи.`;

  const res = await callLlm(settings, RUTHLESS_SYSTEM_PROMPT, prompt);
  return {
    message: res.text.trim(),
    provider: `${res.provider}:${res.model}`,
  };
}
