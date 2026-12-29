import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AppSettings,
  BankAccount,
  BUDGET_CATEGORY_KEYS,
  BudgetCategoryKey,
  CategoryKey,
  CloudSettings,
  DebtDirection,
  DebtItem,
  DEFAULT_BUDGETS,
  DEFAULT_CLOUD_SETTINGS,
  DEFAULT_PROFILE,
  DEFAULT_SETTINGS,
  INITIAL_ACCOUNTS,
  LEGACY_DEMO_ACCOUNTS,
  NotificationCandidate,
  NotificationRule,
  PosTemplate,
  SubscriptionItem,
  TransactionItem,
  TransactionType,
  UserProfile,
} from '../data/zhkasData';
import { BackupState, formatCloudDate } from './cloud';
import { sameLocalDay } from './format';
import {
  clearPendingNotificationItems,
  dismissNotificationItem,
  getPendingNotificationItems,
} from './notificationCapture';
import { DEFAULT_NOTIFICATION_RULES, evaluateNotification } from './notificationRules';
import { normalizePosTemplate, normalizePosTemplates } from './templateUtils';

const STORAGE_KEY = 'zhkas_app_state_v1';

interface PersistedState {
  accounts: BankAccount[];
  transactions: TransactionItem[];
  debts: DebtItem[];
  templates: PosTemplate[];
  subscriptions: SubscriptionItem[];
  notifications: NotificationCandidate[];
  notificationRules: NotificationRule[];
  blockedOtp: number;
  budgets: Record<BudgetCategoryKey, number>;
  profile: UserProfile;
  settings: AppSettings;
  hideBalance: boolean;
}

function createInitialState(): PersistedState {
  return {
    accounts: INITIAL_ACCOUNTS.map((a) => ({ ...a })),
    transactions: [],
    debts: [],
    templates: [],
    subscriptions: [],
    notifications: [],
    notificationRules: DEFAULT_NOTIFICATION_RULES.map((r) => ({ ...r })),
    blockedOtp: 0,
    budgets: { ...DEFAULT_BUDGETS },
    profile: { ...DEFAULT_PROFILE },
    settings: { ...DEFAULT_SETTINGS },
    hideBalance: false,
  };
}

function isLegacyDemoAccount(account: BankAccount): boolean {
  return LEGACY_DEMO_ACCOUNTS.some(
    (demo) => demo.id === account.id && demo.bank === account.bank
  );
}

/** Buang dompet demo lama yang tidak dipakai transaksi apa pun. */
function stripLegacyDemoAccounts(
  accounts: BankAccount[],
  transactions: TransactionItem[]
): BankAccount[] {
  const usedIds = new Set<string>();
  for (const tx of transactions) {
    if (tx.accountId) usedIds.add(tx.accountId);
    if (tx.toAccountId) usedIds.add(tx.toAccountId);
  }
  return accounts.filter((acc) => !isLegacyDemoAccount(acc) || usedIds.has(acc.id));
}

function loadState(): PersistedState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<PersistedState>;
      if (Array.isArray(parsed.transactions) && parsed.budgets && parsed.profile) {
        const mergedSettings = { ...DEFAULT_SETTINGS, ...(parsed.settings ?? {}) };
        const cloud: CloudSettings = {
          ...DEFAULT_CLOUD_SETTINGS,
          ...(parsed.settings?.cloud ?? {}),
        };
        const settings: AppSettings = {
          ...mergedSettings,
          cloud,
          autoSync: cloud.syncMode === 'auto',
          lastSyncLabel: cloud.lastSyncAt
            ? formatCloudDate(cloud.lastSyncAt)
            : mergedSettings.lastSyncLabel,
        };
        // State lama bisa menyimpan appLock tanpa PIN (toggle lama tidak berfungsi).
        // Jangan kunci pengguna tanpa PIN yang valid.
        if (settings.appLock && !settings.appLockPinHash) {
          settings.appLock = false;
        }
        const storedAccounts = Array.isArray(parsed.accounts) ? parsed.accounts : [];
        return {
          accounts: stripLegacyDemoAccounts(storedAccounts, parsed.transactions),
          transactions: parsed.transactions,
          debts: Array.isArray(parsed.debts) ? parsed.debts : [],
          templates: normalizePosTemplates(parsed.templates),
          subscriptions: Array.isArray(parsed.subscriptions) ? parsed.subscriptions : [],
          notifications: Array.isArray(parsed.notifications) ? parsed.notifications : [],
          notificationRules: Array.isArray(parsed.notificationRules)
            ? parsed.notificationRules
            : DEFAULT_NOTIFICATION_RULES.map((r) => ({ ...r })),
          blockedOtp: typeof parsed.blockedOtp === 'number' ? parsed.blockedOtp : 0,
          budgets: { ...DEFAULT_BUDGETS, ...parsed.budgets },
          profile: { ...DEFAULT_PROFILE, ...parsed.profile },
          settings,
          // "Sembunyikan nominal saat baru dibuka" berlaku di setiap sesi baru.
          hideBalance: settings.hideOnOpen ? true : Boolean(parsed.hideBalance),
        };
      }
    }
  } catch {
    // Fallback to clean starter state
  }
  return createInitialState();
}

export interface NewTransactionPayload {
  name: string;
  type: TransactionType;
  category: CategoryKey;
  amount: number;
  accountId: string; // 'later' allowed
  toAccountId?: string;
  debtId?: string;
  date: string;
  note?: string;
}

export interface NewDebtPayload {
  person: string;
  direction: DebtDirection;
  amount: number;
  dueDate: string;
  note?: string;
}

export interface NewAccountPayload {
  bank: string;
  kind: string;
  cardType: string;
  initialBalance: number;
  network: string;
  theme: 'midnight' | 'ocean' | 'indigo';
}

const ACCOUNT_THEME_STYLES: Record<
  NewAccountPayload['theme'],
  { gradient: string; glow: string; accent: string }
> = {
  midnight: {
    gradient:
      'linear-gradient(135deg, rgba(26,73,125,0.72) 0%, rgba(13,42,84,0.68) 48%, rgba(6,15,34,0.78) 100%)',
    glow: 'rgba(125, 211, 252, 0.36)',
    accent: '#BFEAFF',
  },
  ocean: {
    gradient:
      'linear-gradient(135deg, rgba(17,72,82,0.72) 0%, rgba(10,43,54,0.68) 48%, rgba(5,21,29,0.78) 100%)',
    glow: 'rgba(103, 232, 249, 0.28)',
    accent: '#A5F3FC',
  },
  indigo: {
    gradient:
      'linear-gradient(135deg, rgba(37,45,104,0.72) 0%, rgba(18,25,67,0.68) 48%, rgba(7,11,33,0.78) 100%)',
    glow: 'rgba(147, 197, 253, 0.32)',
    accent: '#D7E6FF',
  },
};

export function useZhKasStore() {
  const [state, setState] = useState<PersistedState>(() => loadState());

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Ignore quota errors gracefully
    }
  }, [state]);

  // Compute live account balances atomically across expense, income, AND transfer
  const accountsWithBalance = useMemo(() => {
    return state.accounts.map((acc) => {
      let delta = 0;
      for (const tx of state.transactions) {
        if (tx.type === 'transfer') {
          if (tx.accountId === acc.id) delta -= tx.amount;
          if (tx.toAccountId === acc.id) delta += tx.amount;
        } else if (tx.accountId === acc.id) {
          delta += tx.type === 'income' ? tx.amount : -tx.amount;
        }
      }
      return {
        ...acc,
        balance: acc.initialBalance + delta,
      };
    });
  }, [state.accounts, state.transactions]);

  const totalBalance = useMemo(
    () => accountsWithBalance.reduce((s, a) => s + a.balance, 0),
    [accountsWithBalance]
  );

  // Rolling 30-day summary — Transfer is strictly NEUTRAL in income/expense/budget
  const monthSummary = useMemo(() => {
    const cutoff = new Date();
    cutoff.setHours(0, 0, 0, 0);
    cutoff.setDate(cutoff.getDate() - 29);

    const source = state.transactions.filter((t) => new Date(t.date) >= cutoff);
    const income = source
      .filter((t) => t.type === 'income')
      .reduce((s, t) => s + t.amount, 0);
    const expense = source
      .filter((t) => t.type === 'expense')
      .reduce((s, t) => s + t.amount, 0);

    const byCategory: Record<BudgetCategoryKey, number> = {
      makan: 0,
      transport: 0,
      belanja: 0,
      tagihan: 0,
      hiburan: 0,
      kesehatan: 0,
      lainnya: 0,
      hutang: 0,
    };
    source
      .filter((t) => t.type === 'expense')
      .forEach((t) => {
        if (BUDGET_CATEGORY_KEYS.includes(t.category as BudgetCategoryKey)) {
          byCategory[t.category as BudgetCategoryKey] += t.amount;
        }
      });

    return { income, expense, net: income - expense, byCategory };
  }, [state.transactions]);

  const totalBudget = useMemo(
    () => BUDGET_CATEGORY_KEYS.reduce((s, k) => s + (state.budgets[k] || 0), 0),
    [state.budgets]
  );

  const totalBudgetSpent = useMemo(
    () => BUDGET_CATEGORY_KEYS.reduce((s, k) => s + (monthSummary.byCategory[k] || 0), 0),
    [monthSummary]
  );

  const last7DaysSeries = useMemo(() => {
    const days: { label: string; expense: number; income: number; date: Date }[] = [];
    const dayFmt = new Intl.DateTimeFormat('id-ID', { weekday: 'short' });
    for (let i = 6; i >= 0; i--) {
      const d = new Date();
      d.setHours(0, 0, 0, 0);
      d.setDate(d.getDate() - i);
      const expense = state.transactions
        .filter((t) => t.type === 'expense' && sameLocalDay(new Date(t.date), d))
        .reduce((s, t) => s + t.amount, 0);
      const income = state.transactions
        .filter((t) => t.type === 'income' && sameLocalDay(new Date(t.date), d))
        .reduce((s, t) => s + t.amount, 0);
      days.push({
        label: i === 0 ? 'Hari ini' : dayFmt.format(d).replace('.', ''),
        expense,
        income,
        date: d,
      });
    }
    return days;
  }, [state.transactions]);

  const debtSummary = useMemo(() => {
    const piutang = state.debts
      .filter((d) => d.direction === 'piutang')
      .reduce((s, d) => s + Math.max(0, d.amount - d.paidAmount), 0);
    const hutang = state.debts
      .filter((d) => d.direction === 'hutang')
      .reduce((s, d) => s + Math.max(0, d.amount - d.paidAmount), 0);
    const activeCount = state.debts.filter((d) => d.paidAmount < d.amount).length;
    return { piutang, hutang, net: piutang - hutang, activeCount };
  }, [state.debts]);

  const sortTx = (list: TransactionItem[]) =>
    [...list].sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());

  const importTransactions = useCallback(
    (payloads: NewTransactionPayload[], skipDuplicates = true): { addedIds: string[]; skipped: number } => {
      const now = Date.now().toString(36).toUpperCase();
      const existingKeys = new Set(
        state.transactions.map((t) => `${t.date.slice(0, 10)}|${t.name.toLowerCase().trim()}|${t.amount}`)
      );
      const toAdd: TransactionItem[] = [];
      let skipped = 0;

      payloads.forEach((payload, idx) => {
        const cleanAmount = Math.max(0, Math.round(payload.amount));
        const key = `${payload.date.slice(0, 10)}|${payload.name.toLowerCase().trim()}|${cleanAmount}`;
        if (skipDuplicates && existingKeys.has(key)) {
          skipped += 1;
          return;
        }
        existingKeys.add(key);
        const id = `ZHK-I${now}${idx}`;
        toAdd.push({
          id,
          name: payload.name.trim(),
          type: payload.type,
          category:
            payload.type === 'income'
              ? 'pemasukan'
              : payload.type === 'transfer'
                ? 'transfer'
                : payload.category,
          amount: cleanAmount,
          accountId: payload.accountId,
          toAccountId: payload.type === 'transfer' ? payload.toAccountId : undefined,
          date: payload.date,
          note: payload.note?.trim() || undefined,
        });
      });

      const addedIds = toAdd.map((t) => t.id);
      if (toAdd.length > 0) {
        setState((prev) => ({
          ...prev,
          transactions: sortTx([...toAdd, ...prev.transactions]),
        }));
      }

      return { addedIds, skipped };
    },
    [state.transactions]
  );

  const removeTransactionsByIds = useCallback((ids: string[]) => {
    const idSet = new Set(ids);
    setState((prev) => ({
      ...prev,
      transactions: prev.transactions.filter((t) => !idSet.has(t.id)),
    }));
  }, []);

  const addTransaction = useCallback((payload: NewTransactionPayload) => {
    const item: TransactionItem = {
      id: `ZHK-M${Date.now().toString(36).toUpperCase()}`,
      name: payload.name.trim(),
      type: payload.type,
      category:
        payload.type === 'income'
          ? 'pemasukan'
          : payload.type === 'transfer'
            ? 'transfer'
            : payload.category,
      amount: Math.max(0, Math.round(payload.amount)),
      accountId: payload.accountId,
      toAccountId: payload.type === 'transfer' ? payload.toAccountId : undefined,
      debtId: payload.debtId,
      date: payload.date,
      note: payload.note?.trim() || undefined,
    };
    setState((prev) => ({
      ...prev,
      transactions: sortTx([item, ...prev.transactions]),
    }));
  }, []);

  const updateTransaction = useCallback((id: string, payload: NewTransactionPayload) => {
    setState((prev) => {
      const existing = prev.transactions.find((t) => t.id === id);
      if (!existing) return prev;
      const updated: TransactionItem = {
        ...existing,
        name: payload.name.trim(),
        type: payload.type,
        category:
          payload.type === 'income'
            ? 'pemasukan'
            : payload.type === 'transfer'
              ? 'transfer'
              : payload.category,
        amount: Math.max(0, Math.round(payload.amount)),
        accountId: payload.accountId,
        toAccountId: payload.type === 'transfer' ? payload.toAccountId : undefined,
        date: payload.date,
        note: payload.note?.trim() || undefined,
      };
      // If linked to a debt, reverse old amount & apply new amount
      let debts = prev.debts;
      if (existing.debtId) {
        const diff = updated.amount - existing.amount;
        debts = prev.debts.map((d) =>
          d.id === existing.debtId
            ? { ...d, paidAmount: Math.max(0, Math.min(d.amount, d.paidAmount + diff)) }
            : d
        );
      }
      return {
        ...prev,
        debts,
        transactions: sortTx(prev.transactions.map((t) => (t.id === id ? updated : t))),
      };
    });
  }, []);

  const deleteTransaction = useCallback((id: string) => {
    setState((prev) => {
      const existing = prev.transactions.find((t) => t.id === id);
      let debts = prev.debts;
      if (existing?.debtId) {
        debts = prev.debts.map((d) =>
          d.id === existing.debtId
            ? { ...d, paidAmount: Math.max(0, d.paidAmount - existing.amount) }
            : d
        );
      }
      return {
        ...prev,
        debts,
        transactions: prev.transactions.filter((t) => t.id !== id),
      };
    });
  }, []);

  const restoreTransaction = useCallback((item: TransactionItem) => {
    setState((prev) => {
      if (prev.transactions.some((t) => t.id === item.id)) return prev;
      let debts = prev.debts;
      if (item.debtId) {
        debts = prev.debts.map((d) =>
          d.id === item.debtId
            ? { ...d, paidAmount: Math.min(d.amount, d.paidAmount + item.amount) }
            : d
        );
      }
      return {
        ...prev,
        debts,
        transactions: sortTx([item, ...prev.transactions]),
      };
    });
  }, []);

  const addAccount = useCallback((payload: NewAccountPayload) => {
    const id = payload.bank.toLowerCase().replace(/[^a-z0-9]/g, '') + '-' + Date.now().toString(36).slice(-3);
    const digits = Math.floor(1000 + Math.random() * 8999);
    const styles = ACCOUNT_THEME_STYLES[payload.theme];
    const item: BankAccount = {
      id,
      bank: payload.bank.trim(),
      theme: payload.theme,
      kind: payload.kind.trim() || 'Tabungan',
      cardType: payload.cardType.trim() || 'Debit',
      initialBalance: Math.max(0, Math.round(payload.initialBalance)),
      cardNumber: `5421  ••••  ••••  ${digits}`,
      holder: state.profile.name.toUpperCase(),
      expiry: '12/30',
      network: payload.network || 'QRIS',
      ...styles,
    };
    setState((prev) => ({
      ...prev,
      accounts: [...prev.accounts, item],
    }));
  }, [state.profile.name]);

  const addDebt = useCallback((payload: NewDebtPayload) => {
    const item: DebtItem = {
      id: `DEBT-${Date.now().toString(36).toUpperCase()}`,
      person: payload.person.trim(),
      direction: payload.direction,
      amount: Math.max(0, Math.round(payload.amount)),
      paidAmount: 0,
      dueDate: payload.dueDate,
      note: payload.note?.trim() || undefined,
      createdAt: new Date().toISOString(),
    };
    setState((prev) => ({
      ...prev,
      debts: [item, ...prev.debts],
    }));
  }, []);

  const updateDebt = useCallback((id: string, patch: Partial<NewDebtPayload>) => {
    setState((prev) => ({
      ...prev,
      debts: prev.debts.map((d) => {
        if (d.id !== id) return d;
        const nextAmount =
          patch.amount !== undefined ? Math.max(0, Math.round(patch.amount)) : d.amount;
        return {
          ...d,
          person: patch.person !== undefined ? patch.person.trim() : d.person,
          direction: patch.direction ?? d.direction,
          amount: nextAmount,
          paidAmount: Math.min(d.paidAmount, nextAmount),
          dueDate: patch.dueDate ?? d.dueDate,
          note: patch.note !== undefined ? patch.note.trim() || undefined : d.note,
        };
      }),
    }));
  }, []);

  const settleDebt = useCallback(
    (id: string, payAmount: number, syncCash = true, accountId?: string) => {
      setState((prev) => {
        const target = prev.debts.find((d) => d.id === id);
        if (!target) return prev;
        const effectiveAccountId =
          accountId && prev.accounts.some((a) => a.id === accountId)
            ? accountId
            : (prev.accounts[0]?.id ?? 'later');
        const remaining = Math.max(0, target.amount - target.paidAmount);
        const actualPay = Math.min(remaining, Math.max(0, Math.round(payAmount)));
        if (actualPay === 0) return prev;

        const updatedDebts = prev.debts.map((d) =>
          d.id === id ? { ...d, paidAmount: d.paidAmount + actualPay } : d
        );

        let updatedTx = prev.transactions;
        if (syncCash) {
          const isFull = actualPay >= remaining;
          const cashTx: TransactionItem = {
            id: `ZHK-D${Date.now().toString(36).toUpperCase()}`,
            name:
              target.direction === 'piutang'
                ? `${isFull ? 'Pelunasan' : 'Cicilan'} dari ${target.person}`
                : `${isFull ? 'Pelunasan' : 'Bayar'} hutang ke ${target.person}`,
            type: target.direction === 'piutang' ? 'income' : 'expense',
            category: target.direction === 'piutang' ? 'pemasukan' : 'hutang',
            amount: actualPay,
            accountId: effectiveAccountId,
            debtId: target.id,
            date: new Date().toISOString(),
            note: target.note || 'Sinkron otomatis dari tab Pinjaman',
          };
          updatedTx = sortTx([cashTx, ...prev.transactions]);
        }

        return { ...prev, debts: updatedDebts, transactions: updatedTx };
      });
    },
    []
  );

  const deleteDebt = useCallback((id: string) => {
    setState((prev) => ({
      ...prev,
      debts: prev.debts.filter((d) => d.id !== id),
    }));
  }, []);

  const restoreDebt = useCallback((item: DebtItem) => {
    setState((prev) => {
      if (prev.debts.some((d) => d.id === item.id)) return prev;
      return {
        ...prev,
        debts: [item, ...prev.debts],
      };
    });
  }, []);

  const addTemplate = useCallback(
    (tpl: Omit<PosTemplate, 'id'>) => {
      setState((prev) => {
        const id = `tpl-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`;
        const normalized = normalizePosTemplate({ ...tpl, id }, id);
        if (!normalized) return prev;
        return { ...prev, templates: [...prev.templates, normalized] };
      });
    },
    []
  );

  const updateTemplate = useCallback(
    (id: string, patch: Partial<Omit<PosTemplate, 'id'>>) => {
      setState((prev) => ({
        ...prev,
        templates: prev.templates.map((t) => {
          if (t.id !== id) return t;
          return normalizePosTemplate({ ...t, ...patch, id }, id) ?? t;
        }),
      }));
    },
    []
  );

  const deleteTemplate = useCallback((id: string) => {
    setState((prev) => ({
      ...prev,
      templates: prev.templates.filter((t) => t.id !== id),
    }));
  }, []);

  const restoreTemplate = useCallback((item: PosTemplate) => {
    setState((prev) => {
      if (prev.templates.some((t) => t.id === item.id)) return prev;
      const normalized = normalizePosTemplate(item, item.id);
      if (!normalized) return prev;
      return { ...prev, templates: [...prev.templates, normalized] };
    });
  }, []);

  const addSubscription = useCallback((sub: Omit<SubscriptionItem, 'id'>) => {
    setState((prev) => ({
      ...prev,
      subscriptions: [
        ...prev.subscriptions,
        { ...sub, id: `sub-${Date.now().toString(36)}` },
      ],
    }));
  }, []);

  const toggleSubscription = useCallback((id: string) => {
    setState((prev) => ({
      ...prev,
      subscriptions: prev.subscriptions.map((s) =>
        s.id === id ? { ...s, active: !s.active } : s
      ),
    }));
  }, []);

  const deleteSubscription = useCallback((id: string) => {
    setState((prev) => ({
      ...prev,
      subscriptions: prev.subscriptions.filter((s) => s.id !== id),
    }));
  }, []);

  const restoreSubscription = useCallback((item: SubscriptionItem) => {
    setState((prev) => {
      if (prev.subscriptions.some((s) => s.id === item.id)) return prev;
      return { ...prev, subscriptions: [...prev.subscriptions, item] };
    });
  }, []);

  const recordNotificationAsTx = useCallback((id: string) => {
    void dismissNotificationItem(id);
    setState((prev) => {
      const notif = prev.notifications.find((n) => n.id === id);
      if (!notif) return prev;
      const tx: TransactionItem = {
        id: `ZHK-N${Date.now().toString(36).toUpperCase()}`,
        name: `${notif.app} — ${notif.title}`,
        type: notif.type,
        category: notif.category,
        amount: notif.amount,
        accountId: notif.accountId,
        date: new Date().toISOString(),
        note: notif.text,
      };
      return {
        ...prev,
        notifications: prev.notifications.filter((n) => n.id !== id),
        transactions: sortTx([tx, ...prev.transactions]),
      };
    });
  }, []);

  const updateNotification = useCallback(
    (
      id: string,
      patch: Partial<Pick<NotificationCandidate, 'title' | 'category' | 'type' | 'accountId'>>
    ) => {
      setState((prev) => ({
        ...prev,
        notifications: prev.notifications.map((n) => (n.id === id ? { ...n, ...patch } : n)),
      }));
    },
    []
  );

  const dismissNotification = useCallback((id: string) => {
    void dismissNotificationItem(id);
    setState((prev) => ({
      ...prev,
      notifications: prev.notifications.filter((n) => n.id !== id),
    }));
  }, []);

  const loadPendingNotifications = useCallback(async () => {
    const items = await getPendingNotificationItems();
    if (!items || items.length === 0) return;
    // Tandai sudah diproses di sisi native agar tidak menumpuk / muncul ulang.
    for (const it of items) void dismissNotificationItem(it.id);
    setState((prev) => {
      const existingIds = new Set(prev.notifications.map((n) => n.id));
      const additions: NotificationCandidate[] = [];
      let blocked = 0;
      for (const it of items) {
        if (!it?.id || existingIds.has(it.id)) continue;
        const evaluation = evaluateNotification(it, prev.notificationRules ?? [], prev.accounts);
        if (evaluation.kind === 'candidate') {
          additions.push(evaluation.candidate);
          existingIds.add(it.id);
        } else if (evaluation.kind === 'blocked') {
          blocked += 1;
        }
      }
      if (additions.length === 0 && blocked === 0) return prev;
      return {
        ...prev,
        notifications: [...additions, ...prev.notifications].slice(0, 120),
        blockedOtp: prev.blockedOtp + blocked,
      };
    });
  }, []);

  const addNotificationRule = useCallback((rule: Omit<NotificationRule, 'id'>) => {
    setState((prev) => ({
      ...prev,
      notificationRules: [
        ...prev.notificationRules,
        { ...rule, id: `nrule-${Date.now().toString(36)}` },
      ],
    }));
  }, []);

  const updateNotificationRule = useCallback(
    (id: string, patch: Partial<Omit<NotificationRule, 'id'>>) => {
      setState((prev) => ({
        ...prev,
        notificationRules: prev.notificationRules.map((r) =>
          r.id === id ? { ...r, ...patch } : r
        ),
      }));
    },
    []
  );

  const deleteNotificationRule = useCallback((id: string) => {
    setState((prev) => ({
      ...prev,
      notificationRules: prev.notificationRules.filter((r) => r.id !== id),
    }));
  }, []);

  const updateBudget = useCallback((category: BudgetCategoryKey, amount: number) => {
    setState((prev) => ({
      ...prev,
      budgets: {
        ...prev.budgets,
        [category]: Math.max(0, Math.round(amount)),
      },
    }));
  }, []);

  const applyBudgetPreset503020 = useCallback((monthlyIncome: number, savingsPct = 20) => {
    const base = Math.max(1_000_000, monthlyIncome);
    const spendable = base * (1 - Math.max(0, Math.min(60, savingsPct)) / 100);
    const needs = spendable * 0.62;
    const wants = spendable * 0.38;
    const round10k = (n: number) => Math.round(n / 10_000) * 10_000;
    setState((prev) => ({
      ...prev,
      settings: { ...prev.settings, savingsPct },
      budgets: {
        makan: round10k(needs * 0.48),
        tagihan: round10k(needs * 0.27),
        transport: round10k(needs * 0.15),
        hutang: round10k(needs * 0.1),
        belanja: round10k(wants * 0.46),
        hiburan: round10k(wants * 0.24),
        kesehatan: round10k(wants * 0.18),
        lainnya: round10k(wants * 0.12),
      },
    }));
  }, []);

  const updateProfile = useCallback((patch: Partial<UserProfile>) => {
    setState((prev) => ({
      ...prev,
      profile: { ...prev.profile, ...patch },
    }));
  }, []);

  const updateSettings = useCallback((patch: Partial<AppSettings>) => {
    setState((prev) => {
      const cloud = patch.cloud
        ? { ...DEFAULT_CLOUD_SETTINGS, ...prev.settings.cloud, ...patch.cloud }
        : {
            ...DEFAULT_CLOUD_SETTINGS,
            ...prev.settings.cloud,
            ...(patch.autoSync !== undefined
              ? { syncMode: (patch.autoSync ? 'auto' : 'manual') as CloudSettings['syncMode'] }
              : {}),
          };
      const next: AppSettings = {
        ...prev.settings,
        ...patch,
        cloud,
        autoSync: cloud.syncMode === 'auto',
        lastSyncLabel: cloud.lastSyncAt
          ? formatCloudDate(cloud.lastSyncAt)
          : prev.settings.lastSyncLabel,
      };
      return { ...prev, settings: next };
    });
  }, []);

  /** Perbarui profil Google + status sinkron tanpa menyimpan access token. */
  const updateCloudSettings = useCallback((patch: Partial<CloudSettings>) => {
    setState((prev) => {
      const cloud: CloudSettings = {
        ...DEFAULT_CLOUD_SETTINGS,
        ...prev.settings.cloud,
        ...patch,
      };
      return {
        ...prev,
        settings: {
          ...prev.settings,
          cloud,
          autoSync: cloud.syncMode === 'auto',
          lastSyncLabel: cloud.lastSyncAt
            ? formatCloudDate(cloud.lastSyncAt)
            : cloud.email
              ? prev.settings.lastSyncLabel
              : 'Belum pernah',
        },
      };
    });
  }, []);

  /** Pulihkan data dari backup Google Drive (format JSON ZhKas). */
  const restoreCloudData = useCallback(
    (payload: unknown): { ok: boolean; transactions: number } => {
      const p = payload as Partial<PersistedState> | null;
      if (
        !p ||
        typeof p !== 'object' ||
        !Array.isArray(p.transactions) ||
        !Array.isArray(p.accounts)
      ) {
        return { ok: false, transactions: 0 };
      }
      setState((prev) => {
        const cloud = prev.settings.cloud;
        const restoredSettings: AppSettings = {
          ...DEFAULT_SETTINGS,
          ...(p.settings ?? {}),
          cloud,
          autoSync: cloud.syncMode === 'auto',
        };
        if (restoredSettings.appLock && !restoredSettings.appLockPinHash) {
          restoredSettings.appLock = false;
        }
        return {
          accounts: stripLegacyDemoAccounts(p.accounts ?? [], p.transactions ?? []),
          transactions: sortTx(p.transactions ?? []),
          debts: Array.isArray(p.debts) ? p.debts : [],
          templates: normalizePosTemplates(p.templates),
          subscriptions: Array.isArray(p.subscriptions) ? p.subscriptions : [],
          notifications: Array.isArray(p.notifications) ? p.notifications : [],
          notificationRules: Array.isArray(p.notificationRules)
            ? p.notificationRules
            : DEFAULT_NOTIFICATION_RULES.map((r) => ({ ...r })),
          blockedOtp: typeof p.blockedOtp === 'number' ? p.blockedOtp : 0,
          budgets: { ...DEFAULT_BUDGETS, ...(p.budgets ?? {}) },
          profile: { ...DEFAULT_PROFILE, ...(p.profile ?? {}) },
          settings: restoredSettings,
          hideBalance: false,
        };
      });
      return { ok: true, transactions: p.transactions.length };
    },
    []
  );

  const toggleHideBalance = useCallback(() => {
    setState((prev) => ({ ...prev, hideBalance: !prev.hideBalance }));
  }, []);

  const resetAllData = useCallback(() => {
    void clearPendingNotificationItems();
    setState(createInitialState());
  }, []);

  const getBackupState = useCallback((): BackupState => ({ ...state }), [state]);

  const exportJsonBackup = useCallback(() => {
    const payload = JSON.stringify(
      { app: 'ZhKas Liquid', exportedAt: new Date().toISOString(), ...state },
      null,
      2
    );
    const blob = new Blob([payload], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `zhkas-backup-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }, [state]);

  const exportCsvTransactions = useCallback(() => {
    const header = 'ID,Tanggal,Judul,Tipe,Kategori,Rekening,RekeningTujuan,Nominal,Catatan\n';
    const rows = state.transactions
      .map((t) =>
        [
          t.id,
          t.date.slice(0, 10),
          `"${t.name.replace(/"/g, '""')}"`,
          t.type,
          t.category,
          t.accountId,
          t.toAccountId ?? '',
          t.amount,
          `"${(t.note ?? '').replace(/"/g, '""')}"`,
        ].join(',')
      )
      .join('\n');
    const blob = new Blob([header + rows], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `zhkas-transaksi-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }, [state.transactions]);

  return {
    ...state,
    accounts: accountsWithBalance,
    totalBalance,
    monthSummary,
    totalBudget,
    totalBudgetSpent,
    last7DaysSeries,
    debtSummary,
    addTransaction,
    importTransactions,
    removeTransactionsByIds,
    updateTransaction,
    deleteTransaction,
    restoreTransaction,
    addAccount,
    addDebt,
    updateDebt,
    settleDebt,
    deleteDebt,
    restoreDebt,
    addTemplate,
    updateTemplate,
    deleteTemplate,
    restoreTemplate,
    addSubscription,
    toggleSubscription,
    deleteSubscription,
    restoreSubscription,
    recordNotificationAsTx,
    updateNotification,
    dismissNotification,
    loadPendingNotifications,
    addNotificationRule,
    updateNotificationRule,
    deleteNotificationRule,
    updateBudget,
    applyBudgetPreset503020,
    updateProfile,
    updateSettings,
    updateCloudSettings,
    restoreCloudData,
    getBackupState,
    toggleHideBalance,
    resetAllData,
    exportJsonBackup,
    exportCsvTransactions,
  };
}
