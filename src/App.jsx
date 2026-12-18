import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { Plus } from "lucide-react";
import AddTransactionSheet from "./components/AddTransactionSheet";
import BottomNav from "./components/BottomNav";
import BudgetSheet from "./components/BudgetSheet";
import SubscriptionsSheet from "./components/SubscriptionsSheet";
import NotificationInboxSheet from "./components/NotificationInboxSheet";
import Budgets from "./components/Budgets";
import CloudSheet from "./components/CloudSheet";
import DataSheet from "./components/DataSheet";
import Debts from "./components/Debts";
import DetailSheet from "./components/DetailSheet";
import ExportSheet from "./components/ExportSheet";
import ImportCsvSheet from "./components/ImportCsvSheet";
import ImportRekapSheet from "./components/ImportRekapSheet";
import RekapKasSheet from "./components/RekapKasSheet";
import Overview from "./components/Overview";
import Recap from "./components/Recap";
import Settings from "./components/Settings";
import StatusBar from "./components/StatusBar";
import Toast from "./components/Toast";
import Transactions from "./components/Transactions";
import WalletCardSheet from "./components/WalletCardSheet";
import { consumeBackHandler } from "./lib/backStack";
import { useFinance } from "./lib/store";
import { accentPalettes } from "./data";
import { formatRupiah } from "./lib/format";
import { DEBT_DIRECTIONS } from "./lib/debts";

const TAB_ORDER = ["overview", "transactions", "recap", "debts", "settings"];

export default function App() {
  const { deleteTransaction, settings } = useFinance();
  const [activeTab, setActiveTab] = useState("overview");
  const activeTabRef = useRef("overview");
  const tabHistoryRef = useRef([]);
  const tabDirRef = useRef(1);
  const prevTabRef = useRef("overview");
  const changeTab = useCallback((next, recordHistory = true) => {
    const current = activeTabRef.current;
    if (next === current) return;
    if (recordHistory) {
      tabHistoryRef.current = [...tabHistoryRef.current.slice(-19), current];
    }
    const prevIdx = TAB_ORDER.indexOf(prevTabRef.current);
    const nextIdx = TAB_ORDER.indexOf(next);
    tabDirRef.current = nextIdx >= prevIdx ? 1 : -1;
    prevTabRef.current = next;
    activeTabRef.current = next;
    setActiveTab(next);
  }, []);
  const [showBalance, setShowBalance] = useState(true);
  const [selectedTransaction, setSelectedTransaction] = useState(null);
  const [toast, setToast] = useState(null);
  const [transactionFilter, setTransactionFilter] = useState("semua");
  const [searchQuery, setSearchQuery] = useState("");
  const [addSheet, setAddSheet] = useState({ open: false, type: "expense" });
  const [walletOpen, setWalletOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [rekapImportOpen, setRekapImportOpen] = useState(false);
  const [rekapOpen, setRekapOpen] = useState(false);
  const [dataOpen, setDataOpen] = useState(false);
  const [budgetOpen, setBudgetOpen] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);
  const [cloudOpen, setCloudOpen] = useState(false);
  const [subsOpen, setSubsOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const scrollRef = useRef(null);
  const pendingScrollRef = useRef(null);
  const isNative =
    typeof window !== "undefined" &&
    (Boolean(window.Capacitor?.isNativePlatform?.()) ||
      Boolean(window.matchMedia?.("(display-mode: standalone)").matches) ||
      Boolean(window.navigator?.standalone));
  const [wide, setWide] = useState(
    () =>
      typeof window !== "undefined" &&
      window.matchMedia("(min-width: 720px)").matches,
  );

  useEffect(() => {
    const query = window.matchMedia("(min-width: 720px)");
    function handleChange(event) {
      pendingScrollRef.current = scrollRef.current?.scrollTop ?? null;
      setWide(event.matches);
    }
    if (query.addEventListener) query.addEventListener("change", handleChange);
    else query.addListener(handleChange);
    return () => {
      if (query.removeEventListener)
        query.removeEventListener("change", handleChange);
      else query.removeListener(handleChange);
    };
  }, []);

  const [foldMotion, setFoldMotion] = useState("");
  const firstWideRef = useRef(true);

  useEffect(() => {
    if (firstWideRef.current) {
      firstWideRef.current = false;
      return undefined;
    }
    setFoldMotion(wide ? "open" : "close");
    const timer = window.setTimeout(() => setFoldMotion(""), 720);
    return () => window.clearTimeout(timer);
  }, [wide]);

  useLayoutEffect(() => {
    if (pendingScrollRef.current === null) return;
    const position = pendingScrollRef.current;
    pendingScrollRef.current = null;
    requestAnimationFrame(() => {
      if (scrollRef.current) scrollRef.current.scrollTop = position;
    });
  }, [wide]);

  const notify = useCallback((message) => {
    setToast({ id: Date.now(), message });
  }, []);

  useEffect(() => {
    const root = document.documentElement;
    const theme = settings?.theme === "light" ? "light" : "dark";
    root.setAttribute("data-theme", theme);
    const palette = accentPalettes[settings?.accent] ?? accentPalettes.glacier;
    const isLight = theme === "light";
    const accentColor = isLight ? palette.lightColor : palette.color;
    root.style.setProperty("--color-glacier", accentColor);
    root.style.setProperty("--accent", accentColor);
    root.style.setProperty(
      "--accent-soft",
      isLight ? palette.lightSoft : palette.soft,
    );
    root.style.setProperty(
      "--accent-contrast",
      isLight ? "#FFFFFF" : palette.contrast,
    );
  }, [settings?.theme, settings?.accent]);

  useEffect(() => {
    const selector = '.surface, .glass-dock, .glass-panel, .liquid-glass, .bank-card';
    function update(el, clientX, clientY) {
      const rect = el.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      const x = ((clientX - rect.left) / rect.width) * 100;
      const y = ((clientY - rect.top) / rect.height) * 100;
      el.style.setProperty('--lg-pointer-x', `${x.toFixed(1)}%`);
      el.style.setProperty('--lg-pointer-y', `${y.toFixed(1)}%`);
    }
    function onMove(e) {
      const t = e.target;
      if (!(t instanceof Element)) return;
      const el = t.closest(selector);
      if (el) update(el, e.clientX, e.clientY);
    }
    window.addEventListener('pointermove', onMove, { passive: true });
    return () => window.removeEventListener('pointermove', onMove);
  }, []);

  const closeDetail = useCallback(() => {
    setSelectedTransaction(null);
  }, []);

  useEffect(() => {
    if (!toast) return undefined;
    const timer = window.setTimeout(() => setToast(null), 2600);
    return () => window.clearTimeout(timer);
  }, [toast]);

  useEffect(() => {
    if (scrollRef.current) scrollRef.current.scrollTop = 0;
  }, [activeTab]);

  // Gestur/tombol kembali: tutup sheet teratas, lalu mundur ke tab
  // sebelumnya, lalu ke Beranda. Di Beranda (tanpa sheet) kembali
  // mengembalikan false agar pemanggil bisa keluar dari aplikasi.
  const handleBackPress = useCallback(() => {
    if (consumeBackHandler()) return true;

    const current = activeTabRef.current;
    const history = tabHistoryRef.current;
    while (history.length > 0) {
      const previous = history.pop();
      if (previous !== current) {
        changeTab(previous, false);
        return true;
      }
    }

    if (current !== "overview") {
      changeTab("overview", false);
      return true;
    }

    return false;
  }, [changeTab]);

  useEffect(() => {
    let cancelled = false;
    let removeNativeListener = null;
    let removePopStateListener = null;

    const isNativePlatform = Boolean(
      typeof window !== "undefined" && window.Capacitor?.isNativePlatform?.(),
    );

    if (!isNativePlatform && typeof window !== "undefined") {
      // Web/PWA: jaga satu entri riwayat agar Back bisa dicegat.
      window.history.pushState({ zhkasRoot: true }, "");
      const onPopState = () => {
        if (handleBackPress()) {
          window.history.pushState({ zhkasRoot: true }, "");
        }
      };
      window.addEventListener("popstate", onPopState);
      removePopStateListener = () =>
        window.removeEventListener("popstate", onPopState);
    } else {
      (async () => {
        try {
          const { App: CapacitorApp } = await import("@capacitor/app");
          const handle = await CapacitorApp.addListener("backButton", () => {
            if (!handleBackPress()) CapacitorApp.exitApp();
          });
          if (cancelled) {
            handle.remove?.();
            return;
          }
          removeNativeListener = handle;
        } catch {
          // Plugin App tidak tersedia; gestur kembali mengikuti
          // perilaku bawaan WebView/Capacitor.
        }
      })();
    }

    return () => {
      cancelled = true;
      removeNativeListener?.remove?.();
      removePopStateListener?.();
    };
  }, [handleBackPress]);

  function navigate(tab) {
    if (tab === activeTab && scrollRef.current) {
      scrollRef.current.scrollTo({ top: 0, behavior: "smooth" });
      return;
    }
    changeTab(tab);
  }

  function openCategory(category) {
    setTransactionFilter(category);
    setSearchQuery("");
    changeTab("transactions");
  }

  function showAllTransactions() {
    setTransactionFilter("semua");
    setSearchQuery("");
    changeTab("transactions");
  }

  const openAddSheet = useCallback((type = "expense", prefill = null) => {
    setSelectedTransaction(null);
    setAddSheet({ open: true, type, transaction: null, prefill });
  }, []);

  const openEditSheet = useCallback((transaction) => {
    setSelectedTransaction(null);
    setAddSheet({
      open: true,
      type: transaction?.type === "income" ? "income" : "expense",
      transaction: transaction ?? null,
    });
  }, []);

  const closeAddSheet = useCallback(() => {
    setAddSheet((current) => ({ ...current, open: false, transaction: null, prefill: null }));
  }, []);

  const openImportSheet = useCallback(() => {
    setSelectedTransaction(null);
    setAddSheet((current) => ({ ...current, open: false }));
    setImportOpen(true);
  }, []);

  const openRekapImport = useCallback(() => {
    setSelectedTransaction(null);
    setAddSheet((current) => ({ ...current, open: false }));
    setImportOpen(false);
    setDataOpen(false);
    setBudgetOpen(false);
    setExportOpen(false);
    setCloudOpen(false);
    setRekapImportOpen(true);
  }, []);

  const openDataSheet = useCallback(() => {
    setSelectedTransaction(null);
    setAddSheet((current) => ({ ...current, open: false }));
    setImportOpen(false);
    setDataOpen(true);
  }, []);

  const openExportSheet = useCallback(() => {
    setSelectedTransaction(null);
    setExportOpen(true);
  }, []);

  const openCloudSheet = useCallback(() => {
    setSelectedTransaction(null);
    setCloudOpen(true);
  }, []);

  const openSubsSheet = useCallback(() => {
    setSelectedTransaction(null);
    setSubsOpen(true);
  }, []);

  const openNotifSheet = useCallback(() => {
    setSelectedTransaction(null);
    setNotifOpen(true);
  }, []);

  function handleTransactionSaved(transaction) {
    closeAddSheet();
    notify(
      `${transaction.name} tersimpan · ${transaction.type === "income" ? "+" : "−"}${formatRupiah(transaction.amount)}`,
    );
  }

  function handleTransactionUpdated(transaction) {
    closeAddSheet();
    notify(
      `${transaction.name} diperbarui · ${transaction.type === "income" ? "+" : "−"}${formatRupiah(transaction.amount)}`,
    );
  }

  function handleDebtSaved(debt) {
    closeAddSheet();
    const meta = DEBT_DIRECTIONS[debt.direction];
    notify(
      `${meta.label} ${debt.counterparty} ${formatRupiah(debt.amount)} dicatat${debt.cashRecorded ? " · saldo disesuaikan." : " · sumber dana diatur nanti."}`,
    );
  }

  const openAccountSettings = useCallback(() => {
    setWalletOpen(true);
    changeTab("settings");
  }, [changeTab]);

  const openWalletOnly = useCallback(() => {
    setWalletOpen(true);
  }, []);

  function handleDeleteTransaction(id) {
    const transaction = selectedTransaction;
    deleteTransaction(id);
    setSelectedTransaction(null);
    notify(`${transaction?.name ?? "Transaksi"} dihapus dari perangkat ini.`);
  }

  function handleBudgetSaved(message) {
    notify(message);
  }

  return (
    <div
      className={`relative flex zhkas-app-shell w-full items-center justify-center overflow-hidden bg-[#03060B] text-white sm:p-4 ${
        wide ? "zhkas-wide items-stretch" : ""
      }`}
    >
      <DesktopBackdrop />

      <div
        className={
          wide
            ? "relative h-full w-full max-w-[1600px]"
            : "relative zhkas-phone-frame h-full w-full sm:w-[432px] sm:rounded-[47px] sm:bg-[linear-gradient(155deg,rgba(255,255,255,0.16),rgba(255,255,255,0.025)_38%,rgba(255,255,255,0.08))] sm:p-px sm:shadow-[0_55px_140px_-35px_rgba(0,0,0,0.95),0_0_80px_rgba(62,142,210,0.06)]"
        }
      >
        <div
          className={`relative flex h-full w-full flex-col overflow-hidden bg-[#060A12] ${
            wide ? "" : "sm:rounded-[46px]"
          }`}
        >
          <div
            aria-hidden="true"
            className="app-ambient-bg pointer-events-none absolute inset-0 z-0 bg-[radial-gradient(ellipse_70%_45%_at_50%_-8%,rgba(120,190,255,0.28),rgba(70,140,255,0.08)_42%,transparent_72%),radial-gradient(circle_at_18%_28%,rgba(103,228,184,0.10),transparent_28%),radial-gradient(circle_at_82%_72%,rgba(255,190,120,0.08),transparent_26%),linear-gradient(180deg,#07111d_0%,#050a14_45%,#04070d_100%)]"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -top-24 left-[-10%] z-0 h-[320px] w-[320px] rounded-full bg-[radial-gradient(circle_at_30%_30%,rgba(255,255,255,0.22),rgba(155,217,255,0.10)_28%,transparent_68%)] blur-2xl"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute top-[28%] right-[-8%] z-0 h-[260px] w-[260px] rounded-full bg-[radial-gradient(circle_at_30%_30%,rgba(255,255,255,0.14),rgba(103,228,184,0.10)_30%,transparent_70%)] blur-2xl"
          />
          <div
            aria-hidden="true"
            className="app-ambient-grid pointer-events-none absolute inset-0 z-0 opacity-[0.10] [background-image:linear-gradient(rgba(255,255,255,.05)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,.05)_1px,transparent_1px)] [background-size:52px_52px] [mask-image:linear-gradient(to_bottom,black,transparent_68%)]"
          />

          {isNative && (
            <div
              aria-hidden="true"
              className="native-top-space shrink-0"
              style={{ height: "max(env(safe-area-inset-top, 0px), 28px)" }}
            />
          )}
          {!isNative && <StatusBar />}
          <div
            aria-hidden="true"
            className="top-shade pointer-events-none absolute inset-x-0 top-0 z-0 h-[84px] bg-[linear-gradient(to_bottom,rgba(5,10,18,0.92)_0%,rgba(5,10,18,0.55)_46%,transparent_100%)]"
          />

          <div
            ref={scrollRef}
            className="app-scroll relative z-10 flex-1 overflow-y-auto overscroll-contain"
          >
            <div key={activeTab} className={`min-h-full pb-32 ${tabDirRef.current >= 0 ? "tab-slide-right" : "tab-slide-left"}`}>
              {activeTab === "overview" && (
                <Overview
                  showBalance={showBalance}
                  onToggleBalance={() => setShowBalance((current) => !current)}
                  onNavigate={navigate}
                  onAddTransaction={openAddSheet}
                  onImportCsv={openImportSheet}
                  onOpenData={openDataSheet}
                  onOpenAccountSettings={openAccountSettings}
                  onOpenExport={openExportSheet}
                  onOpenCloud={openCloudSheet}
                  onOpenSubs={openSubsSheet}
                  onOpenNotif={openNotifSheet}
                  onNotify={notify}
                  onSelectTransaction={setSelectedTransaction}
                  onShowAllTransactions={showAllTransactions}
                />
              )}
              {activeTab === "transactions" && (
                <Transactions
                  activeFilter={transactionFilter}
                  onFilterChange={setTransactionFilter}
                  searchQuery={searchQuery}
                  onSearchChange={setSearchQuery}
                  onSelectTransaction={setSelectedTransaction}
                  onImportRekap={openRekapImport}
                />
              )}
              {activeTab === "recap" && (
                <Recap
                  onOpenExport={openExportSheet}
                  onOpenRekap={() => setRekapOpen(true)}
                  onNotify={notify}
                />
              )}
              {activeTab === "debts" && <Debts onNotify={notify} />}
              {activeTab === "budgets" && (
                <Budgets
                  onOpenCategory={openCategory}
                  onOpenBudget={() => setBudgetOpen(true)}
                  onNotify={notify}
                  onCatatFixed={(item) =>
                    openAddSheet("expense", {
                      name: item.name,
                      amount: item.amount,
                      category: item.category,
                    })
                  }
                />
              )}
              {activeTab === "settings" && (
                <Settings
                  onOpenData={openDataSheet}
                  onOpenExport={openExportSheet}
                  onOpenCloud={openCloudSheet}
                  onOpenSubs={openSubsSheet}
                  onOpenNotif={openNotifSheet}
                  onOpenWallet={openWalletOnly}
                  onNavigate={navigate}
                  onNotify={notify}
                />
              )}
            </div>
          </div>

          <div className="nav-dock pointer-events-none absolute inset-x-0 bottom-0 z-40 bg-gradient-to-t from-[rgba(4,7,13,0.82)] via-[rgba(4,7,13,0.30)] to-transparent px-4 pb-[calc(env(safe-area-inset-bottom)+14px)] pt-10">
            <div className="pointer-events-auto">
              <BottomNav
                activeTab={activeTab}
                onChange={navigate}
                wide={wide}
              />
            </div>
          </div>

          <button
            type="button"
            onClick={() => openAddSheet("expense")}
            aria-label="Catat transaksi baru"
            className="add-fab accent-fab absolute bottom-[calc(env(safe-area-inset-bottom)+96px)] right-5 z-50 grid h-12 w-12 place-items-center rounded-full transition active:scale-95"
          >
            <Plus size={21} strokeWidth={2.4} />
          </button>

          {foldMotion && (
            <div
              aria-hidden="true"
              className={`fold-transition fold-${foldMotion}`}
            >
              <span className="fold-half fold-left" />
              <span className="fold-half fold-right" />
              <span className="fold-crease" />
            </div>
          )}

          <Toast toast={toast} />
          <DetailSheet
            transaction={selectedTransaction}
            onClose={closeDetail}
            onDelete={handleDeleteTransaction}
            onEdit={openEditSheet}
            onNotify={notify}
          />
          <AddTransactionSheet
            open={addSheet.open}
            initialType={addSheet.type}
            initialPrefill={addSheet.prefill ?? null}
            editingTransaction={addSheet.transaction ?? null}
            onClose={closeAddSheet}
            onSaved={handleTransactionSaved}
            onUpdated={handleTransactionUpdated}
            onDebtSaved={handleDebtSaved}
            onOpenAccountSettings={openWalletOnly}
          />
          <ImportCsvSheet
            open={importOpen}
            onClose={() => setImportOpen(false)}
          />
          <ImportRekapSheet
            open={rekapImportOpen}
            onClose={() => setRekapImportOpen(false)}
          />
          <RekapKasSheet
            open={rekapOpen}
            onClose={() => setRekapOpen(false)}
            onNotify={notify}
          />
          <DataSheet open={dataOpen} onClose={() => setDataOpen(false)} />
          <BudgetSheet
            open={budgetOpen}
            onClose={() => setBudgetOpen(false)}
            onSaved={handleBudgetSaved}
          />
          <ExportSheet
            open={exportOpen}
            onClose={() => setExportOpen(false)}
            onNotify={notify}
          />
          <CloudSheet
            open={cloudOpen}
            onClose={() => setCloudOpen(false)}
            onNotify={notify}
          />
          <SubscriptionsSheet
            open={subsOpen}
            onClose={() => setSubsOpen(false)}
            onSaved={(msg) => notify(msg)}
          />
          <NotificationInboxSheet
            open={notifOpen}
            onClose={() => setNotifOpen(false)}
            onNotify={notify}
            onImport={(item) => {
              setNotifOpen(false);
              openAddSheet(item.direction === "income" ? "income" : "expense", {
                name: item.name || "",
                amount: item.amount || 0,
                category: item.direction === "income" ? "pemasukan" : undefined,
                account: item.account || "",
                note: `Dari notifikasi ${item.sourceLabel || ""}`.trim(),
              });
            }}
          />
          <WalletCardSheet
            open={walletOpen}
            onClose={() => setWalletOpen(false)}
            onNotify={notify}
          />
        </div>
      </div>

      <div className="pointer-events-none absolute bottom-10 left-12 hidden 2xl:block">
        <p className="text-[10.5px] font-semibold uppercase tracking-[0.28em] text-white/30">
          ZhKas / Personal finance
        </p>
        <p className="mt-2 text-[11px] font-light text-white/20">
          Uang rapi. Pikiran tenang.
        </p>
      </div>
      <div className="pointer-events-none absolute right-12 top-12 hidden text-right 2xl:block">
        <p className="text-[10.5px] font-semibold uppercase tracking-[0.26em] text-white/25">
          Rp · 33 days · Glacier
        </p>
        <p className="mt-2 text-[11px] font-light text-white/20">
          Concept prototype · 2026
        </p>
      </div>
    </div>
  );
}

function DesktopBackdrop() {
  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-0">
      <div className="app-ambient-bg absolute inset-0 bg-[radial-gradient(circle_at_50%_38%,rgba(47,118,184,0.12),transparent_38%),radial-gradient(circle_at_78%_84%,rgba(89,199,244,0.055),transparent_28%),radial-gradient(circle_at_18%_18%,rgba(76,132,226,0.055),transparent_30%)]" />
      <div className="desktop-grid absolute inset-0" />
      <div className="orb-float absolute left-[calc(50%-410px)] top-[14%] h-64 w-64 rounded-full bg-sky-400/[0.07] blur-[100px]" />
      <div
        className="orb-float absolute bottom-[7%] right-[calc(50%-420px)] h-72 w-72 rounded-full bg-[#5BC8FF]/[0.05] blur-[110px]"
        style={{ animationDelay: "-4s" }}
      />
      <div className="absolute left-1/2 top-1/2 h-[720px] w-[720px] -translate-x-1/2 -translate-y-1/2 rounded-full border border-white/[0.025]" />
      <div className="absolute left-1/2 top-1/2 h-[560px] w-[560px] -translate-x-1/2 -translate-y-1/2 rounded-full border border-white/[0.035]" />
    </div>
  );
}
