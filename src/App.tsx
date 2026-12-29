import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { App as CapacitorApp } from '@capacitor/app';
import { Bell, Check, Moon, RotateCcw, Settings, Sun } from 'lucide-react';
import {
  DraggableLiquidNavbar,
  DraggableNavItem,
  FloatingCatatButton,
} from './components/DraggableLiquidNavbar';
import { LiquidGlassSurface, LiquidGlassSvgFilters } from './components/LiquidGlassSurface';
import {
  NavAccountIcon,
  NavActivityIcon,
  NavHomeIcon,
  NavStatsIcon,
} from './components/TactileTabIcons';
import { AccountView } from './components/zhkas/AccountView';
import { AppLockScreen } from './components/AppLockScreen';
import { DebtsView } from './components/zhkas/DebtsView';
import { OverviewView } from './components/zhkas/OverviewView';
import { RecapView } from './components/zhkas/RecapView';
import { SettingsView } from './components/zhkas/SettingsView';
import { TransactionsView } from './components/zhkas/TransactionsView';
import {
  AddAccountSheet,
  AddTransactionSheet,
  BudgetSheet,
  CapturePrefill,
  CloudSyncSheet,
  DataExportSheet,
  DebtPaymentSheet,
  DebtSheet,
  ImportExcelSheet,
  NotificationInboxSheet,
  ReceiptScanSheet,
  SubscriptionsSheet,
  TemplatesSheet,
  TransactionDetailSheet,
  VoiceCaptureSheet,
} from './components/zhkas/ZhKasSheets';
import { exportExcelTransactions } from './lib/excelImport';
import { ensureAccessToken, uploadCurrentBackup } from './lib/cloud';
import {
  ACCENT_PRESETS,
  AccentId,
  CardDesign,
  DebtItem,
  FoldMode,
  TransactionItem,
  TransactionType,
  ZhKasMainTab,
  ZhKasTab,
} from './data/zhkasData';
import { ThemeMode, ThemeModeProvider } from './lib/themeContext';
import { useZhKasStore } from './lib/zhkasStore';
import {
  AndroidTier,
  BACKDROP_OPTIONS,
  BackdropId,
  CustomBackdrop,
  DEFAULT_GLASS_CONFIG,
  GlassConfig,
} from './types/glass';

const PREFS_KEY = 'zhkas_ios_liquid_prefs_v2';

const MAIN_TABS: ZhKasMainTab[] = ['home', 'activity', 'stats', 'account'];

const TAB_LABELS: Record<ZhKasMainTab, string> = {
  home: 'Beranda',
  activity: 'Aktivitas',
  stats: 'Statistik',
  pinjaman: 'Pinjaman',
  account: 'Akun',
};

interface StoredPrefs {
  config: GlassConfig;
  tier: AndroidTier;
  backdropId: BackdropId;
  customBackdrop: CustomBackdrop | null;
  cardDesign: CardDesign;
  accentId: AccentId;
  foldMode: FoldMode;
  themeMode: ThemeMode;
}

function normalizeCustomBackdrop(value: unknown): CustomBackdrop | null {
  if (!value || typeof value !== 'object') return null;
  const v = value as Partial<CustomBackdrop>;
  if (typeof v.dataUrl !== 'string' || !v.dataUrl.startsWith('data:image/')) return null;
  return {
    dataUrl: v.dataUrl,
    label: typeof v.label === 'string' && v.label.trim() ? v.label.trim() : 'Latar unggahan',
  };
}

function loadPrefs(): StoredPrefs {
  try {
    const raw = localStorage.getItem(PREFS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<StoredPrefs>;
      const customBackdrop = normalizeCustomBackdrop(parsed.customBackdrop);
      const builtInIds = BACKDROP_OPTIONS.map((b) => b.id);
      let backdropId: BackdropId =
        parsed.backdropId && builtInIds.includes(parsed.backdropId)
          ? parsed.backdropId
          : parsed.backdropId === 'custom' && customBackdrop
            ? 'custom'
            : 'mountains';
      if (backdropId === 'custom' && !customBackdrop) backdropId = 'mountains';
      return {
        config: { ...DEFAULT_GLASS_CONFIG, ...(parsed.config ?? {}) },
        tier: parsed.tier ?? 'android13+',
        backdropId,
        customBackdrop,
        cardDesign: parsed.cardDesign ?? 'kaca',
        accentId: parsed.accentId ?? 'glacier',
        foldMode: parsed.foldMode ?? 'standard',
        themeMode: parsed.themeMode === 'dark' ? 'dark' : 'light',
      };
    }
  } catch {
    // Fallback to defaults
  }
  return {
    config: { ...DEFAULT_GLASS_CONFIG },
    tier: 'android13+',
    backdropId: 'mountains',
    customBackdrop: null,
    cardDesign: 'kaca',
    accentId: 'glacier',
    foldMode: 'standard',
    themeMode: 'light',
  };
}

export default function App() {
  const store = useZhKasStore();
  const [activeTab, setActiveTab] = useState<ZhKasTab>('home');
  const [accountFilter, setAccountFilter] = useState<string | null>(null);
  // Kunci aplikasi hanya diminta sekali per sesi saat aplikasi dibuka.
  const [appUnlocked, setAppUnlocked] = useState(
    () => !(store.settings.appLock && store.settings.appLockPinHash)
  );

  const [initialPrefs] = useState<StoredPrefs>(() => loadPrefs());
  const [glassConfig, setGlassConfig] = useState<GlassConfig>(initialPrefs.config);
  const [tier, setTier] = useState<AndroidTier>(initialPrefs.tier);
  const [backdropId, setBackdropId] = useState<BackdropId>(initialPrefs.backdropId);
  const [customBackdrop, setCustomBackdrop] = useState<CustomBackdrop | null>(
    initialPrefs.customBackdrop
  );
  const [cardDesign, setCardDesign] = useState<CardDesign>(initialPrefs.cardDesign);
  const [accentId, setAccentId] = useState<AccentId>(initialPrefs.accentId);
  const [foldMode, setFoldMode] = useState<FoldMode>(initialPrefs.foldMode);
  const [themeMode, setThemeMode] = useState<ThemeMode>(initialPrefs.themeMode);

  useEffect(() => {
    try {
      localStorage.setItem(
        PREFS_KEY,
        JSON.stringify({
          config: glassConfig,
          tier,
          backdropId,
          customBackdrop,
          cardDesign,
          accentId,
          foldMode,
          themeMode,
        })
      );
    } catch {
      // Kuota localStorage penuh: coba simpan tanpa latar unggahan agar setelan lain tetap aman.
      try {
        localStorage.setItem(
          PREFS_KEY,
          JSON.stringify({
            config: glassConfig,
            tier,
            backdropId: backdropId === 'custom' ? 'mountains' : backdropId,
            customBackdrop: null,
            cardDesign,
            accentId,
            foldMode,
            themeMode,
          })
        );
      } catch {
        // Abaikan kegagalan kuota penyimpanan.
      }
    }
  }, [glassConfig, tier, backdropId, customBackdrop, cardDesign, accentId, foldMode, themeMode]);

  // Mode layar otomatis: "standar"/responsif mengikuti lebar layar (Fold terbuka
  // >= 720px memakai layout terbuka dengan rail samping, terlipat memakai layout ponsel).
  const [isWideViewport, setIsWideViewport] = useState<boolean>(() =>
    typeof window === 'undefined' ? true : window.matchMedia('(min-width: 720px)').matches
  );

  useEffect(() => {
    const mq = window.matchMedia('(min-width: 720px)');
    const sync = () => setIsWideViewport(mq.matches);
    sync();
    mq.addEventListener('change', sync);
    window.addEventListener('resize', sync);
    window.addEventListener('orientationchange', sync);
    return () => {
      mq.removeEventListener('change', sync);
      window.removeEventListener('resize', sync);
      window.removeEventListener('orientationchange', sync);
    };
  }, []);

  // Sinkron otomatis senyap ke Google Drive saat mode "otomatis" aktif dan
  // pengguna sudah pernah masuk. Kegagalan tidak mengganggu pemakaian lokal.
  const autoSyncEmail = store.settings.cloud?.email ?? '';
  const autoSyncMode = store.settings.cloud?.syncMode ?? 'manual';
  const autoSyncAccounts = store.accounts;
  const autoSyncTransactions = store.transactions;
  const autoSyncDebts = store.debts;
  const autoSyncBudgets = store.budgets;
  const autoSyncProfile = store.profile;
  useEffect(() => {
    if (autoSyncMode !== 'auto' || !autoSyncEmail) return;
    const timer = window.setTimeout(() => {
      void (async () => {
        try {
          const token = await ensureAccessToken(store.settings.cloud);
          await uploadCurrentBackup(token, store.getBackupState());
          store.updateCloudSettings({ lastSyncAt: new Date().toISOString() });
        } catch {
          // Sinkron senyap gagal (offline/token kedaluwarsa): data lokal tetap aman.
        }
      })();
    }, 4000);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    autoSyncMode,
    autoSyncEmail,
    autoSyncAccounts,
    autoSyncTransactions,
    autoSyncDebts,
    autoSyncBudgets,
    autoSyncProfile,
  ]);

  // Modal Sheet States
  const [addTxState, setAddTxState] = useState<{
    type: TransactionType;
    prefill?: CapturePrefill | null;
    editTx?: TransactionItem | null;
  } | null>(null);
  const [selectedTx, setSelectedTx] = useState<TransactionItem | null>(null);
  const [debtSheetState, setDebtSheetState] = useState<{ editDebt?: DebtItem | null } | null>(
    null
  );
  const [payDebtTarget, setPayDebtTarget] = useState<DebtItem | null>(null);
  const [activeSheet, setActiveSheet] = useState<
    | null
    | 'voice'
    | 'scan'
    | 'budget'
    | 'notifications'
    | 'notificationRules'
    | 'subscriptions'
    | 'templates'
    | 'addAccount'
    | 'cloud'
    | 'data'
    | 'importExcel'
  >(null);

  // Riwayat tab agar tombol/gesture kembali Android mundur ke menu sebelumnya.
  const tabStackRef = useRef<ZhKasTab[]>([activeTab]);
  useEffect(() => {
    const stack = tabStackRef.current;
    if (stack[stack.length - 1] !== activeTab) stack.push(activeTab);
  }, [activeTab]);

  // Tombol kembali (gesture/back) Android: tutup sheet/modal berturut-turut,
  // lalu mundur ke tab sebelumnya, baru keluar aplikasi bila di menu awal.
  useEffect(() => {
    if (!CapacitorApp) return;
    let unsub: (() => void) | null = null;
    CapacitorApp.addListener('backButton', () => {
      // 1. Tutup sheet aktif
      if (activeSheet) {
        setActiveSheet(null);
        return;
      }
      // 2. Tutup form/detail transaksi aktif
      if (addTxState) {
        setAddTxState(null);
        return;
      }
      if (selectedTx) {
        setSelectedTx(null);
        return;
      }
      if (debtSheetState) {
        setDebtSheetState(null);
        return;
      }
      if (payDebtTarget) {
        setPayDebtTarget(null);
        return;
      }
      // 3. Filter akun aktif: bersihkan dan mundur ke tab sebelumnya.
      if (accountFilter) {
        setAccountFilter(null);
        if (activeTab !== 'account') {
          const stack = tabStackRef.current;
          stack.pop();
          const prev = stack[stack.length - 1];
          setActiveTab(prev ?? 'account');
        }
        return;
      }
      // 4. Kembali ke tab/menu sebelumnya bila ada riwayat.
      const stack = tabStackRef.current;
      if (stack.length > 1) {
        stack.pop();
        const prev = stack[stack.length - 1];
        if (prev) {
          setActiveTab(prev);
          return;
        }
      }
      // Sub-tab tanpa riwayat (mis. pinjaman/settings) kembali ke akun.
      if (activeTab === 'settings' || activeTab === 'pinjaman') {
        setActiveTab('account');
        return;
      }
      if (activeTab !== 'home') {
        setActiveTab('home');
        return;
      }
      // 5. Sudah di menu utama: keluar aplikasi
      void CapacitorApp.exitApp();
    }).then((sub) => {
      unsub = () => sub.remove?.();
    });
    return () => {
      unsub?.();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeSheet, addTxState, selectedTx, debtSheetState, payDebtTarget, accountFilter, activeTab]);

  // Toast with optional Undo action
  const [toastState, setToastState] = useState<{ msg: string; onUndo?: () => void } | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const showToast = useCallback((message: string, onUndo?: () => void) => {
    if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
    setToastState({ msg: message, onUndo });
    toastTimerRef.current = window.setTimeout(
      () => {
        setToastState(null);
        toastTimerRef.current = null;
      },
      onUndo ? 5000 : 2400
    );
  }, []);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
    };
  }, []);

  const currentBackdrop = useMemo(() => {
    if (backdropId === 'custom' && customBackdrop) {
      return {
        id: 'custom' as BackdropId,
        label: customBackdrop.label,
        location: 'Latar unggahan',
        src: customBackdrop.dataUrl,
        recommendedDarkGlass: false,
      };
    }
    return BACKDROP_OPTIONS.find((b) => b.id === backdropId) ?? BACKDROP_OPTIONS[0];
  }, [backdropId, customBackdrop]);

  const currentAccent = useMemo(
    () => ACCENT_PRESETS.find((a) => a.id === accentId) ?? ACCENT_PRESETS[0],
    [accentId]
  );

  const isLight = themeMode === 'light';

  const selectedNavIndex =
    activeTab === 'settings' || activeTab === 'pinjaman'
      ? MAIN_TABS.indexOf('account')
      : MAIN_TABS.indexOf(activeTab);

  const navIconAccent = isLight ? '#0369a1' : currentAccent.color;

  const navItems: DraggableNavItem[] = useMemo(
    () => [
      {
        id: 'home',
        label: 'Beranda',
        renderIcon: ({ active, triggerCount }) => (
          <NavHomeIcon
            active={active}
            triggerCount={triggerCount}
            accentColor={navIconAccent}
            className="h-[22px] w-[22px]"
          />
        ),
      },
      {
        id: 'activity',
        label: 'Aktivitas',
        renderIcon: ({ active, triggerCount }) => (
          <NavActivityIcon
            active={active}
            triggerCount={triggerCount}
            accentColor={navIconAccent}
            className="h-[22px] w-[22px]"
          />
        ),
      },
      {
        id: 'stats',
        label: 'Statistik',
        renderIcon: ({ active, triggerCount }) => (
          <NavStatsIcon
            active={active}
            triggerCount={triggerCount}
            accentColor={navIconAccent}
            className="h-[22px] w-[22px]"
          />
        ),
      },
      {
        id: 'account',
        label: 'Akun',
        badge: store.notifications.length > 0 ? store.notifications.length : undefined,
        renderIcon: ({ active, triggerCount }) => (
          <NavAccountIcon
            active={active}
            triggerCount={triggerCount}
            accentColor={navIconAccent}
            className="h-[22px] w-[22px]"
          />
        ),
      },
    ],
    [navIconAccent, store.notifications.length]
  );

  const handleSelectNavIndex = useCallback((idx: number) => {
    const next = MAIN_TABS[idx];
    if (next) setActiveTab(next);
  }, []);

  const handleSelectAccountFilter = useCallback((accId: string) => {
    setAccountFilter(accId);
    setActiveTab('activity');
  }, []);

  const effectiveFoldMode: FoldMode =
    foldMode === 'standard' ? (isWideViewport ? 'unfolded' : 'folded') : foldMode;
  const isFolded = effectiveFoldMode === 'folded';
  const isUnfolded = effectiveFoldMode === 'unfolded';

  if (!appUnlocked && store.settings.appLock && store.settings.appLockPinHash) {
    return (
      <AppLockScreen
        pinHash={store.settings.appLockPinHash}
        onUnlock={() => setAppUnlocked(true)}
      />
    );
  }

  const containerMaxClass = isFolded
    ? 'max-w-[400px]'
    : isUnfolded
      ? 'max-w-[1160px]'
      : 'max-w-5xl';

  return (
    <ThemeModeProvider value={themeMode}>
      <div
        data-theme={themeMode}
        className={`relative min-h-screen overflow-x-clip transition-colors duration-300 ${
          isLight
            ? 'bg-[#EEF2F6] text-slate-900 selection:bg-sky-300/40'
            : 'bg-[#060A12] text-white selection:bg-sky-400/35'
        }`}
        style={{ ['--zh-accent' as string]: currentAccent.color }}
      >
        <LiquidGlassSvgFilters />

        {/* Fixed photographic GlassSource or adaptive gradient backdrop */}
        <div className="pointer-events-none fixed inset-0 z-0 overflow-hidden" aria-hidden="true">
          {!currentBackdrop.src ? (
            <div
              className="h-full w-full transition-colors duration-500"
              style={
                backdropId === 'aurora'
                  ? {
                      backgroundColor: isLight ? '#e8e2ff' : '#120d3a',
                      backgroundImage: isLight
                        ? [
                            'radial-gradient(60% 55% at 18% 16%, rgba(165, 243, 252, 0.78) 0%, transparent 70%)',
                            'radial-gradient(55% 50% at 84% 20%, rgba(244, 182, 232, 0.65) 0%, transparent 68%)',
                            'radial-gradient(65% 60% at 72% 84%, rgba(147, 197, 253, 0.72) 0%, transparent 72%)',
                            'radial-gradient(50% 45% at 24% 78%, rgba(196, 181, 253, 0.7) 0%, transparent 70%)',
                          ].join(', ')
                        : [
                            'radial-gradient(58% 54% at 18% 16%, rgba(56, 189, 248, 0.34) 0%, transparent 70%)',
                            'radial-gradient(54% 52% at 82% 22%, rgba(217, 70, 239, 0.32) 0%, transparent 68%)',
                            'radial-gradient(64% 58% at 70% 82%, rgba(59, 130, 246, 0.38) 0%, transparent 72%)',
                            'radial-gradient(52% 48% at 22% 80%, rgba(124, 58, 237, 0.4) 0%, transparent 70%)',
                          ].join(', '),
                    }
                  : backdropId === 'ocean'
                    ? {
                        backgroundColor: isLight ? '#e0f2fe' : '#041926',
                        backgroundImage: isLight
                          ? [
                              'radial-gradient(62% 55% at 15% 15%, rgba(125, 211, 252, 0.72) 0%, transparent 68%)',
                              'radial-gradient(58% 52% at 86% 24%, rgba(94, 234, 212, 0.62) 0%, transparent 68%)',
                              'radial-gradient(65% 60% at 62% 86%, rgba(56, 189, 248, 0.48) 0%, transparent 72%)',
                            ].join(', ')
                          : [
                              'radial-gradient(60% 55% at 16% 18%, rgba(14, 165, 233, 0.36) 0%, transparent 70%)',
                              'radial-gradient(56% 52% at 84% 28%, rgba(20, 184, 166, 0.28) 0%, transparent 68%)',
                              'radial-gradient(66% 58% at 60% 84%, rgba(3, 105, 161, 0.45) 0%, transparent 72%)',
                            ].join(', '),
                      }
                    : backdropId === 'sage_mist'
                      ? {
                          backgroundColor: isLight ? '#eef2ea' : '#111611',
                          backgroundImage: isLight
                            ? [
                                'radial-gradient(62% 55% at 20% 18%, rgba(187, 212, 173, 0.72) 0%, transparent 70%)',
                                'radial-gradient(55% 50% at 82% 24%, rgba(220, 214, 195, 0.7) 0%, transparent 68%)',
                                'radial-gradient(64% 58% at 64% 85%, rgba(163, 193, 152, 0.56) 0%, transparent 72%)',
                              ].join(', ')
                            : [
                                'radial-gradient(60% 54% at 18% 18%, rgba(132, 169, 120, 0.26) 0%, transparent 70%)',
                                'radial-gradient(54% 50% at 82% 24%, rgba(168, 162, 142, 0.18) 0%, transparent 68%)',
                                'radial-gradient(62% 58% at 65% 84%, rgba(74, 103, 65, 0.34) 0%, transparent 72%)',
                              ].join(', '),
                        }
                      : backdropId === 'sunset'
                        ? {
                            backgroundColor: isLight ? '#f9ede8' : '#1a0e17',
                            backgroundImage: isLight
                              ? [
                                  'radial-gradient(60% 55% at 16% 18%, rgba(254, 215, 170, 0.75) 0%, transparent 70%)',
                                  'radial-gradient(58% 52% at 84% 22%, rgba(249, 168, 212, 0.58) 0%, transparent 68%)',
                                  'radial-gradient(64% 60% at 62% 84%, rgba(196, 181, 253, 0.5) 0%, transparent 72%)',
                                ].join(', ')
                              : [
                                  'radial-gradient(58% 54% at 16% 18%, rgba(251, 146, 60, 0.3) 0%, transparent 70%)',
                                  'radial-gradient(54% 52% at 84% 24%, rgba(236, 72, 153, 0.28) 0%, transparent 68%)',
                                  'radial-gradient(64% 58% at 64% 84%, rgba(139, 92, 246, 0.34) 0%, transparent 72%)',
                                ].join(', '),
                          }
                        : {
                            backgroundColor: isLight ? '#f4f6f8' : '#000000',
                            backgroundImage: isLight
                              ? 'radial-gradient(75% 60% at 50% 0%, rgba(255, 255, 255, 0.9) 0%, transparent 70%)'
                              : 'radial-gradient(70% 55% at 50% 0%, rgba(30, 41, 59, 0.26) 0%, transparent 72%)',
                          }
              }
            />
          ) : (
            <>
              <img
                src={currentBackdrop.src}
                alt=""
                referrerPolicy="no-referrer"
                className={`h-full w-full scale-105 object-cover transition-all duration-500 ${
                  isLight ? 'opacity-55 saturate-110' : 'opacity-100'
                }`}
              />
              <div
                className={`absolute inset-0 transition-colors duration-500 ${
                  isLight
                    ? 'bg-gradient-to-b from-slate-50/72 via-slate-100/62 to-slate-200/78'
                    : 'bg-gradient-to-b from-slate-950/60 via-slate-950/42 to-slate-950/72'
                }`}
              />
            </>
          )}
        </div>

        {/* Bottom Lique progressive scroll-edge veil under the floating z-40 dock */}
        {!isUnfolded && (
          <div
            aria-hidden="true"
            className="pointer-events-none fixed inset-x-0 bottom-0 z-30 h-28"
            style={{
              backdropFilter: 'blur(7px)',
              WebkitBackdropFilter: 'blur(7px)',
              maskImage: 'linear-gradient(to top, black 0%, rgba(0,0,0,0.45) 55%, transparent 100%)',
              WebkitMaskImage:
                'linear-gradient(to top, black 0%, rgba(0,0,0,0.45) 55%, transparent 100%)',
              background: isLight
                ? 'linear-gradient(to top, rgba(238,242,246,0.55), transparent)'
                : 'linear-gradient(to top, rgba(6,10,18,0.52), transparent)',
            }}
          />
        )}

      {/* Main app layer */}
      <div className="relative z-10 flex min-h-screen flex-col">
        {/* Top Lique progressive scroll-edge veil behind the sticky z-30 header */}
        <div
          aria-hidden="true"
          className="pointer-events-none fixed inset-x-0 top-0 z-20 h-24"
          style={{
            backdropFilter: 'blur(7px)',
            WebkitBackdropFilter: 'blur(7px)',
            maskImage: 'linear-gradient(to bottom, black 0%, rgba(0,0,0,0.45) 55%, transparent 100%)',
            WebkitMaskImage:
              'linear-gradient(to bottom, black 0%, rgba(0,0,0,0.45) 55%, transparent 100%)',
            background: isLight
              ? 'linear-gradient(to bottom, rgba(238,242,246,0.52), transparent)'
              : 'linear-gradient(to bottom, rgba(6,10,18,0.46), transparent)',
          }}
        />
        {/* Clean 3-zone top bar */}
        <header className="sticky top-0 z-30 px-4 pt-[max(0.75rem,env(safe-area-inset-top))] sm:px-6">
          <div className={`mx-auto transition-all duration-300 ${containerMaxClass}`}>
            <LiquidGlassSurface
              config={
                isLight
                  ? {
                      ...glassConfig,
                      frost: Math.max(8, glassConfig.frost),
                      tintOpacity: Math.max(0.32, glassConfig.tintOpacity),
                    }
                  : glassConfig
              }
              tier={tier}
              themeMode={themeMode}
              radius={999}
              interactive={false}
              className={`px-4 py-2 sm:px-5 ${
                isLight
                  ? 'border border-slate-900/12 shadow-[0_10px_28px_-14px_rgba(15,23,42,0.25)]'
                  : ''
              }`}
            >
              <div className="flex items-center justify-between gap-4">
                {/* Brand */}
                <button
                  type="button"
                  onClick={() => setActiveTab('home')}
                  className="flex shrink-0 items-center gap-2 whitespace-nowrap text-left"
                >
                  <span
                    className={`flex h-8 w-8 items-center justify-center rounded-xl border font-display text-sm font-bold ${
                      isLight
                        ? 'border-slate-900/15 bg-slate-900/8 text-slate-900'
                        : 'border-white/30 bg-white/14 text-white'
                    }`}
                  >
                    Z
                  </span>
                  <span className="font-display text-lg font-bold tracking-tight">
                    ZhKas<span style={{ color: isLight ? '#0369a1' : currentAccent.color }}>.</span>
                  </span>
                </button>

                {/* Clean unboxed typographic desktop nav links */}
                {!isFolded && !isUnfolded && (
                  <nav
                    aria-label="Navigasi utama"
                    className="hidden items-center gap-5 md:flex"
                  >
                    {MAIN_TABS.map((tab) => {
                      const active = activeTab === tab;
                      return (
                        <button
                          key={tab}
                          type="button"
                          onClick={() => setActiveTab(tab)}
                          className={`relative shrink-0 whitespace-nowrap py-1 text-xs font-semibold transition-colors ${
                            active
                              ? isLight
                                ? 'text-slate-950'
                                : 'text-white'
                              : isLight
                                ? 'text-slate-600 hover:text-slate-950'
                                : 'text-white/75 hover:text-white'
                          }`}
                        >
                          {TAB_LABELS[tab]}
                          {active && (
                            <span
                              className="absolute inset-x-0 -bottom-0.5 h-[2px] rounded-full"
                              style={{ backgroundColor: isLight ? '#0369a1' : currentAccent.color }}
                            />
                          )}
                        </button>
                      );
                    })}
                  </nav>
                )}

                {/* Notifications + Theme Switch + Settings Shortcut */}
                <div className="flex shrink-0 items-center gap-2">
                  <button
                    type="button"
                    aria-label={
                      store.notifications.length > 0
                        ? `Kotak notifikasi (${store.notifications.length} belum dicatat)`
                        : 'Kotak notifikasi'
                    }
                    title="Kotak notifikasi"
                    onClick={() => setActiveSheet('notifications')}
                    className={`relative inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full border transition-colors focus-visible:outline-none focus-visible:ring-2 ${
                      isLight
                        ? 'border-slate-900/12 bg-white/70 text-slate-800 hover:bg-white focus-visible:ring-slate-900/40'
                        : 'border-white/20 bg-white/12 text-white hover:bg-white/24 focus-visible:ring-white/70'
                    }`}
                  >
                    <Bell className="h-4 w-4" />
                    {store.notifications.length > 0 && (
                      <span
                        className={`zh-badge-solid absolute -right-0.5 -top-0.5 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-emerald-500 px-1 text-[10px] font-bold leading-none text-white ring-2 ${
                          isLight ? 'ring-white' : 'ring-slate-950'
                        }`}
                      >
                        {store.notifications.length > 9 ? '9+' : store.notifications.length}
                      </span>
                    )}
                  </button>
                  <button
                    type="button"
                    aria-label={isLight ? 'Ganti ke mode gelap' : 'Ganti ke mode terang'}
                    title={isLight ? 'Mode gelap' : 'Mode terang'}
                    onClick={() => setThemeMode((m) => (m === 'light' ? 'dark' : 'light'))}
                    className={`inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full border transition-colors focus-visible:outline-none focus-visible:ring-2 ${
                      isLight
                        ? 'border-slate-900/12 bg-white/70 text-slate-800 hover:bg-white focus-visible:ring-slate-900/40'
                        : 'border-white/20 bg-white/12 text-white hover:bg-white/24 focus-visible:ring-white/70'
                    }`}
                  >
                    {isLight ? <Moon className="h-4 w-4" /> : <Sun className="h-4 w-4" />}
                  </button>
                  <button
                    type="button"
                    aria-label="Pengaturan"
                    title="Pengaturan"
                    onClick={() => setActiveTab('settings')}
                    className={`inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full border transition-colors focus-visible:outline-none focus-visible:ring-2 ${
                      isLight
                        ? 'border-slate-900/12 bg-white/70 text-slate-800 hover:bg-white focus-visible:ring-slate-900/40'
                        : 'border-white/20 bg-white/12 text-white hover:bg-white/24 focus-visible:ring-white/70'
                    }`}
                  >
                    <Settings className="h-4 w-4" />
                  </button>
                </div>
              </div>
            </LiquidGlassSurface>
          </div>
        </header>

        {/* Layout body: 2-col side rail in Unfolded mode, single flow otherwise */}
        <div
          className={`mx-auto flex w-full flex-1 gap-6 px-4 pt-5 transition-all duration-300 sm:px-6 ${containerMaxClass} ${
            isUnfolded ? 'items-start pb-12' : 'flex-col pb-[max(8rem,calc(7rem+env(safe-area-inset-bottom)))]'
          }`}
        >
          {/* Side Vertical Navigation Rail (Unfolded Mode) */}
          {isUnfolded && (
            <aside className="sticky top-20 z-30 flex w-[88px] shrink-0 flex-col items-center gap-4">
              <DraggableLiquidNavbar
                items={navItems}
                selectedIndex={selectedNavIndex >= 0 ? selectedNavIndex : 0}
                onSelect={handleSelectNavIndex}
                config={glassConfig}
                tier={tier}
                themeMode={themeMode}
                orientation="vertical"
                showLabels={true}
                showPill={true}
                accentTextClass="text-white"
                className="w-full"
              />
              <FloatingCatatButton
                config={glassConfig}
                tier={tier}
                themeMode={themeMode}
                accentColor={currentAccent.color}
                onClick={() => setAddTxState({ type: 'expense' })}
              />
            </aside>
          )}

          {/* Active Screen */}
          <main className="min-w-0 flex-1">
            {activeTab === 'home' && (
              <OverviewView
                profileName={store.profile.name}
                accounts={store.accounts}
                totalBalance={store.totalBalance}
                hideBalance={store.hideBalance}
                onToggleHideBalance={store.toggleHideBalance}
                monthIncome={store.monthSummary.income}
                monthExpense={store.monthSummary.expense}
                totalBudget={store.totalBudget}
                totalBudgetSpent={store.totalBudgetSpent}
                savingsPct={store.settings.savingsPct}
                payday={store.settings.payday}
                last7DaysSeries={store.last7DaysSeries}
                recentTransactions={store.transactions.slice(0, 6)}
                debtSummary={store.debtSummary}
                cardDesign={cardDesign}
                accentColor={currentAccent.color}
                isCompact={isFolded}
                config={glassConfig}
                tier={tier}
                onQuickAdd={(type, capture) => {
                  if (capture === 'voice') setActiveSheet('voice');
                  else if (capture === 'scan') setActiveSheet('scan');
                  else setAddTxState({ type });
                }}
                onNavigateTab={setActiveTab}
                onSelectAccount={handleSelectAccountFilter}
                onOpenBudget={() => setActiveSheet('budget')}
                onSelectTransaction={setSelectedTx}
              />
            )}

            {activeTab === 'activity' && (
              <TransactionsView
                transactions={store.transactions}
                accounts={store.accounts}
                hideBalance={store.hideBalance}
                accountFilter={accountFilter}
                onClearAccountFilter={() => setAccountFilter(null)}
                config={glassConfig}
                tier={tier}
                onQuickAdd={(type) => setAddTxState({ type })}
                onSelectTransaction={setSelectedTx}
              />
            )}

            {activeTab === 'stats' && (
              <RecapView
                transactions={store.transactions}
                hideBalance={store.hideBalance}
                accentColor={currentAccent.color}
                isCompact={isFolded}
                config={glassConfig}
                tier={tier}
              />
            )}

            {activeTab === 'pinjaman' && (
              <DebtsView
                debts={store.debts}
                hideBalance={store.hideBalance}
                isCompact={isFolded}
                config={glassConfig}
                tier={tier}
                onAddDebt={() => setDebtSheetState({})}
                onEditDebt={(debt) => setDebtSheetState({ editDebt: debt })}
                onOpenPayment={(debt) => setPayDebtTarget(debt)}
                onBack={() => setActiveTab('home')}
                onDeleteDebt={(id) => {
                  const target = store.debts.find((d) => d.id === id);
                  store.deleteDebt(id);
                  showToast(
                    'Catatan pinjaman dihapus',
                    target ? () => store.restoreDebt(target) : undefined
                  );
                }}
              />
            )}

            {activeTab === 'account' && (
              <AccountView
                profileName={store.profile.name}
                accounts={store.accounts}
                hideBalance={store.hideBalance}
                cardDesign={cardDesign}
                isCompact={isFolded}
                notificationCount={store.notifications.length}
                notificationRulesCount={store.notificationRules.length}
                blockedOtp={store.blockedOtp}
                templates={store.templates}
                subscriptions={store.subscriptions}
                debts={store.debts}
                lastSyncLabel={store.settings.lastSyncLabel}
                autoSync={store.settings.autoSync}
                config={glassConfig}
                tier={tier}
                onSelectAccount={handleSelectAccountFilter}
                onOpenAddAccount={() => setActiveSheet('addAccount')}
                onOpenNotifications={() => setActiveSheet('notifications')}
                onOpenNotificationRules={() => setActiveSheet('notificationRules')}
                onOpenSubscriptions={() => setActiveSheet('subscriptions')}
                onOpenTemplates={() => setActiveSheet('templates')}
                onOpenCloud={() => setActiveSheet('cloud')}
                onOpenData={() => setActiveSheet('data')}
                onOpenSettings={() => setActiveTab('settings')}
                onOpenPinjaman={() => setActiveTab('pinjaman')}
              />
            )}

            {activeTab === 'settings' && (
              <SettingsView
                profile={store.profile}
                settings={store.settings}
                onUpdateProfile={store.updateProfile}
                onUpdateSettings={store.updateSettings}
                totalBudget={store.totalBudget}
                transactionCount={store.transactions.length}
                cardDesign={cardDesign}
                onChangeCardDesign={setCardDesign}
                accentId={accentId}
                onChangeAccent={setAccentId}
                foldMode={foldMode}
                onChangeFoldMode={setFoldMode}
                themeMode={themeMode}
                onChangeThemeMode={setThemeMode}
                onBack={() => setActiveTab('account')}
                onOpenBudget={() => setActiveSheet('budget')}
                onOpenImportExcel={() => setActiveSheet('importExcel')}
                onExportExcel={() => {
                  exportExcelTransactions(store.transactions);
                  showToast('File Excel (.xlsx) diunduh');
                }}
                onExportJson={() => {
                  store.exportJsonBackup();
                  showToast('Backup JSON diunduh');
                }}
                onExportCsv={() => {
                  store.exportCsvTransactions();
                  showToast('File CSV transaksi diunduh');
                }}
                onResetAllData={() => {
                  store.resetAllData();
                  showToast('Semua data lokal berhasil dihapus');
                }}
                config={glassConfig}
                onChangeConfig={setGlassConfig}
                tier={tier}
                onChangeTier={setTier}
                backdropId={backdropId}
                onChangeBackdrop={setBackdropId}
                customBackdrop={customBackdrop}
                onChangeCustomBackdrop={(next) => {
                  setCustomBackdrop(next);
                  if (next) setBackdropId('custom');
                }}
              />
            )}
          </main>
        </div>
      </div>

      {/* Bottom Floating Clear Glass Dock + Detached 52px Catat Button (Folded / Standard) */}
      {!isUnfolded && (
        <div className="pointer-events-none fixed inset-x-0 bottom-[max(1rem,env(safe-area-inset-bottom))] z-40 flex justify-center px-3">
          <div
            className={`pointer-events-auto relative flex w-full items-center gap-2.5 ${
              isFolded ? 'max-w-[388px]' : 'max-w-[468px]'
            }`}
          >
            <div className="min-w-0 flex-1">
              <DraggableLiquidNavbar
                items={navItems}
                selectedIndex={selectedNavIndex >= 0 ? selectedNavIndex : 0}
                onSelect={handleSelectNavIndex}
                config={glassConfig}
                tier={tier}
                themeMode={themeMode}
                orientation="horizontal"
                showLabels={true}
                showPill={true}
                accentTextClass="text-white"
              />
            </div>

            <FloatingCatatButton
              config={glassConfig}
              tier={tier}
              themeMode={themeMode}
              accentColor={currentAccent.color}
              onClick={() => setAddTxState({ type: 'expense' })}
            />
          </div>
        </div>
      )}

      {/* Subtle Toast with Optional Undo */}
      {toastState && (
        <div className="fixed left-1/2 top-20 z-50 -translate-x-1/2 px-4">
          <LiquidGlassSurface
            config={{
              ...glassConfig,
              darkGlass: !isLight,
              frost: Math.max(4, glassConfig.frost),
              tintOpacity: isLight ? 0.92 : Math.max(0.55, glassConfig.tintOpacity),
            }}
            tier={tier}
            themeMode={themeMode}
            radius={999}
            interactive={false}
            className="flex items-center gap-3 px-4 py-2.5 text-xs font-semibold text-white"
          >
            <div className="flex items-center gap-2">
              <Check className="h-3.5 w-3.5 shrink-0 text-emerald-300" />
              <span className="whitespace-nowrap">{toastState.msg}</span>
            </div>
            {toastState.onUndo && (
              <button
                type="button"
                onClick={() => {
                  toastState.onUndo?.();
                  setToastState(null);
                  if (toastTimerRef.current !== null) {
                    window.clearTimeout(toastTimerRef.current);
                    toastTimerRef.current = null;
                  }
                }}
                className="inline-flex shrink-0 items-center gap-1 rounded-full border border-white/25 bg-white/15 px-2.5 py-1 text-[11px] font-bold text-sky-200 hover:bg-white/25"
              >
                <RotateCcw className="h-3 w-3" />
                Urungkan
              </button>
            )}
          </LiquidGlassSurface>
        </div>
      )}

      {/* ================= SHEETS ================= */}
      {addTxState && (
        <AddTransactionSheet
          initialType={addTxState.type}
          prefill={addTxState.prefill}
          editTransaction={addTxState.editTx}
          accounts={store.accounts}
          templates={store.templates}
          config={glassConfig}
          tier={tier}
          onClose={() => setAddTxState(null)}
          onOpenVoice={() => {
            setAddTxState(null);
            setActiveSheet('voice');
          }}
          onOpenScan={() => {
            setAddTxState(null);
            setActiveSheet('scan');
          }}
          onAddTemplate={(tpl) => {
            store.addTemplate(tpl);
            showToast(`Template "${tpl.name}" disimpan`);
          }}
          onUpdateTemplate={(id, patch) => {
            store.updateTemplate(id, patch);
            showToast('Template diperbarui');
          }}
          onDeleteTemplate={(id) => {
            const target = store.templates.find((t) => t.id === id);
            store.deleteTemplate(id);
            showToast(
              'Template dihapus',
              target ? () => store.restoreTemplate(target) : undefined
            );
          }}
          onSave={(payload, editId) => {
            if (editId) {
              store.updateTransaction(editId, payload);
              showToast('Transaksi diperbarui');
            } else if (payload.category === 'hutang') {
              // Catat ke buku pinjaman (DebtItem) selain transaksi pengeluaran
              store.addDebt({
                person: payload.name,
                direction: 'hutang',
                amount: payload.amount,
                dueDate: payload.date,
                note: payload.note,
              });
              store.addTransaction(payload);
              showToast('Pinjaman dicatat ke buku pinjaman');
            } else {
              store.addTransaction(payload);
              showToast(
                payload.type === 'transfer'
                  ? 'Transfer berhasil dicatat'
                  : payload.type === 'income'
                    ? 'Pemasukan tersimpan'
                    : 'Pengeluaran tersimpan'
              );
            }
          }}
        />
      )}

      {activeSheet === 'voice' && (
        <VoiceCaptureSheet
          accounts={store.accounts}
          templates={store.templates}
          config={glassConfig}
          tier={tier}
          onClose={() => setActiveSheet(null)}
          onAddTemplate={(tpl) => {
            store.addTemplate(tpl);
            showToast(`Template "${tpl.name}" disimpan`);
          }}
          onUpdateTemplate={(id, patch) => {
            store.updateTemplate(id, patch);
            showToast('Template diperbarui');
          }}
          onDeleteTemplate={(id) => {
            const target = store.templates.find((t) => t.id === id);
            store.deleteTemplate(id);
            showToast(
              'Template dihapus',
              target ? () => store.restoreTemplate(target) : undefined
            );
          }}
          onApply={(prefill) => {
            setActiveSheet(null);
            setAddTxState({ type: prefill.type, prefill });
          }}
        />
      )}

      {activeSheet === 'scan' && (
        <ReceiptScanSheet
          accounts={store.accounts}
          templates={store.templates}
          config={glassConfig}
          tier={tier}
          onClose={() => setActiveSheet(null)}
          onAddTemplate={(tpl) => {
            store.addTemplate(tpl);
            showToast(`Template "${tpl.name}" disimpan`);
          }}
          onUpdateTemplate={(id, patch) => {
            store.updateTemplate(id, patch);
            showToast('Template diperbarui');
          }}
          onDeleteTemplate={(id) => {
            const target = store.templates.find((t) => t.id === id);
            store.deleteTemplate(id);
            showToast(
              'Template dihapus',
              target ? () => store.restoreTemplate(target) : undefined
            );
          }}
          onApply={(prefill) => {
            setActiveSheet(null);
            setAddTxState({ type: prefill.type, prefill });
          }}
        />
      )}

      {selectedTx && (
        <TransactionDetailSheet
          transaction={selectedTx}
          accounts={store.accounts}
          config={glassConfig}
          tier={tier}
          onClose={() => setSelectedTx(null)}
          onEdit={(tx) => setAddTxState({ type: tx.type, editTx: tx })}
          onDelete={(id) => {
            const target = store.transactions.find((t) => t.id === id);
            store.deleteTransaction(id);
            showToast(
              'Transaksi dihapus',
              target ? () => store.restoreTransaction(target) : undefined
            );
          }}
        />
      )}

      {debtSheetState && (
        <DebtSheet
          editDebt={debtSheetState.editDebt}
          config={glassConfig}
          tier={tier}
          onClose={() => setDebtSheetState(null)}
          onSave={(payload, editId) => {
            if (editId) {
              store.updateDebt(editId, payload);
              showToast('Catatan pinjaman diperbarui');
            } else {
              store.addDebt(payload);
              showToast('Catatan pinjaman tersimpan');
            }
          }}
        />
      )}

      {payDebtTarget && (
        <DebtPaymentSheet
          debt={payDebtTarget}
          accounts={store.accounts}
          config={glassConfig}
          tier={tier}
          onClose={() => setPayDebtTarget(null)}
          onPay={(id, amount, syncCash, accId) => {
            store.settleDebt(id, amount, syncCash, accId);
            showToast(
              syncCash ? 'Pembayaran dicatat & masuk ke kas' : 'Pembayaran pinjaman dicatat'
            );
          }}
        />
      )}

      {activeSheet === 'budget' && (
        <BudgetSheet
          budgets={store.budgets}
          spentByCategory={store.monthSummary.byCategory}
          monthlyIncomeTarget={store.profile.incomeTarget}
          savingsPct={store.settings.savingsPct}
          payday={store.settings.payday}
          config={glassConfig}
          tier={tier}
          onClose={() => setActiveSheet(null)}
          onUpdateBudget={store.updateBudget}
          onApplyPreset={(inc, pct) => {
            store.applyBudgetPreset503020(inc, pct);
            showToast(`Rencana budget (tabung ${pct}%) diterapkan`);
          }}
          onUpdatePayday={(payday) => store.updateSettings({ payday })}
        />
      )}

      {(activeSheet === 'notifications' || activeSheet === 'notificationRules') && (
        <NotificationInboxSheet
          notifications={store.notifications}
          notificationRules={store.notificationRules}
          blockedOtp={store.blockedOtp}
          accounts={store.accounts}
          config={glassConfig}
          tier={tier}
          onClose={() => setActiveSheet(null)}
          onRecord={(id) => {
            store.recordNotificationAsTx(id);
            showToast('Transaksi dari notifikasi dicatat');
          }}
          onDismiss={(id) => {
            store.dismissNotification(id);
            showToast('Notifikasi diabaikan');
          }}
          onUpdate={store.updateNotification}
          onLoadPending={store.loadPendingNotifications}
          onAddRule={(r) => {
            store.addNotificationRule(r);
            showToast('Aturan otomatis disimpan');
          }}
          onUpdateRule={(id, p) => {
            store.updateNotificationRule(id, p);
            showToast('Aturan otomatis diperbarui');
          }}
          onDeleteRule={(id) => {
            store.deleteNotificationRule(id);
            showToast('Aturan otomatis dihapus');
          }}
          initialShowRules={activeSheet === 'notificationRules'}
          rulesOnly={activeSheet === 'notificationRules'}
        />
      )}

      {activeSheet === 'subscriptions' && (
        <SubscriptionsSheet
          subscriptions={store.subscriptions}
          accounts={store.accounts}
          config={glassConfig}
          tier={tier}
          onClose={() => setActiveSheet(null)}
          onAdd={(s) => {
            store.addSubscription(s);
            showToast('Pengingat langganan ditambahkan');
          }}
          onToggle={store.toggleSubscription}
          onDelete={(id) => {
            const target = store.subscriptions.find((s) => s.id === id);
            store.deleteSubscription(id);
            showToast(
              'Langganan dihapus',
              target ? () => store.restoreSubscription(target) : undefined
            );
          }}
        />
      )}

      {activeSheet === 'templates' && (
        <TemplatesSheet
          templates={store.templates}
          accounts={store.accounts}
          config={glassConfig}
          tier={tier}
          onClose={() => setActiveSheet(null)}
          onAdd={(t) => {
            store.addTemplate(t);
            showToast('Template ditambahkan');
          }}
          onUpdate={(id, patch) => {
            store.updateTemplate(id, patch);
            showToast('Template diperbarui');
          }}
          onDelete={(id) => {
            const target = store.templates.find((t) => t.id === id);
            store.deleteTemplate(id);
            showToast(
              'Template dihapus',
              target ? () => store.restoreTemplate(target) : undefined
            );
          }}
        />
      )}

      {activeSheet === 'addAccount' && (
        <AddAccountSheet
          config={glassConfig}
          tier={tier}
          onClose={() => setActiveSheet(null)}
          onSave={(p) => {
            store.addAccount(p);
            showToast(`Akun ${p.bank} berhasil ditambahkan`);
          }}
        />
      )}

      {activeSheet === 'cloud' && (
        <CloudSyncSheet
          cloud={store.settings.cloud}
          lastSyncLabel={store.settings.lastSyncLabel}
          backupState={store.getBackupState()}
          config={glassConfig}
          tier={tier}
          onClose={() => setActiveSheet(null)}
          onUpdateCloud={store.updateCloudSettings}
          onRestoreData={store.restoreCloudData}
          onNotify={(msg) => showToast(msg)}
        />
      )}

      {activeSheet === 'importExcel' && (
        <ImportExcelSheet
          accounts={store.accounts}
          config={glassConfig}
          tier={tier}
          onClose={() => setActiveSheet(null)}
          onImport={(items, skipDuplicates) => {
            const res = store.importTransactions(items, skipDuplicates);
            if (res.addedIds.length === 0) {
              showToast(
                res.skipped > 0
                  ? `${res.skipped} baris duplikat dilewati`
                  : 'Tidak ada baris baru untuk diimpor'
              );
              return;
            }
            const msg =
              res.skipped > 0
                ? `${res.addedIds.length} transaksi diimpor (${res.skipped} duplikat dilewati)`
                : `${res.addedIds.length} transaksi diimpor`;
            showToast(msg, () => store.removeTransactionsByIds(res.addedIds));
          }}
        />
      )}

      {activeSheet === 'data' && (
        <DataExportSheet
          transactionCount={store.transactions.length}
          config={glassConfig}
          tier={tier}
          onClose={() => setActiveSheet(null)}
          onOpenImportExcel={() => setActiveSheet('importExcel')}
          onExportExcel={() => {
            exportExcelTransactions(store.transactions);
            showToast('File Excel (.xlsx) diunduh');
          }}
          onExportCsv={() => {
            store.exportCsvTransactions();
            showToast('File CSV mutasi diunduh');
          }}
          onExportJson={() => {
            store.exportJsonBackup();
            showToast('Backup JSON diunduh');
          }}
          onResetAllData={() => {
            store.resetAllData();
            showToast('Semua data lokal berhasil dihapus');
          }}
        />
      )}
      </div>
    </ThemeModeProvider>
  );
}
