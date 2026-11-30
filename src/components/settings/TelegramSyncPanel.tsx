import React, { useEffect, useRef, useState } from 'react';
import jsQR from 'jsqr';
import {
  Camera,
  Check,
  Copy,
  Eye,
  EyeOff,
  ImageUp,
  KeyRound,
  QrCode,
  RefreshCw,
  Search,
  ShieldCheck,
  Smartphone,
  Sun,
  Monitor,
  X,
} from 'lucide-react';
import type { AppSettings, SyncRunResult, TelegramChannelInfo } from '../../types';

interface TelegramSyncPanelProps {
  settings: AppSettings;
  onSaved: () => Promise<void>;
}

interface NativeBarcodeDetector {
  detect: (source: HTMLVideoElement | HTMLCanvasElement) => Promise<Array<{ rawValue?: string }>>;
}

export const TelegramSyncPanel: React.FC<TelegramSyncPanelProps> = ({ settings, onSaved }) => {
  const [role, setRole] = useState<'PC' | 'ANDROID'>(settings.sync_role || 'PC');
  const [botToken, setBotToken] = useState(settings.sync_tg_bot_token || '');
  const [pcChannelId, setPcChannelId] = useState(settings.sync_tg_pc_channel_id || '');
  const [androidChannelId, setAndroidChannelId] = useState(
    settings.sync_tg_android_channel_id || ''
  );
  const [secretKey, setSecretKey] = useState(settings.sync_secret_key || '');
  const [autoEnabled, setAutoEnabled] = useState(settings.sync_auto_enabled ?? true);

  const [showToken, setShowToken] = useState(false);
  const [showSecret, setShowSecret] = useState(false);
  const [discovering, setDiscovering] = useState(false);
  const [discovered, setDiscovered] = useState<TelegramChannelInfo[]>([]);
  const [discoverMsg, setDiscoverMsg] = useState<string | null>(null);

  const [syncing, setSyncing] = useState(false);
  const [syncResult, setSyncResult] = useState<SyncRunResult | null>(null);
  const [saving, setSaving] = useState(false);
  const [savedFlag, setSavedFlag] = useState(false);

  const [qrOpen, setQrOpen] = useState(false);
  const [qrData, setQrData] = useState<{ payload: string; qrDataUrl: string } | null>(null);
  const [qrError, setQrError] = useState<string | null>(null);
  const [copiedPayload, setCopiedPayload] = useState(false);
  const [showRawPayload, setShowRawPayload] = useState(false);

  const [importText, setImportText] = useState('');
  const [importMsg, setImportMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [scannerOpen, setScannerOpen] = useState(false);
  const [scannerError, setScannerError] = useState<string | null>(null);
  const [cameraDevices, setCameraDevices] = useState<MediaDeviceInfo[]>([]);
  const [cameraIndex, setCameraIndex] = useState(0);
  const [torchSupported, setTorchSupported] = useState(false);
  const [torchOn, setTorchOn] = useState(false);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const scanTimerRef = useRef<number | null>(null);
  const scanSessionRef = useRef(0);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const prevSettingsRef = useRef<AppSettings>(settings);

  useEffect(() => {
    const prev = prevSettingsRef.current;
    prevSettingsRef.current = settings;
    if (prev.sync_role !== settings.sync_role) setRole(settings.sync_role || 'PC');
    if (prev.sync_tg_bot_token !== settings.sync_tg_bot_token) {
      setBotToken(settings.sync_tg_bot_token || '');
    }
    if (prev.sync_tg_pc_channel_id !== settings.sync_tg_pc_channel_id) {
      setPcChannelId(settings.sync_tg_pc_channel_id || '');
    }
    if (prev.sync_tg_android_channel_id !== settings.sync_tg_android_channel_id) {
      setAndroidChannelId(settings.sync_tg_android_channel_id || '');
    }
    if (prev.sync_secret_key !== settings.sync_secret_key) {
      setSecretKey(settings.sync_secret_key || '');
    }
    if (prev.sync_auto_enabled !== settings.sync_auto_enabled) {
      setAutoEnabled(settings.sync_auto_enabled ?? true);
    }
  }, [settings]);

  const releaseCameraTracks = () => {
    scanSessionRef.current += 1;
    if (scanTimerRef.current !== null) {
      window.cancelAnimationFrame(scanTimerRef.current);
      scanTimerRef.current = null;
    }
    if (streamRef.current) {
      for (const track of streamRef.current.getTracks()) {
        track.stop();
      }
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setTorchOn(false);
    setTorchSupported(false);
  };

  const stopCamera = () => {
    releaseCameraTracks();
    setScannerOpen(false);
  };

  useEffect(() => {
    return () => stopCamera();
  }, []);

  useEffect(() => {
    if (!scannerOpen && !qrOpen) return;
    const onBack = (e: Event) => {
      e.preventDefault();
      if (scannerOpen) {
        stopCamera();
      } else if (qrOpen) {
        setQrOpen(false);
      }
    };
    window.addEventListener('monolith:hardware-back', onBack);
    return () => window.removeEventListener('monolith:hardware-back', onBack);
  }, [scannerOpen, qrOpen]);

  const copyPayloadText = async (text: string) => {
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
      } else {
        throw new Error('clipboard unavailable');
      }
    } catch {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      try {
        document.execCommand('copy');
      } finally {
        document.body.removeChild(ta);
      }
    }
    setCopiedPayload(true);
    setTimeout(() => setCopiedPayload(false), 1800);
  };

  const persistSyncConfig = async () => {
    if (saving) return;
    setSaving(true);
    try {
      await window.monolith.updateSettings({
        sync_role: role,
        sync_tg_bot_token: botToken.trim(),
        sync_tg_pc_channel_id: pcChannelId.trim(),
        sync_tg_android_channel_id: androidChannelId.trim(),
        sync_secret_key: secretKey.trim(),
        sync_auto_enabled: autoEnabled,
      });
      await onSaved();
      setSavedFlag(true);
      setTimeout(() => setSavedFlag(false), 2000);
    } catch (e: any) {
      setSyncResult({
        ok: false,
        status: 'ОШИБКА СОХРАНЕНИЯ',
        syncedAt: new Date().toISOString(),
        pulledCount: 0,
        pushed: false,
        error: e?.message || 'Не удалось сохранить конфигурацию.',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleDiscoverChannels = async () => {
    const tok = botToken.trim();
    if (!tok) {
      setDiscoverMsg('Введите токен бота перед поиском каналов.');
      return;
    }
    setDiscovering(true);
    setDiscoverMsg(null);
    try {
      const res = await window.monolith.syncDiscoverChannels(tok);
      if (!res.ok) {
        setDiscoverMsg(res.error || 'Не удалось опросить Telegram API.');
        setDiscovered([]);
        return;
      }
      setDiscovered(res.channels);
      if (res.channels.length === 0) {
        setDiscoverMsg(
          `Бот @${res.botUsername || ''} на связи, но новых постов в каналах пока нет. Отправьте по 1 сообщению в оба канала и повторите поиск.`
        );
      } else {
        setDiscoverMsg(
          `Бот @${res.botUsername || ''} подключен · найдено каналов: ${res.channels.length}`
        );
        // Auto-match by name if fields are still empty
        let nextPc = pcChannelId;
        let nextAn = androidChannelId;
        for (const ch of res.channels) {
          const upper = ch.title.toUpperCase();
          if (!nextPc && (ch.roleGuess === 'PC' || upper.includes('PC') || upper.includes('ПК'))) {
            nextPc = ch.id;
          } else if (
            !nextAn &&
            (ch.roleGuess === 'ANDROID' || upper.includes('ANDROID') || upper.includes('ТЕЛЕФОН'))
          ) {
            nextAn = ch.id;
          }
        }
        setPcChannelId(nextPc);
        setAndroidChannelId(nextAn);
      }
    } finally {
      setDiscovering(false);
    }
  };

  const handleGenerateKey = async () => {
    const key = await window.monolith.syncGenerateKey();
    setSecretKey(key);
    await window.monolith.updateSettings({
      sync_role: role,
      sync_tg_bot_token: botToken.trim(),
      sync_tg_pc_channel_id: pcChannelId.trim(),
      sync_tg_android_channel_id: androidChannelId.trim(),
      sync_secret_key: key,
      sync_auto_enabled: autoEnabled,
    });
    await onSaved();
  };

  const handleShowQr = async () => {
    setQrError(null);
    try {
      await window.monolith.updateSettings({
        sync_role: role,
        sync_tg_bot_token: botToken.trim(),
        sync_tg_pc_channel_id: pcChannelId.trim(),
        sync_tg_android_channel_id: androidChannelId.trim(),
        sync_secret_key: secretKey.trim(),
        sync_auto_enabled: autoEnabled,
      });
      const res = await window.monolith.syncGetPairingPayload();
      setQrData(res);
      setQrOpen(true);
      // Push current device snapshot with the exact key encoded in QR so the peer can immediately pull it
      void window.monolith
        .syncNow('MANUAL')
        .then((sRes) => {
          setSyncResult(sRes);
          return onSaved();
        })
        .catch(() => {});
      await onSaved();
    } catch (e: any) {
      setQrError(e?.message || 'Заполните токен, оба канала и ключ шифрования.');
    }
  };

  const applyImportedPayload = async (rawPayload: string) => {
    setImportMsg(null);
    try {
      const updated = await window.monolith.syncImportPairingPayload(rawPayload);
      setBotToken(updated.sync_tg_bot_token);
      setPcChannelId(updated.sync_tg_pc_channel_id);
      setAndroidChannelId(updated.sync_tg_android_channel_id);
      setSecretKey(updated.sync_secret_key);
      setImportText('');
      setImportMsg({ ok: true, text: 'Ключ и каналы импортированы. Выполняю синхронизацию...' });
      await onSaved();
      const res = await window.monolith.syncNow('MANUAL');
      setSyncResult(res);
      setImportMsg({
        ok: res.ok,
        text: res.ok
          ? `Устройство сопряжено · ${res.status}`
          : `Сопряжено, но ошибка обмена: ${res.error || res.status}`,
      });
      await onSaved();
    } catch (e: any) {
      setImportMsg({ ok: false, text: e?.message || 'Неверный формат кода msync1:...' });
    }
  };

  const startCameraScanner = async (overrideDeviceIdx?: number) => {
    setScannerError(null);
    if (!navigator.mediaDevices?.getUserMedia) {
      setScannerError('Камера недоступна в этом окружении. Выберите скриншот QR или вставьте msync1: код.');
      return;
    }

    releaseCameraTracks();
    const session = ++scanSessionRef.current;

    try {
      let cams = cameraDevices;
      if (cams.length === 0 && navigator.mediaDevices.enumerateDevices) {
        try {
          const allDevs = await navigator.mediaDevices.enumerateDevices();
          cams = allDevs.filter((d) => d.kind === 'videoinput');
          setCameraDevices(cams);
        } catch {
          // enumerateDevices may require prior camera permission
        }
      }

      const targetDevice =
        overrideDeviceIdx !== undefined && cams[overrideDeviceIdx]
          ? cams[overrideDeviceIdx]
          : undefined;

      const videoConstraints: MediaTrackConstraints = targetDevice
        ? {
            deviceId: { exact: targetDevice.deviceId },
            width: { ideal: 1920 },
            height: { ideal: 1080 },
          }
        : {
            facingMode: { ideal: 'environment' },
            width: { ideal: 1920 },
            height: { ideal: 1080 },
          };

      const stream = await navigator.mediaDevices.getUserMedia({
        video: videoConstraints,
        audio: false,
      });

      if (session !== scanSessionRef.current) {
        for (const tr of stream.getTracks()) tr.stop();
        return;
      }

      streamRef.current = stream;
      setScannerOpen(true);

      // Refresh device list after permission grant so lens switching works cleanly
      if (navigator.mediaDevices.enumerateDevices) {
        try {
          const allDevs = await navigator.mediaDevices.enumerateDevices();
          const videoDevs = allDevs.filter((d) => d.kind === 'videoinput');
          if (videoDevs.length > 0) setCameraDevices(videoDevs);
        } catch {
          // Ignore
        }
      }

      const track = stream.getVideoTracks()[0];
      if (track) {
        try {
          const caps = (track.getCapabilities?.() || {}) as Record<string, any>;
          if (caps.torch) setTorchSupported(true);
          const adv: any[] = [];
          if (Array.isArray(caps.focusMode) && caps.focusMode.includes('continuous')) {
            adv.push({ focusMode: 'continuous' });
          }
          if (adv.length > 0 && track.applyConstraints) {
            void track.applyConstraints({ advanced: adv } as any).catch(() => {});
          }
        } catch {
          // Constraints unsupported on some WebViews
        }
      }

      let detector: NativeBarcodeDetector | null = null;
      const DetectorCtor = (window as any).BarcodeDetector;
      if (typeof DetectorCtor === 'function') {
        try {
          detector = new DetectorCtor({ formats: ['qr_code'] });
        } catch {
          detector = null;
        }
      }

      // Wait up to a few animation frames for mounted <video> before attaching stream
      let tries = 0;
      const attachAndLoop = () => {
        if (session !== scanSessionRef.current) return;
        const video = videoRef.current;
        if (!video) {
          tries += 1;
          if (tries < 20) {
            window.requestAnimationFrame(attachAndLoop);
          } else {
            setScannerError('Не удалось инициализировать видеопоток. Попробуйте «QR ИЗ ФОТО».');
          }
          return;
        }

        if (video.srcObject !== stream) {
          video.srcObject = stream;
          void video.play().catch(() => {});
        }

        let lastScanMs = 0;
        let frameIdx = 0;
        let busyNative = false;

        const handleFoundPayload = (raw: string) => {
          const clean = raw.trim();
          if (!clean.startsWith('msync1:')) return false;
          stopCamera();
          void applyImportedPayload(clean);
          return true;
        };

        const loop = (ts: number) => {
          if (session !== scanSessionRef.current) return;
          scanTimerRef.current = window.requestAnimationFrame(loop);

          if (ts - lastScanMs < 85) return;
          lastScanMs = ts;

          const canvas = canvasRef.current;
          const v = videoRef.current;
          if (!v || !canvas || v.readyState < 2) return;
          const vw = v.videoWidth;
          const vh = v.videoHeight;
          if (!vw || !vh) return;

          if (detector && !busyNative) {
            busyNative = true;
            void detector
              .detect(v)
              .then((codes) => {
                if (session !== scanSessionRef.current) return;
                for (const c of codes) {
                  if (c.rawValue && handleFoundPayload(c.rawValue)) return;
                }
              })
              .catch(() => {})
              .finally(() => {
                busyNative = false;
              });
          }

          frameIdx += 1;
          const useFullFrame = frameIdx % 4 === 0;
          const ctx = canvas.getContext('2d', { willReadFrequently: true });
          if (!ctx) return;

          if (useFullFrame) {
            const targetW = Math.min(720, vw);
            const targetH = Math.round((vh * targetW) / vw);
            canvas.width = targetW;
            canvas.height = targetH;
            ctx.drawImage(v, 0, 0, targetW, targetH);
            const img = ctx.getImageData(0, 0, targetW, targetH);
            const decoded = jsQR(img.data, targetW, targetH, {
              inversionAttempts: 'attemptBoth',
            });
            if (decoded?.data) handleFoundPayload(decoded.data);
          } else {
            const side = Math.round(Math.min(vw, vh) * 0.72);
            const sx = Math.max(0, Math.round((vw - side) / 2));
            const sy = Math.max(0, Math.round((vh - side) / 2));
            const outSide = Math.min(560, side);
            canvas.width = outSide;
            canvas.height = outSide;
            ctx.drawImage(v, sx, sy, side, side, 0, 0, outSide, outSide);
            const img = ctx.getImageData(0, 0, outSide, outSide);
            const decoded = jsQR(img.data, outSide, outSide, {
              inversionAttempts: 'attemptBoth',
            });
            if (decoded?.data) handleFoundPayload(decoded.data);
          }
        };

        scanTimerRef.current = window.requestAnimationFrame(loop);
      };
      window.requestAnimationFrame(attachAndLoop);
    } catch (e: any) {
      setScannerError(e?.message || 'Нет доступа к камере. Выберите изображение QR или вставьте код.');
    }
  };

  const handleSwitchCamera = () => {
    if (cameraDevices.length < 2) return;
    const nextIdx = (cameraIndex + 1) % cameraDevices.length;
    setCameraIndex(nextIdx);
    void startCameraScanner(nextIdx);
  };

  const handleToggleTorch = async () => {
    const track = streamRef.current?.getVideoTracks()[0];
    if (!track?.applyConstraints) return;
    const next = !torchOn;
    try {
      await track.applyConstraints({ advanced: [{ torch: next }] } as any);
      setTorchOn(next);
    } catch {
      setTorchSupported(false);
    }
  };

  const handleQrImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setScannerError(null);
    const reader = new FileReader();
    reader.onerror = () => {
      setImportMsg({ ok: false, text: 'Не удалось прочитать выбранный файл изображения.' });
      setScannerError('Не удалось прочитать выбранный файл изображения.');
    };
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => {
        setImportMsg({ ok: false, text: 'Формат изображения не поддерживается для декодирования QR.' });
        setScannerError('Формат изображения не поддерживается для декодирования QR.');
      };
      img.onload = async () => {
        try {
          const scale = Math.min(1, 1000 / Math.max(img.width, img.height, 1));
          const w = Math.max(1, Math.round(img.width * scale));
          const h = Math.max(1, Math.round(img.height * scale));
          const canvas = document.createElement('canvas');
          canvas.width = w;
          canvas.height = h;
          const ctx = canvas.getContext('2d');
          if (!ctx) return;
          ctx.drawImage(img, 0, 0, w, h);

          let payload = '';
          const DetectorCtor = (window as any).BarcodeDetector;
          if (typeof DetectorCtor === 'function') {
            try {
              const det: NativeBarcodeDetector = new DetectorCtor({ formats: ['qr_code'] });
              const found = await det.detect(canvas);
              const hit = found.find((c) => c.rawValue?.trim().startsWith('msync1:'));
              if (hit?.rawValue) payload = hit.rawValue.trim();
            } catch {
              // fallback to jsQR
            }
          }

          if (!payload) {
            const data = ctx.getImageData(0, 0, w, h);
            const decoded = jsQR(data.data, w, h, { inversionAttempts: 'attemptBoth' });
            if (decoded?.data?.trim().startsWith('msync1:')) {
              payload = decoded.data.trim();
            }
          }

          if (payload) {
            stopCamera();
            void applyImportedPayload(payload);
          } else {
            const msg = 'QR-код msync1 не найден на выбранном изображении.';
            setImportMsg({ ok: false, text: msg });
            setScannerError(msg);
          }
        } catch {
          const msg = 'Ошибка обработки изображения QR.';
          setImportMsg({ ok: false, text: msg });
          setScannerError(msg);
        }
      };
      img.src = String(reader.result || '');
    };
    reader.readAsDataURL(file);
  };

  const handleSyncNow = async () => {
    if (syncing) return;
    setSyncing(true);
    setSyncResult(null);
    try {
      await window.monolith.updateSettings({
        sync_role: role,
        sync_tg_bot_token: botToken.trim(),
        sync_tg_pc_channel_id: pcChannelId.trim(),
        sync_tg_android_channel_id: androidChannelId.trim(),
        sync_secret_key: secretKey.trim(),
        sync_auto_enabled: autoEnabled,
      });
      const res = await window.monolith.syncNow('MANUAL');
      setSyncResult(res);
      await onSaved();
    } catch (e: any) {
      setSyncResult({
        ok: false,
        status: 'ОШИБКА',
        syncedAt: new Date().toISOString(),
        pulledCount: 0,
        pushed: false,
        error: e?.message || 'Ошибка синхронизации с Telegram',
      });
    } finally {
      setSyncing(false);
    }
  };

  const isConfigured = Boolean(
    botToken.trim() && pcChannelId.trim() && androidChannelId.trim() && secretKey.trim()
  );

  return (
    <div
      id="tg-sync-panel"
      className="bg-[#121215] border border-[#27272A] rounded-[6px] p-5 md:p-6 space-y-5"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-[#10B981]" />
            <h3 className="font-mono text-xs font-semibold uppercase tracking-[0.14em] text-zinc-200">
              TELEGRAM E2E СИНХРОНИЗАЦИЯ (ПК ↔ ANDROID)
            </h3>
          </div>
          <p className="font-mono text-[10px] text-zinc-500 mt-1">
            ОФФЛАЙН-FIRST · ШИФРОВАНИЕ AES-256-GCM · БЕЗ СТОРОННИХ СЕРВЕРОВ
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div
            className={`px-2.5 py-1 rounded-[4px] border font-mono text-[10px] ${
              isConfigured
                ? 'bg-[#10B981]/10 border-[#10B981]/40 text-[#10B981]'
                : 'bg-[#09090B] border-[#27272A] text-zinc-500'
            }`}
          >
            {settings.sync_last_status || (isConfigured ? 'ГОТОВО К ОБМЕНУ' : 'НЕ НАСТРОЕНО')}
          </div>
          {settings.sync_last_at && (
            <span className="font-mono text-[10px] text-zinc-500 tabular-nums">
              {new Date(settings.sync_last_at).toLocaleTimeString('ru-RU', {
                hour: '2-digit',
                minute: '2-digit',
              })}
            </span>
          )}
        </div>
      </div>

      {/* Role + Auto-Sync */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div>
          <div className="font-mono text-[10px] text-zinc-500 mb-1.5">РОЛЬ ТЕКУЩЕГО УСТРОЙСТВА</div>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setRole('PC')}
              className={`flex items-center justify-center gap-1.5 py-2 rounded-[4px] border font-mono text-xs ${
                role === 'PC'
                  ? 'bg-[#10B981]/15 border-[#10B981] text-[#10B981]'
                  : 'bg-[#09090B] border-[#27272A] text-zinc-400'
              }`}
            >
              <Monitor className="w-3.5 h-3.5" /> WINDOWS PC
            </button>
            <button
              type="button"
              onClick={() => setRole('ANDROID')}
              className={`flex items-center justify-center gap-1.5 py-2 rounded-[4px] border font-mono text-xs ${
                role === 'ANDROID'
                  ? 'bg-[#10B981]/15 border-[#10B981] text-[#10B981]'
                  : 'bg-[#09090B] border-[#27272A] text-zinc-400'
              }`}
            >
              <Smartphone className="w-3.5 h-3.5" /> ANDROID
            </button>
          </div>
        </div>

        <div>
          <div className="font-mono text-[10px] text-zinc-500 mb-1.5">ФОНОВЫЙ ОБМЕН</div>
          <button
            type="button"
            onClick={() => setAutoEnabled((v) => !v)}
            className={`w-full py-2 px-3 rounded-[4px] border flex items-center justify-between font-mono text-xs ${
              autoEnabled
                ? 'bg-[#10B981]/10 border-[#10B981]/50 text-zinc-100'
                : 'bg-[#09090B] border-[#27272A] text-zinc-400'
            }`}
          >
            <span>АВТО-СИНХРОНИЗАЦИЯ</span>
            <span className={autoEnabled ? 'text-[#10B981] font-bold' : 'text-zinc-500'}>
              {autoEnabled ? 'ВКЛ (90с)' : 'ВЫКЛ'}
            </span>
          </button>
        </div>
      </div>

      {/* Fast QR Pairing */}
      <div className="bg-[#09090B] border border-[#27272A] rounded-[4px] p-3.5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="font-mono text-xs font-semibold text-zinc-200">
              БЫСТРОЕ СОПРЯЖЕНИЕ УСТРОЙСТВ (QR / КЛЮЧ)
            </div>
            <div className="font-mono text-[10px] text-zinc-500">
              Настройте канал на ПК один раз и перенесите на телефон в 1 клик
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleShowQr}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#18181B] hover:bg-[#27272A] border border-[#27272A] rounded-[4px] font-mono text-[11px] text-zinc-100"
            >
              <QrCode className="w-3.5 h-3.5 text-[#10B981]" />
              ПОКАЗАТЬ QR
            </button>
            <button
              type="button"
              onClick={() => void startCameraScanner()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#10B981]/15 hover:bg-[#10B981]/25 border border-[#10B981]/50 rounded-[4px] font-mono text-[11px] text-[#10B981] font-semibold"
            >
              <Camera className="w-3.5 h-3.5" />
              СКАНИРОВАТЬ QR
            </button>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#18181B] hover:bg-[#27272A] border border-[#27272A] rounded-[4px] font-mono text-[11px] text-zinc-300"
            >
              <ImageUp className="w-3.5 h-3.5" />
              QR ИЗ ФОТО
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              onChange={handleQrImageUpload}
              className="hidden"
            />
          </div>
        </div>

        {qrError && <div className="font-mono text-xs text-[#EF4444]">{qrError}</div>}

        {qrOpen && qrData && (
          <div
            className="fixed inset-0 z-50 bg-black/85 flex items-center justify-center p-4"
            onClick={() => setQrOpen(false)}
          >
            <div
              className="w-full max-w-md bg-[#121215] border border-[#27272A] rounded-[8px] p-5 space-y-4 shadow-2xl"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between">
                <div>
                  <div className="font-mono text-xs font-semibold text-[#10B981]">
                    QR-КОД СОПРЯЖЕНИЯ (ПК → ANDROID)
                  </div>
                  <div className="font-mono text-[10px] text-zinc-400 mt-0.5">
                    Откройте сканер на телефоне и наведите на экран
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setQrOpen(false)}
                  className="p-1.5 bg-[#09090B] border border-[#27272A] rounded-[4px] text-zinc-400 hover:text-zinc-100"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="flex justify-center">
                <div className="p-3 bg-white rounded-[8px] shadow-lg">
                  <img
                    src={qrData.qrDataUrl}
                    alt="MONOLITH Sync QR"
                    className="w-64 h-64 sm:w-72 sm:h-72 block"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <button
                  type="button"
                  onClick={() => setShowRawPayload((v) => !v)}
                  className="font-mono text-[10px] text-zinc-500 hover:text-zinc-300 underline"
                >
                  {showRawPayload ? 'Скрыть строку msync1' : 'Показать строку msync1 (содержит ключ)'}
                </button>
                {showRawPayload && (
                  <div className="font-mono text-[10px] text-zinc-400 break-all bg-[#09090B] p-2.5 rounded-[4px] border border-[#27272A] max-h-20 overflow-y-auto">
                    {qrData.payload}
                  </div>
                )}
              </div>

              <div className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => void copyPayloadText(qrData.payload)}
                  className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 bg-[#18181B] hover:bg-[#27272A] border border-[#27272A] rounded-[4px] font-mono text-xs text-zinc-200"
                >
                  {copiedPayload ? (
                    <Check className="w-3.5 h-3.5 text-[#10B981]" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                  {copiedPayload ? 'СКОПИРОВАНО' : 'КОПИРОВАТЬ msync1'}
                </button>
                <button
                  type="button"
                  onClick={() => setQrOpen(false)}
                  className="px-4 py-2 bg-[#10B981] text-zinc-950 font-mono text-xs font-bold rounded-[4px]"
                >
                  ГОТОВО
                </button>
              </div>
            </div>
          </div>
        )}

        {scannerOpen && (
          <div className="monolith-force-dark fixed inset-0 z-50 bg-black flex flex-col select-none">
            <video
              ref={videoRef}
              playsInline
              muted
              autoPlay
              className="absolute inset-0 w-full h-full object-cover"
            />
            <canvas ref={canvasRef} className="hidden" />

            {/* Top HUD */}
            <div className="relative z-10 pt-[calc(0.85rem+env(safe-area-inset-top))] pb-4 px-4 bg-gradient-to-b from-black/85 via-black/45 to-transparent flex items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="font-mono text-xs font-bold tracking-wider text-[#10B981]">
                  СКАНЕР QR // MONOLITH
                </div>
                <div className="font-mono text-[10px] text-zinc-300 truncate">
                  {cameraDevices.length > 1
                    ? `Объектив ${cameraIndex + 1}/${cameraDevices.length} · Поиск msync1...`
                    : 'Автораспознавание HD...'}
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                {torchSupported && (
                  <button
                    type="button"
                    onClick={() => void handleToggleTorch()}
                    className={`px-2.5 py-1.5 rounded-[4px] border font-mono text-[10px] inline-flex items-center gap-1 ${
                      torchOn
                        ? 'bg-amber-400/25 border-amber-400 text-amber-300'
                        : 'bg-black/65 border-zinc-700 text-zinc-200'
                    }`}
                  >
                    <Sun className="w-3.5 h-3.5" />
                    СВЕТ
                  </button>
                )}
                {cameraDevices.length > 1 && (
                  <button
                    type="button"
                    onClick={handleSwitchCamera}
                    className="px-2.5 py-1.5 rounded-[4px] bg-black/65 border border-zinc-700 font-mono text-[10px] text-zinc-200 inline-flex items-center gap-1"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    КАМЕРА
                  </button>
                )}
                <button
                  type="button"
                  onClick={stopCamera}
                  className="px-3 py-1.5 rounded-[4px] bg-black/80 border border-zinc-600 font-mono text-xs text-zinc-100 inline-flex items-center gap-1"
                >
                  <X className="w-4 h-4" />
                  ЗАКРЫТЬ
                </button>
              </div>
            </div>

            {scannerError && (
              <div className="relative z-10 mx-4 px-3 py-2 rounded-[4px] bg-black/85 border border-[#EF4444]/70 font-mono text-xs text-[#EF4444] text-center">
                {scannerError}
              </div>
            )}

            {/* Center Viewfinder Reticle */}
            <div className="relative z-10 flex-1 flex items-center justify-center pointer-events-none px-6">
              <div className="relative w-72 h-72 sm:w-80 sm:h-80 rounded-[12px] shadow-[0_0_0_9999px_rgba(0,0,0,0.52)]">
                <div className="absolute top-0 left-0 w-9 h-9 border-t-4 border-l-4 border-[#10B981] rounded-tl-[10px]" />
                <div className="absolute top-0 right-0 w-9 h-9 border-t-4 border-r-4 border-[#10B981] rounded-tr-[10px]" />
                <div className="absolute bottom-0 left-0 w-9 h-9 border-b-4 border-l-4 border-[#10B981] rounded-bl-[10px]" />
                <div className="absolute bottom-0 right-0 w-9 h-9 border-b-4 border-r-4 border-[#10B981] rounded-br-[10px]" />
                <div className="absolute inset-x-4 top-1/2 h-[1px] bg-[#10B981]/50" />
              </div>
            </div>

            {/* Bottom Controls */}
            <div className="relative z-10 pb-[calc(1.25rem+env(safe-area-inset-bottom))] pt-6 px-4 bg-gradient-to-t from-black/90 via-black/55 to-transparent flex flex-col items-center gap-3">
              <div className="font-mono text-xs text-zinc-200 text-center">
                Совместите QR-код с рамкой (20–40 см). При бликах переключите объектив или загрузите фото.
              </div>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-2 px-4 py-2 bg-[#18181B] border border-zinc-700 rounded-[4px] font-mono text-xs text-zinc-100"
              >
                <ImageUp className="w-4 h-4 text-[#10B981]" />
                ВЫБРАТЬ ФОТО / СКРИНШОТ QR
              </button>
            </div>
          </div>
        )}

        {!scannerOpen && scannerError && (
          <div className="font-mono text-xs text-[#EF4444]">{scannerError}</div>
        )}

        {/* Manual payload import */}
        <div className="flex flex-col sm:flex-row gap-2">
          <input
            type="text"
            value={importText}
            onChange={(e) => setImportText(e.target.value)}
            placeholder="Вставьте строку подключения msync1:..."
            className="flex-1 bg-[#121215] border border-[#27272A] rounded-[4px] px-3 py-1.5 font-mono text-xs text-zinc-200 focus:outline-none focus:border-[#10B981]"
          />
          <button
            type="button"
            disabled={!importText.trim()}
            onClick={() => void applyImportedPayload(importText)}
            className="px-3.5 py-1.5 bg-[#18181B] hover:bg-[#27272A] disabled:opacity-40 border border-[#27272A] rounded-[4px] font-mono text-xs text-zinc-100 shrink-0"
          >
            ИМПОРТ КОДА
          </button>
        </div>

        {importMsg && (
          <div
            className={`font-mono text-xs ${
              importMsg.ok ? 'text-[#10B981]' : 'text-[#EF4444]'
            }`}
          >
            {importMsg.text}
          </div>
        )}
      </div>

      {/* Bot Token & Channels Setup */}
      <div className="space-y-3">
        <div className="font-mono text-[11px] text-zinc-400 leading-relaxed bg-[#09090B] border border-[#27272A] rounded-[4px] p-3">
          Создайте 2 приватных канала (<span className="text-zinc-200">MONOLITH PC</span> и{' '}
          <span className="text-zinc-200">MONOLITH ANDROID</span>), добавьте бота админом с
          правом публикации и закрепления, отправьте по 1 сообщению (<span className="text-zinc-200">pc</span> /{' '}
          <span className="text-zinc-200">android</span>) в каждый канал и нажмите{' '}
          <span className="text-[#10B981]">«НАЙТИ КАНАЛЫ»</span>.
        </div>

        <div>
          <label className="block font-mono text-[11px] text-zinc-500 mb-1">
            ТОКЕН TELEGRAM-БОТА (ИЗ @BOTFATHER)
          </label>
          <div className="flex flex-col sm:flex-row gap-2">
            <div className="relative flex-1">
              <input
                type={showToken ? 'text' : 'password'}
                value={botToken}
                onChange={(e) => setBotToken(e.target.value)}
                placeholder="1234567890:AAF..."
                className="w-full bg-[#09090B] border border-[#27272A] rounded-[4px] px-3 py-2 pr-9 font-mono text-xs text-zinc-100 focus:outline-none focus:border-[#10B981]"
              />
              <button
                type="button"
                onClick={() => setShowToken((v) => !v)}
                className="absolute right-2.5 top-2.5 text-zinc-500 hover:text-zinc-300"
              >
                {showToken ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
            <button
              type="button"
              disabled={discovering}
              onClick={handleDiscoverChannels}
              className="inline-flex items-center justify-center gap-1.5 px-4 py-2 bg-[#18181B] hover:bg-[#27272A] border border-[#27272A] rounded-[4px] font-mono text-xs text-zinc-100 shrink-0"
            >
              <Search className="w-3.5 h-3.5 text-[#10B981]" />
              {discovering ? 'ПОИСК...' : 'НАЙТИ КАНАЛЫ'}
            </button>
          </div>
          {discoverMsg && (
            <div className="font-mono text-[11px] text-zinc-400 mt-1.5">{discoverMsg}</div>
          )}
        </div>

        {discovered.length > 0 && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
            {discovered.map((ch) => (
              <div
                key={ch.id}
                className="p-2.5 bg-[#09090B] border border-[#27272A] rounded-[4px] flex items-center justify-between gap-2"
              >
                <div className="min-w-0">
                  <div className="font-mono text-xs text-zinc-100 truncate">{ch.title}</div>
                  <div className="font-mono text-[10px] text-zinc-500">{ch.id}</div>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => setPcChannelId(ch.id)}
                    className={`px-2 py-1 rounded-[4px] border font-mono text-[10px] ${
                      pcChannelId === ch.id
                        ? 'bg-[#10B981]/20 border-[#10B981] text-[#10B981]'
                        : 'bg-[#121215] border-[#27272A] text-zinc-300'
                    }`}
                  >
                    PC
                  </button>
                  <button
                    type="button"
                    onClick={() => setAndroidChannelId(ch.id)}
                    className={`px-2 py-1 rounded-[4px] border font-mono text-[10px] ${
                      androidChannelId === ch.id
                        ? 'bg-[#10B981]/20 border-[#10B981] text-[#10B981]'
                        : 'bg-[#121215] border-[#27272A] text-zinc-300'
                    }`}
                  >
                    ANDROID
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <div>
            <label className="block font-mono text-[11px] text-zinc-500 mb-1">
              ID КАНАЛА MONOLITH PC
            </label>
            <input
              type="text"
              value={pcChannelId}
              onChange={(e) => setPcChannelId(e.target.value)}
              placeholder="-100..."
              className="w-full bg-[#09090B] border border-[#27272A] rounded-[4px] px-3 py-2 font-mono text-xs text-zinc-100 focus:outline-none focus:border-[#10B981]"
            />
          </div>
          <div>
            <label className="block font-mono text-[11px] text-zinc-500 mb-1">
              ID КАНАЛА MONOLITH ANDROID
            </label>
            <input
              type="text"
              value={androidChannelId}
              onChange={(e) => setAndroidChannelId(e.target.value)}
              placeholder="-100..."
              className="w-full bg-[#09090B] border border-[#27272A] rounded-[4px] px-3 py-2 font-mono text-xs text-zinc-100 focus:outline-none focus:border-[#10B981]"
            />
          </div>
        </div>

        <div>
          <label className="block font-mono text-[11px] text-zinc-500 mb-1">
            КЛЮЧ ШИФРОВАНИЯ AES-256-GCM
          </label>
          <div className="flex flex-col sm:flex-row gap-2">
            <div className="relative flex-1">
              <input
                type={showSecret ? 'text' : 'password'}
                value={secretKey}
                onChange={(e) => setSecretKey(e.target.value)}
                placeholder="Нажмите «СГЕНЕРИРОВАТЬ» или отсканируйте QR с ПК"
                className="w-full bg-[#09090B] border border-[#27272A] rounded-[4px] px-3 py-2 pr-9 font-mono text-xs text-zinc-100 focus:outline-none focus:border-[#10B981]"
              />
              <button
                type="button"
                onClick={() => setShowSecret((v) => !v)}
                className="absolute right-2.5 top-2.5 text-zinc-500 hover:text-zinc-300"
              >
                {showSecret ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
            <button
              type="button"
              onClick={handleGenerateKey}
              className="inline-flex items-center justify-center gap-1.5 px-4 py-2 bg-[#18181B] hover:bg-[#27272A] border border-[#27272A] rounded-[4px] font-mono text-xs text-zinc-200 shrink-0"
            >
              <KeyRound className="w-3.5 h-3.5 text-[#10B981]" />
              СГЕНЕРИРОВАТЬ КЛЮЧ
            </button>
          </div>
        </div>
      </div>

      {/* Sync Result Banner & Action Buttons */}
      {syncResult && (
        <div
          className={`p-3 rounded-[4px] border font-mono text-xs ${
            !syncResult.ok
              ? 'bg-[#EF4444]/10 border-[#EF4444]/40 text-[#EF4444]'
              : syncResult.error
              ? 'bg-amber-500/10 border-amber-500/40 text-amber-300'
              : 'bg-[#10B981]/10 border-[#10B981]/40 text-[#10B981]'
          }`}
        >
          {!syncResult.ok
            ? `ОШИБКА: ${syncResult.error || syncResult.status}`
            : syncResult.error
            ? syncResult.error
            : `УСПЕШНО · ${syncResult.status}`}
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
        <div className="font-mono text-xs text-[#10B981]">
          {savedFlag && (
            <span className="inline-flex items-center gap-1.5">
              <Check className="w-3.5 h-3.5" /> КОНФИГ СИНХРОНИЗАЦИИ СОХРАНЕН
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={saving}
            onClick={persistSyncConfig}
            className="px-4 py-2 bg-[#18181B] hover:bg-[#27272A] border border-[#27272A] rounded-[4px] font-mono text-xs text-zinc-200"
          >
            {saving ? 'СОХРАНЕНИЕ...' : 'СОХРАНИТЬ КОНФИГ'}
          </button>
          <button
            type="button"
            disabled={syncing || !isConfigured}
            onClick={handleSyncNow}
            className="inline-flex items-center gap-2 px-5 py-2 bg-[#10B981] hover:bg-[#059669] disabled:opacity-40 text-zinc-950 font-mono text-xs font-bold rounded-[4px]"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${syncing ? 'animate-spin' : ''}`} />
            {syncing ? 'ОБМЕН...' : 'СИНХРОНИЗИРОВАТЬ СЕЙЧАС'}
          </button>
        </div>
      </div>
    </div>
  );
};
