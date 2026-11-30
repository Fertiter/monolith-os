import React, { useEffect, useRef, useState } from 'react';
import { Capacitor } from '@capacitor/core';
import { Check, Download, Eye, EyeOff, Palette, RotateCcw, Save, Wifi } from 'lucide-react';
import type { AiProvider, AppSettings, UiTheme } from '../../types';
import { THEME_OPTIONS, parseDecimalInput } from '../../utils/format';
import { DarkTimeWheelPicker } from '../common/DarkTimeWheelPicker';
import { TelegramSyncPanel } from './TelegramSyncPanel';

interface SettingsViewProps {
  settings: AppSettings;
  onSaved: () => Promise<void>;
  onReplayOnboarding: () => void;
}

const PROVIDER_DEFAULTS: Record<AiProvider, { baseUrl: string; model: string; presets: string[] }> = {
  gemini: {
    baseUrl: 'https://generativelanguage.googleapis.com',
    model: 'gemini-4-hydrogen',
    presets: ['gemini-4-hydrogen', 'gemini-4-argon', 'gemini-4-carbon', 'gemini-3.5-flash-lite'],
  },
  openai: {
    baseUrl: 'https://api.openai.com/v1',
    model: 'gpt-4o-mini',
    presets: ['gpt-4o-mini', 'gpt-4o', 'deepseek-chat', 'deepseek-reasoner'],
  },
  ollama: {
    baseUrl: 'http://127.0.0.1:11434',
    model: 'qwen2.5:14b',
    presets: ['qwen2.5:14b', 'llama3.3', 'mistral', 'gemma4:26b'],
  },
};

const CURRENCY_PRESETS = [
  { code: 'BYN', label: 'BYN — Белорусский рубль', defaultLimit: 85 },
  { code: 'Br', label: 'Br — Белорусский рубль (корот.)', defaultLimit: 85 },
  { code: '₽', label: '₽ — Российский рубль', defaultLimit: 2500 },
  { code: '$', label: '$ — Доллар США', defaultLimit: 35 },
  { code: '€', label: '€ — Евро', defaultLimit: 30 },
];

export const SettingsView: React.FC<SettingsViewProps> = ({
  settings,
  onSaved,
  onReplayOnboarding,
}) => {
  const isNativeAndroid = Capacitor.isNativePlatform();
  const [form, setForm] = useState<AppSettings>(settings);
  const [limitText, setLimitText] = useState(String(settings.daily_spend_limit));
  const [balanceText, setBalanceText] = useState(String(settings.starting_balance));
  const [showKey, setShowKey] = useState(false);
  const [saving, setSaving] = useState(false);
  const [savedBanner, setSavedBanner] = useState(false);
  const [actionError, setActionError] = useState('');
  const [testResult, setTestResult] = useState<{ ok: boolean; message: string; models?: string[] } | null>(
    null
  );
  const [testing, setTesting] = useState(false);
  const [confirmReset, setConfirmReset] = useState<'NONE' | 'CLEAN' | 'DEMO'>('NONE');
  const [exportPath, setExportPath] = useState('');
  const dirtyRef = useRef(false);

  const editForm = (updater: Partial<AppSettings>) => {
    dirtyRef.current = true;
    setForm((prev) => ({ ...prev, ...updater }));
  };

  useEffect(() => {
    if (!dirtyRef.current) {
      setForm(settings);
      setLimitText(String(settings.daily_spend_limit));
      setBalanceText(String(settings.starting_balance));
    } else {
      // Preserve unsaved user input while keeping background sync telemetry live
      setForm((prev) => ({
        ...prev,
        sync_device_id: settings.sync_device_id,
        sync_last_at: settings.sync_last_at,
        sync_last_status: settings.sync_last_status,
        sync_last_remote_file_id: settings.sync_last_remote_file_id,
        settings_updated_at: settings.settings_updated_at,
      }));
    }
  }, [settings]);

  const switchProvider = (p: AiProvider) => {
    const def = PROVIDER_DEFAULTS[p];
    editForm({
      ai_provider: p,
      ai_base_url: def.baseUrl,
      ai_model: def.model,
    });
    setTestResult(null);
  };

  const handleApplyThemeImmediate = async (themeId: UiTheme) => {
    setForm((prev) => ({ ...prev, ui_theme: themeId }));
    setActionError('');
    try {
      await window.monolith.updateSettings({ ui_theme: themeId });
      await onSaved();
    } catch (err: any) {
      setActionError(err?.message || 'Ошибка переключения темы');
    }
  };

  const handleToggleCompactImmediate = async () => {
    const nextCompact = !form.ui_compact;
    setForm((prev) => ({ ...prev, ui_compact: nextCompact }));
    setActionError('');
    try {
      await window.monolith.updateSettings({ ui_compact: nextCompact });
      await onSaved();
    } catch (err: any) {
      setActionError(err?.message || 'Ошибка переключения плотности');
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setActionError('');
    try {
      const parsedLimit = parseDecimalInput(limitText);
      const parsedBalance = parseDecimalInput(balanceText);
      const {
        sync_last_at: _a,
        sync_last_status: _b,
        sync_last_remote_file_id: _c,
        settings_updated_at: _d,
        ...editable
      } = form;
      await window.monolith.updateSettings({
        ...editable,
        daily_spend_limit:
          Number.isFinite(parsedLimit) && parsedLimit > 0 ? parsedLimit : settings.daily_spend_limit,
        starting_balance: Number.isFinite(parsedBalance) ? parsedBalance : settings.starting_balance,
      });
      dirtyRef.current = false;
      await onSaved();
      setSavedBanner(true);
      setTimeout(() => setSavedBanner(false), 2500);
    } catch (err: any) {
      setActionError(err?.message || 'Ошибка сохранения настроек');
    } finally {
      setSaving(false);
    }
  };

  const handleTest = async () => {
    setTesting(true);
    setTestResult(null);
    try {
      const res = await window.monolith.testAiConnection(form);
      setTestResult(res);
    } catch (err: any) {
      setTestResult({ ok: false, message: err?.message || 'Ошибка соединения' });
    } finally {
      setTesting(false);
    }
  };

  const handleResetClean = async () => {
    setActionError('');
    try {
      await window.monolith.resetCleanProfile();
      dirtyRef.current = false;
      setConfirmReset('NONE');
      await onSaved();
    } catch (err: any) {
      setActionError(err?.message || 'Ошибка очистки профиля');
    }
  };

  const handleResetDemo = async () => {
    setActionError('');
    try {
      await window.monolith.resetDemoData();
      dirtyRef.current = false;
      setConfirmReset('NONE');
      await onSaved();
    } catch (err: any) {
      setActionError(err?.message || 'Ошибка загрузки демо-данных');
    }
  };

  const handleExport = async () => {
    setActionError('');
    try {
      const res = await window.monolith.exportDatabaseJson();
      setExportPath(res.path);
    } catch (err: any) {
      setActionError(err?.message || 'Ошибка экспорта базы данных');
    }
  };

  const presets = PROVIDER_DEFAULTS[form.ai_provider].presets;

  return (
    <div className="w-full grid grid-cols-1 xl:grid-cols-12 gap-4 items-start">
      <form onSubmit={handleSave} className="xl:col-span-7 space-y-4">
      {/* Operator Profile */}
      <div className="bg-[#121215] border border-[#27272A] rounded-[6px] p-5 space-y-3">
        <div className="flex items-center justify-between border-b border-[#27272A] pb-3">
          <div>
            <h2 className="font-mono text-xs font-semibold tracking-wider text-zinc-100">
              ПРОФИЛЬ ОПЕРАТОРА
            </h2>
            <p className="font-mono text-[10px] text-zinc-500 mt-0.5">
              ПЕРСОНАЛЬНЫЕ ПАРАМЕТРЫ ДЛЯ ИИ-АНАЛИТИКА И РЕЖИМА ДНЯ
            </p>
          </div>
          <button
            type="button"
            onClick={onReplayOnboarding}
            className="px-3 py-1.5 bg-[#18181B] hover:bg-[#27272A] border border-[#27272A] rounded-[4px] font-mono text-[10px] text-zinc-200"
          >
            ПОВТОРИТЬ ЭКСКУРС
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-5 gap-3">
          <div className="md:col-span-2">
            <label className="block font-mono text-[10px] text-zinc-400 mb-1">ИМЯ</label>
            <input
              type="text"
              value={form.user_name}
              onChange={(e) => editForm({ user_name: e.target.value })}
              placeholder="Имя..."
              className="w-full bg-[#09090B] border border-[#27272A] rounded-[4px] px-3 py-2 text-xs text-zinc-100"
            />
          </div>
          <div>
            <label className="block font-mono text-[10px] text-zinc-400 mb-1">ВОЗРАСТ</label>
            <input
              type="number"
              min="12"
              max="99"
              value={form.user_age}
              onChange={(e) => editForm({ user_age: Number(e.target.value) || 25 })}
              className="w-full bg-[#09090B] border border-[#27272A] rounded-[4px] px-3 py-2 font-mono text-xs text-zinc-100 tabular-nums"
            />
          </div>
          <div>
            <label className="block font-mono text-[10px] text-zinc-400 mb-1">ПОДЪЕМ</label>
            <DarkTimeWheelPicker
              value={form.wake_time}
              onChange={(val) => editForm({ wake_time: val })}
              minHour={0}
              maxHour={23}
            />
          </div>
          <div>
            <label className="block font-mono text-[10px] text-zinc-400 mb-1">ОТБОЙ</label>
            <DarkTimeWheelPicker
              value={form.sleep_time}
              onChange={(val) => editForm({ sleep_time: val })}
              minHour={0}
              maxHour={23}
              align="right"
            />
          </div>
        </div>

        <div>
          <label className="block font-mono text-[10px] text-zinc-400 mb-1">
            РОД ДЕЯТЕЛЬНОСТИ / СФЕРА
          </label>
          <input
            type="text"
            value={form.user_occupation}
            onChange={(e) => editForm({ user_occupation: e.target.value })}
            placeholder="Напр.: Разработчик, предприниматель..."
            className="w-full bg-[#09090B] border border-[#27272A] rounded-[4px] px-3 py-2 text-xs text-zinc-100"
          />
        </div>
      </div>

      {/* Themes & UI Density */}
      <div className="bg-[#121215] border border-[#27272A] rounded-[6px] p-5 space-y-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#27272A] pb-3">
          <div className="flex items-center gap-2">
            <Palette className="w-4 h-4 text-[#10B981]" />
            <div>
              <h2 className="font-mono text-xs font-semibold tracking-wider text-zinc-100">
                ТЕМА И ПЛОТНОСТЬ ИНТЕРФЕЙСА
              </h2>
              <p className="font-mono text-[10px] text-zinc-500 mt-0.5">
                СИНХРОНИЗИРУЕТСЯ МЕЖДУ ПК И ANDROID
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => void handleToggleCompactImmediate()}
            className={`px-3 py-1.5 rounded-[4px] border font-mono text-[10px] font-semibold transition-colors ${
              form.ui_compact
                ? 'bg-[#10B981]/15 border-[#10B981] text-[#10B981]'
                : 'bg-[#09090B] border-[#27272A] text-zinc-400 hover:text-zinc-200'
            }`}
          >
            КОМПАКТНЫЙ РЕЖИМ: {form.ui_compact ? 'ВКЛ' : 'ВЫКЛ'}
          </button>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-2">
          {THEME_OPTIONS.map((t) => {
            const active = (form.ui_theme || 'obsidian') === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => void handleApplyThemeImmediate(t.id)}
                className={`p-2.5 rounded-[4px] border text-left transition-colors ${
                  active
                    ? 'bg-[#10B981]/15 border-[#10B981]'
                    : 'bg-[#09090B] border-[#27272A] hover:border-[#3F3F46]'
                }`}
              >
                <div className="flex items-center justify-between gap-1.5 mb-1.5">
                  <div className="flex items-center gap-1">
                    <span
                      className="w-3.5 h-3.5 rounded-[2px] border border-black/30"
                      style={{ backgroundColor: t.bg }}
                    />
                    <span
                      className="w-3.5 h-3.5 rounded-[2px]"
                      style={{ backgroundColor: t.accent }}
                    />
                  </div>
                  {active && <Check className="w-3 h-3 text-[#10B981]" />}
                </div>
                <div className="font-mono text-[10px] font-bold text-zinc-100">{t.label}</div>
                <div className="text-[10px] text-zinc-500 truncate mt-0.5">{t.desc}</div>
              </button>
            );
          })}
        </div>
      </div>

      {/* AI Provider Config */}
      <div className="bg-[#121215] border border-[#27272A] rounded-[6px] p-5 space-y-4">
        <div className="flex items-center justify-between border-b border-[#27272A] pb-3">
          <div>
            <h2 className="font-mono text-xs font-semibold tracking-wider text-zinc-100">
              НАСТРОЙКА ИИ-АНАЛИТИКА
            </h2>
            <p className="font-mono text-[10px] text-zinc-500 mt-0.5">
              GEMINI API / OPENAI-СОВМЕСТИМЫЙ API / ЛОКАЛЬНАЯ OLLAMA
            </p>
          </div>
          <button
            type="button"
            onClick={handleTest}
            disabled={testing}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#18181B] hover:bg-[#27272A] border border-[#27272A] rounded-[4px] font-mono text-xs text-zinc-200"
          >
            <Wifi className="w-3.5 h-3.5 text-[#10B981]" />
            {testing ? 'ПРОВЕРКА...' : 'ПРОВЕРИТЬ СВЯЗЬ'}
          </button>
        </div>

        <div className="grid grid-cols-3 gap-2">
          {(
            [
              { id: 'gemini', label: 'GEMINI API' },
              { id: 'openai', label: 'OPENAI-СОВМ.' },
              { id: 'ollama', label: 'OLLAMA (ЛОК.)' },
            ] as const
          ).map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => switchProvider(p.id)}
              className={`py-2 px-3 rounded-[4px] border font-mono text-xs font-semibold transition-colors ${
                form.ai_provider === p.id
                  ? 'bg-[#10B981]/15 border-[#10B981] text-[#10B981]'
                  : 'bg-[#09090B] border-[#27272A] text-zinc-400 hover:text-zinc-200'
              }`}
            >
              {p.label}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {form.ai_provider !== 'ollama' && (
            <div>
              <label className="block font-mono text-[10px] text-zinc-400 mb-1">
                API КЛЮЧ
              </label>
              <div className="relative flex items-center">
                <input
                  type={showKey ? 'text' : 'password'}
                  value={form.ai_api_key}
                  onChange={(e) => editForm({ ai_api_key: e.target.value })}
                  placeholder={form.ai_provider === 'gemini' ? 'AIza...' : 'sk-...'}
                  className="w-full bg-[#09090B] border border-[#27272A] rounded-[4px] px-3 py-2 pr-9 font-mono text-xs text-zinc-100 focus:outline-none focus:border-zinc-500"
                />
                <button
                  type="button"
                  onClick={() => setShowKey(!showKey)}
                  className="absolute right-2.5 text-zinc-500 hover:text-zinc-200"
                >
                  {showKey ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                </button>
              </div>
            </div>
          )}

          {form.ai_provider !== 'gemini' && (
            <div>
              <label className="block font-mono text-[10px] text-zinc-400 mb-1">
                URL АДРЕС СЕРВЕРА
              </label>
              <input
                type="text"
                value={form.ai_base_url}
                onChange={(e) => editForm({ ai_base_url: e.target.value })}
                className="w-full bg-[#09090B] border border-[#27272A] rounded-[4px] px-3 py-2 font-mono text-xs text-zinc-100 focus:outline-none focus:border-zinc-500"
              />
            </div>
          )}

          <div className={form.ai_provider === 'gemini' ? '' : 'md:col-span-2'}>
            <label className="block font-mono text-[10px] text-zinc-400 mb-1">
              МОДЕЛЬ ИИ
            </label>
            <input
              type="text"
              value={form.ai_model}
              onChange={(e) => editForm({ ai_model: e.target.value })}
              className="w-full bg-[#09090B] border border-[#27272A] rounded-[4px] px-3 py-2 font-mono text-xs text-zinc-100 focus:outline-none focus:border-zinc-500"
            />
            <div className="flex flex-wrap gap-1.5 mt-2">
              {(testResult?.models?.length ? testResult.models : presets).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => editForm({ ai_model: m })}
                  className={`px-2 py-0.5 rounded-[2px] border font-mono text-[10px] ${
                    form.ai_model === m
                      ? 'bg-[#10B981]/15 border-[#10B981] text-[#10B981]'
                      : 'bg-[#09090B] border-[#27272A] text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  {m}
                </button>
              ))}
            </div>
          </div>
        </div>

        {testResult && (
          <div
            className={`px-3 py-2 rounded-[4px] border font-mono text-xs ${
              testResult.ok
                ? 'bg-[#10B981]/10 border-[#10B981]/50 text-[#10B981]'
                : 'bg-[#EF4444]/10 border-[#EF4444]/50 text-[#EF4444]'
            }`}
          >
            {testResult.message}
          </div>
        )}
      </div>

      {/* Limits, Currency & System Behavior */}
      <div className="bg-[#121215] border border-[#27272A] rounded-[6px] p-5 space-y-4">
        <div className="font-mono text-xs font-semibold tracking-wider text-zinc-100 border-b border-[#27272A] pb-3">
          ВАЛЮТА, ФИНАНСОВЫЕ ЛИМИТЫ И СИСТЕМНЫЕ ПРАВИЛА
        </div>

        <div className="space-y-2">
          <label className="block font-mono text-[10px] text-zinc-400">
            ЛОКАЛИЗАЦИЯ ВАЛЮТЫ (BYN / Br / ₽ / $ / €)
          </label>
          <div className="flex flex-wrap gap-2">
            {CURRENCY_PRESETS.map((cp) => (
              <button
                key={cp.code}
                type="button"
                onClick={() => editForm({ currency_symbol: cp.code })}
                className={`px-3 py-1.5 rounded-[4px] border font-mono text-xs transition-colors ${
                  form.currency_symbol === cp.code
                    ? 'bg-[#10B981]/15 border-[#10B981] text-[#10B981]'
                    : 'bg-[#09090B] border-[#27272A] text-zinc-400 hover:text-zinc-200'
                }`}
              >
                {cp.label}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <div>
            <label className="block font-mono text-[10px] text-zinc-400 mb-1">
              ДНЕВНОЙ ЛИМИТ РАСХОДОВ ({form.currency_symbol})
            </label>
            <input
              type="text"
              inputMode="decimal"
              value={limitText}
              onChange={(e) => {
                setLimitText(e.target.value);
                dirtyRef.current = true;
              }}
              className="w-full bg-[#09090B] border border-[#27272A] rounded-[4px] px-3 py-2 font-mono text-xs text-zinc-100 tabular-nums"
            />
          </div>

          <div>
            <label className="block font-mono text-[10px] text-zinc-400 mb-1">
              СТАРТОВЫЙ КАПИТАЛ ({form.currency_symbol})
            </label>
            <input
              type="text"
              inputMode="decimal"
              value={balanceText}
              onChange={(e) => {
                setBalanceText(e.target.value);
                dirtyRef.current = true;
              }}
              className="w-full bg-[#09090B] border border-[#27272A] rounded-[4px] px-3 py-2 font-mono text-xs text-zinc-100 tabular-nums"
            />
          </div>

          <div>
            <label className="block font-mono text-[10px] text-zinc-400 mb-1">
              ОБОЗНАЧЕНИЕ ВАЛЮТЫ
            </label>
            <input
              type="text"
              maxLength={5}
              value={form.currency_symbol}
              onChange={(e) => editForm({ currency_symbol: e.target.value })}
              className="w-full bg-[#09090B] border border-[#27272A] rounded-[4px] px-3 py-2 font-mono text-xs text-zinc-100"
            />
          </div>
        </div>

        <div className={`grid grid-cols-1 ${isNativeAndroid ? '' : 'md:grid-cols-3'} gap-3 pt-1`}>
          {[
            {
              key: 'strict_mode' as const,
              title: 'ЖЕСТКИЙ РЕЖИМ (STRICT)',
              desc: 'Авто-ПРОВАЛ при просрочке слота без редактирования задним числом',
            },
            ...(!isNativeAndroid
              ? [
                  {
                    key: 'notifications_enabled' as const,
                    title: 'УВЕДОМЛЕНИЯ WINDOWS',
                    desc: 'Сигналы за 5 мин до слота, на финише и при превышении лимита',
                  },
                  {
                    key: 'minimize_to_tray' as const,
                    title: 'СВОРАЧИВАТЬ В ТРЕЙ',
                    desc: 'Оставлять приложение в системном трее при закрытии окна',
                  },
                ]
              : []),
          ].map((opt) => (
            <button
              key={opt.key}
              type="button"
              onClick={() => editForm({ [opt.key]: !form[opt.key] })}
              className={`p-3 rounded-[4px] border text-left transition-colors ${
                form[opt.key]
                  ? 'bg-[#10B981]/10 border-[#10B981]/50'
                  : 'bg-[#09090B] border-[#27272A]'
              }`}
            >
              <div className="flex items-center justify-between font-mono text-xs font-semibold mb-1">
                <span className="text-zinc-100">{opt.title}</span>
                <span className={form[opt.key] ? 'text-[#10B981]' : 'text-zinc-500'}>
                  {form[opt.key] ? 'ВКЛ' : 'ВЫКЛ'}
                </span>
              </div>
              <div className="text-[11px] text-zinc-400">{opt.desc}</div>
            </button>
          ))}
        </div>

        {actionError && (
          <div className="px-3 py-2 rounded-[4px] border bg-[#EF4444]/10 border-[#EF4444]/50 font-mono text-xs text-[#EF4444]">
            {actionError}
          </div>
        )}

        <div className="flex items-center justify-between pt-2">
          <div className="font-mono text-xs text-[#10B981]">
            {savedBanner && (
              <span className="inline-flex items-center gap-1.5">
                <Check className="w-3.5 h-3.5" /> НАСТРОЙКИ СОХРАНЕНЫ
              </span>
            )}
          </div>
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 px-5 py-2 bg-[#10B981] hover:bg-[#059669] text-zinc-950 font-mono text-xs font-bold rounded-[4px]"
          >
            <Save className="w-3.5 h-3.5" />
            {saving ? 'СОХРАНЕНИЕ...' : 'СОХРАНИТЬ НАСТРОЙКИ'}
          </button>
        </div>
      </div>
      </form>

      <div className="xl:col-span-5 space-y-4">
      <TelegramSyncPanel settings={settings} onSaved={onSaved} />

      {/* Data & SQLite Utilities */}
      <div className="bg-[#121215] border border-[#27272A] rounded-[6px] p-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="font-mono text-xs font-semibold text-zinc-200">
            УПРАВЛЕНИЕ БАЗОЙ ДАННЫХ SQLITE
          </div>
          <div className="font-mono text-[10px] text-zinc-500 mt-0.5">
            {exportPath ? `ЭКСПОРТИРОВАНО: ${exportPath}` : 'ЛОКАЛЬНОЕ РЕЛЯЦИОННОЕ ХРАНИЛИЩЕ'}
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleExport}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#18181B] hover:bg-[#27272A] border border-[#27272A] rounded-[4px] font-mono text-xs text-zinc-200"
          >
            <Download className="w-3.5 h-3.5" />
            ЭКСПОРТ JSON
          </button>

          {confirmReset === 'CLEAN' ? (
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={handleResetClean}
                className="px-3 py-1.5 bg-[#EF4444] text-zinc-950 font-mono text-xs font-bold rounded-[4px]"
              >
                ПОДТВЕРДИТЬ ПОЛНУЮ ОЧИСТКУ
              </button>
              <button
                type="button"
                onClick={() => setConfirmReset('NONE')}
                className="px-2.5 py-1.5 bg-[#09090B] border border-[#27272A] font-mono text-xs text-zinc-400 rounded-[4px]"
              >
                ОТМЕНА
              </button>
            </div>
          ) : confirmReset === 'DEMO' ? (
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={handleResetDemo}
                className="px-3 py-1.5 bg-[#10B981] text-zinc-950 font-mono text-xs font-bold rounded-[4px]"
              >
                ЗАГРУЗИТЬ ДЕМО-ДАННЫЕ (BYN)
              </button>
              <button
                type="button"
                onClick={() => setConfirmReset('NONE')}
                className="px-2.5 py-1.5 bg-[#09090B] border border-[#27272A] font-mono text-xs text-zinc-400 rounded-[4px]"
              >
                ОТМЕНА
              </button>
            </div>
          ) : (
            <>
              <button
                type="button"
                onClick={() => setConfirmReset('CLEAN')}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#09090B] hover:bg-[#EF4444]/15 border border-[#27272A] hover:border-[#EF4444]/50 rounded-[4px] font-mono text-xs text-zinc-300 hover:text-[#EF4444]"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                ОЧИСТИТЬ ПРОФИЛЬ (С НУЛЯ)
              </button>
              <button
                type="button"
                onClick={() => setConfirmReset('DEMO')}
                className="px-3 py-1.5 bg-[#09090B] hover:bg-[#18181B] border border-[#27272A] rounded-[4px] font-mono text-xs text-zinc-400 hover:text-zinc-200"
              >
                ЗАГРУЗИТЬ ДЕМО (2024–2026)
              </button>
            </>
          )}
        </div>
      </div>
      </div>
    </div>
  );
};
