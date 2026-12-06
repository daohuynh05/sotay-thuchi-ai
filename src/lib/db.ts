import Dexie, { type Table } from "dexie";
import type {
  AppSettings,
  Bill,
  Budget,
  Category,
  QuickTemplate,
  RecurringRule,
  Tag,
  Transaction,
  TravelEvent,
  Wallet,
} from "./types";
import {
  createDemoSeedData,
  createStarterTemplates,
  createStarterWallets,
  DEFAULT_CATEGORIES,
  DEFAULT_SETTINGS,
  DEFAULT_TAGS,
} from "./defaults";
import { nowTimeHHmm, todayISO, uid } from "./format";

export class ThuChiDB extends Dexie {
  wallets!: Table<Wallet, string>;
  categories!: Table<Category, string>;
  tags!: Table<Tag, string>;
  transactions!: Table<Transaction, string>;
  budgets!: Table<Budget, string>;
  recurringRules!: Table<RecurringRule, string>;
  bills!: Table<Bill, string>;
  events!: Table<TravelEvent, string>;
  quickTemplates!: Table<QuickTemplate, string>;
  settings!: Table<AppSettings, string>;

  constructor() {
    super("sotay_thuchi_ai_v1");
    this.version(1).stores({
      wallets: "id, type, order, archived",
      categories: "id, kind, parentId, order",
      tags: "id, name",
      transactions: "id, type, walletId, toWalletId, categoryId, eventId, date, source, createdAt",
      budgets: "id, name",
      recurringRules: "id, active, nextRunDate",
      bills: "id, active, nextDueDate",
      events: "id, isActive, startDate, endDate",
      quickTemplates: "id, order",
      settings: "id",
    });
  }
}

export const db = new ThuChiDB();

let initPromise: Promise<void> | null = null;

/**
 * Ensures default categories, tags, and settings exist on first open.
 * Wallets & onboarding stay untouched until user completes onboarding.
 */
export function ensureInitialized(): Promise<void> {
  if (typeof window === "undefined") return Promise.resolve();
  if (!initPromise) {
    initPromise = (async () => {
      const existingSettings = await db.settings.get("singleton");
      if (!existingSettings) {
        await db.transaction(
          "rw",
          [db.settings, db.categories, db.tags, db.quickTemplates],
          async () => {
            await db.settings.put(DEFAULT_SETTINGS);
            const catCount = await db.categories.count();
            if (catCount === 0) await db.categories.bulkPut(DEFAULT_CATEGORIES);
            const tagCount = await db.tags.count();
            if (tagCount === 0) await db.tags.bulkPut(DEFAULT_TAGS);
            const tplCount = await db.quickTemplates.count();
            if (tplCount === 0) await db.quickTemplates.bulkPut(createStarterTemplates());
          }
        );
      }
    })();
  }
  return initPromise;
}

/**
 * Complete onboarding with either clean custom starter wallets or a 6-month rich demo dataset.
 */
export async function completeOnboarding(options: {
  userName: string;
  paydayOfMonth: number;
  palette: AppSettings["palette"];
  colorScheme: AppSettings["colorScheme"];
  loadDemoData: boolean;
  customWallets?: { name: string; type: Wallet["type"]; balance: number }[];
}): Promise<void> {
  const now = new Date().toISOString();
  await db.transaction(
    "rw",
    [
      db.wallets,
      db.transactions,
      db.budgets,
      db.recurringRules,
      db.bills,
      db.events,
      db.quickTemplates,
      db.settings,
      db.categories,
      db.tags,
    ],
    async () => {
      if ((await db.categories.count()) === 0) {
        await db.categories.bulkPut(DEFAULT_CATEGORIES);
      }
      if ((await db.tags.count()) === 0) {
        await db.tags.bulkPut(DEFAULT_TAGS);
      }

      if (options.loadDemoData) {
        await db.wallets.clear();
        await db.transactions.clear();
        await db.budgets.clear();
        await db.recurringRules.clear();
        await db.bills.clear();
        await db.events.clear();
        const demo = createDemoSeedData();
        await db.wallets.bulkPut(demo.wallets);
        await db.budgets.bulkPut(demo.budgets);
        await db.recurringRules.bulkPut(demo.recurringRules);
        await db.bills.bulkPut(demo.bills);
        await db.events.bulkPut(demo.events);
        await db.transactions.bulkPut(demo.transactions);
        await db.quickTemplates.bulkPut(createStarterTemplates());
      } else {
        const existingWallets = await db.wallets.count();
        if (existingWallets === 0) {
          if (options.customWallets && options.customWallets.length > 0) {
            const colors = ["#10b981", "#2563eb", "#db2777", "#f59e0b"];
            const icons: Record<Wallet["type"], string> = {
              cash: "Banknote",
              bank: "Landmark",
              ewallet: "Wallet",
              credit: "CreditCard",
              savings: "PiggyBank",
            };
            const built: Wallet[] = options.customWallets.map((w, idx) => ({
              id: idx === 0 ? "wal_cash" : idx === 1 ? "wal_bank" : uid("wal"),
              name: w.name.trim() || `Ví ${idx + 1}`,
              type: w.type,
              currency: "VND",
              initialBalance: w.balance,
              balance: w.balance,
              icon: icons[w.type] || "Wallet",
              color: colors[idx % colors.length],
              order: idx + 1,
              createdAt: now,
            }));
            await db.wallets.bulkPut(built);
            const firstId = built[0]?.id ?? "wal_cash";
            const tpls = createStarterTemplates().map((t) => ({
              ...t,
              walletId: built.some((w) => w.id === t.walletId) ? t.walletId : firstId,
            }));
            await db.quickTemplates.bulkPut(tpls);
          } else {
            await db.wallets.bulkPut(createStarterWallets());
            await db.quickTemplates.bulkPut(createStarterTemplates());
          }
        }
      }

      const prev = (await db.settings.get("singleton")) ?? DEFAULT_SETTINGS;
      await db.settings.put({
        ...prev,
        onboardingCompleted: true,
        userName: options.userName.trim() || "Bạn",
        paydayOfMonth: options.paydayOfMonth,
        palette: options.palette,
        colorScheme: options.colorScheme,
      });
    }
  );
}

/**
 * Compute wallet delta for a single transaction (Double-Entry invariant).
 * direction: +1 when adding tx, -1 when reverting/deleting tx.
 */
async function applyWalletDelta(tx: Transaction, direction: 1 | -1): Promise<void> {
  const wallet = await db.wallets.get(tx.walletId);
  if (wallet) {
    let delta = 0;
    if (tx.type === "income") {
      delta = tx.amount * direction;
    } else if (tx.type === "expense") {
      delta = -tx.amount * direction;
    } else if (tx.type === "transfer") {
      delta = -(tx.amount + (tx.transferFee ?? 0)) * direction;
    } else if (tx.type === "adjustment") {
      // Adjustment stores signed delta in amount or uses categoryId sign:
      // Convention: categoryId === "adj_in" means +amount, else -amount
      const sign = tx.categoryId === "adj_in" ? 1 : -1;
      delta = sign * tx.amount * direction;
    }
    await db.wallets.update(wallet.id, { balance: wallet.balance + delta });
  }

  if (tx.type === "transfer" && tx.toWalletId) {
    const toWallet = await db.wallets.get(tx.toWalletId);
    if (toWallet) {
      await db.wallets.update(toWallet.id, {
        balance: toWallet.balance + tx.amount * direction,
      });
    }
  }
}

export async function addTransaction(
  input: Omit<Transaction, "id" | "createdAt" | "updatedAt">
): Promise<Transaction> {
  const now = new Date().toISOString();
  const tx: Transaction = {
    ...input,
    id: uid("tx"),
    createdAt: now,
    updatedAt: now,
  };
  await db.transaction("rw", [db.transactions, db.wallets], async () => {
    await db.transactions.add(tx);
    await applyWalletDelta(tx, 1);
  });
  return tx;
}

export async function addMultipleTransactions(
  inputs: Omit<Transaction, "id" | "createdAt" | "updatedAt">[]
): Promise<Transaction[]> {
  const now = new Date().toISOString();
  const created: Transaction[] = inputs.map((input) => ({
    ...input,
    id: uid("tx"),
    createdAt: now,
    updatedAt: now,
  }));
  await db.transaction("rw", [db.transactions, db.wallets], async () => {
    for (const tx of created) {
      await db.transactions.add(tx);
      await applyWalletDelta(tx, 1);
    }
  });
  return created;
}

export async function updateTransaction(
  id: string,
  updates: Omit<Transaction, "id" | "createdAt" | "updatedAt">
): Promise<void> {
  await db.transaction("rw", [db.transactions, db.wallets], async () => {
    const existing = await db.transactions.get(id);
    if (!existing) return;
    await applyWalletDelta(existing, -1);
    const updated: Transaction = {
      ...updates,
      id,
      createdAt: existing.createdAt,
      updatedAt: new Date().toISOString(),
    };
    await db.transactions.put(updated);
    await applyWalletDelta(updated, 1);
  });
}

export async function deleteTransaction(id: string): Promise<void> {
  await db.transaction("rw", [db.transactions, db.wallets], async () => {
    const existing = await db.transactions.get(id);
    if (!existing) return;
    await applyWalletDelta(existing, -1);
    await db.transactions.delete(id);
  });
}

/**
 * Flow 8: Reconcile wallet balance to actual balance with optional report exclusion.
 */
export async function reconcileWalletBalance(params: {
  walletId: string;
  actualBalance: number;
  excludeFromReport: boolean;
  note?: string;
}): Promise<Transaction | null> {
  const wallet = await db.wallets.get(params.walletId);
  if (!wallet) return null;
  const diff = params.actualBalance - wallet.balance;
  if (diff === 0) return null;

  const isIncrease = diff > 0;
  return addTransaction({
    type: "adjustment",
    amount: Math.abs(diff),
    walletId: wallet.id,
    categoryId: isIncrease ? "adj_in" : "adj_out",
    tagIds: [],
    note:
      params.note?.trim() ||
      (isIncrease ? "Điều chỉnh tăng số dư (Đối soát)" : "Điều chỉnh giảm số dư (Đối soát)"),
    date: todayISO(),
    time: nowTimeHHmm(),
    excludeFromReport: params.excludeFromReport,
    source: "reconcile",
  });
}

function advanceDateByFrequency(isoDate: string, frequency: RecurringRule["frequency"]): string {
  const [y, m, d] = isoDate.split("-").map(Number);
  const dt = new Date(y, m - 1, d);
  if (frequency === "daily") dt.setDate(dt.getDate() + 1);
  else if (frequency === "weekly") dt.setDate(dt.getDate() + 7);
  else if (frequency === "monthly") dt.setMonth(dt.getMonth() + 1);
  else if (frequency === "yearly") dt.setFullYear(dt.getFullYear() + 1);
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, "0")}-${String(dt.getDate()).padStart(2, "0")}`;
}

/**
 * Automatically executes any active recurring rules whose nextRunDate <= today.
 */
export async function runDueRecurringRules(): Promise<number> {
  const today = todayISO();
  const rules = await db.recurringRules.where("active").equals(1 as unknown as string).toArray().catch(async () => {
    const all = await db.recurringRules.toArray();
    return all.filter((r) => r.active);
  });

  let createdCount = 0;
  for (const rule of rules) {
    let nextDate = rule.nextRunDate;
    let safety = 0;
    while (nextDate <= today && safety < 12) {
      await addTransaction({
        type: rule.type,
        amount: rule.amount,
        walletId: rule.walletId,
        categoryId: rule.categoryId,
        tagIds: rule.tagIds,
        note: rule.note || `${rule.name} (Định kỳ)`,
        date: nextDate,
        time: "08:00",
        source: "recurring",
        recurringId: rule.id,
      });
      createdCount++;
      const prevRun = nextDate;
      nextDate = advanceDateByFrequency(nextDate, rule.frequency);
      await db.recurringRules.update(rule.id, {
        lastRunDate: prevRun,
        nextRunDate: nextDate,
      });
      safety++;
    }
  }
  return createdCount;
}

export async function markBillPaid(bill: Bill, actualAmount: number, walletId?: string): Promise<void> {
  const targetWallet = walletId || bill.walletId;
  const currentMonth = bill.nextDueDate.slice(0, 7);
  await addTransaction({
    type: "expense",
    amount: actualAmount,
    walletId: targetWallet,
    categoryId: bill.categoryId,
    tagIds: ["tag_fixed"],
    note: `Thanh toán hóa đơn: ${bill.name}`,
    date: todayISO(),
    time: nowTimeHHmm(),
    source: "bill",
    billId: bill.id,
  });

  const nextDue = advanceDateByFrequency(bill.nextDueDate, "monthly");
  const paidSet = Array.from(new Set([...bill.paidMonths, currentMonth]));
  await db.bills.update(bill.id, {
    paidMonths: paidSet,
    nextDueDate: nextDue,
    estimatedAmount: actualAmount,
  });
}

export async function updateSettings(patch: Partial<AppSettings>): Promise<void> {
  const current = (await db.settings.get("singleton")) ?? DEFAULT_SETTINGS;
  await db.settings.put({ ...current, ...patch, id: "singleton" });
}
