import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import './index.css';

async function clearCorruptMobileStorage() {
  try {
    const { Capacitor } = await import('@capacitor/core');
    if (Capacitor.isNativePlatform()) {
      const { Directory, Filesystem } = await import('@capacitor/filesystem');
      for (const p of ['monolith-sqlite.bin', 'monolith-sqlite.bak.bin', 'monolith-sqlite.tmp.bin']) {
        try {
          await Filesystem.deleteFile({ path: p, directory: Directory.Data });
        } catch {
          // ignore
        }
      }
    }
  } catch {
    // ignore
  }
  try {
    await new Promise<void>((resolve) => {
      const req = indexedDB.deleteDatabase('monolith-os-db');
      req.onsuccess = () => resolve();
      req.onerror = () => resolve();
      req.onblocked = () => resolve();
    });
  } catch {
    // ignore
  }
  window.location.reload();
}

function renderFatalFallback(err: unknown) {
  const rootEl = document.getElementById('root');
  if (!rootEl) return;
  const msg = err instanceof Error ? err.message : String(err || 'Ошибка запуска ядра SQLite');
  ReactDOM.createRoot(rootEl).render(
    <div className="min-h-screen bg-[#09090B] text-[#F4F4F5] flex items-center justify-center p-5">
      <div className="w-full max-w-md border border-[#EF4444]/40 bg-[#121215] p-5 space-y-4">
        <div className="font-mono text-xs uppercase tracking-widest text-[#EF4444]">
          SYSTEM // BOOT RECOVERY
        </div>
        <div className="text-sm text-[#D4D4D8] leading-relaxed">
          Локальная база данных не смогла открыться. Повторите запуск или сбросьте локальное хранилище (данные можно восстановить через Telegram Sync).
        </div>
        <div className="bg-[#09090B] border border-[#27272A] px-3 py-2 font-mono text-[11px] text-[#A1A1AA] break-words">
          {msg}
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="flex-1 min-h-[42px] px-4 py-2 border border-[#F59E0B] text-[#F59E0B] hover:bg-[#F59E0B]/10 font-mono text-xs uppercase tracking-wider"
          >
            ПОВТОРИТЬ
          </button>
          <button
            type="button"
            onClick={() => void clearCorruptMobileStorage()}
            className="flex-1 min-h-[42px] px-4 py-2 border border-[#EF4444]/60 text-[#EF4444] hover:bg-[#EF4444]/10 font-mono text-xs uppercase tracking-wider"
          >
            СБРОСИТЬ ЛОКАЛЬНУЮ БД
          </button>
        </div>
      </div>
    </div>
  );
}

async function bootstrap() {
  try {
    if (!window.monolith) {
      const { initializeMobileBridge } = await import('./mobile/mobileBridge');
      window.monolith = await initializeMobileBridge();
    }

    ReactDOM.createRoot(document.getElementById('root')!).render(
      <React.StrictMode>
        <App />
      </React.StrictMode>
    );
  } catch (err) {
    renderFatalFallback(err);
  }
}

void bootstrap();
