export type CurrencyCode = "VND" | "USD" | "EUR" | "JPY" | "THB" | "SGD" | "KRW";

export type WalletType = "cash" | "bank" | "ewallet" | "credit" | "savings";

export interface Wallet {
  id: string;
  name: string;
  type: WalletType;
  currency: CurrencyCode;
  initialBalance: number;
  balance: number;
  icon: string;
  color: string;
  excludeFromTotal?: boolean;
  archived?: boolean;
  order: number;
  createdAt: string;
}

export type CategoryKind = "expense" | "income";

export interface Category {
  id: string;
  name: string;
  kind: CategoryKind;
  parentId: string | null; // null = root category, string = child category
  icon: string;
  color: string;
  order: number;
  isDefault?: boolean;
}

export interface Tag {
  id: string;
  name: string;
  color: string;
}

export type TransactionType = "expense" | "income" | "transfer" | "adjustment";

export interface TransactionSplit {
  id: string;
  categoryId: string;
  amount: number;
  note?: string;
}

export interface Transaction {
  id: string;
  type: TransactionType;
  amount: number; // Always positive in base/wallet currency
  originalAmount?: number; // For travel mode foreign currency
  originalCurrency?: CurrencyCode;
  exchangeRate?: number;
  walletId: string;
  toWalletId?: string; // For transfers
  transferFee?: number; // Optional fee on transfers
  categoryId?: string; // Primary category (or first split's category)
  splits?: TransactionSplit[]; // When split across multiple categories
  tagIds: string[];
  eventId?: string;
  note: string;
  date: string; // ISO date string YYYY-MM-DD
  time?: string; // HH:mm
  excludeFromReport?: boolean;
  source?: "manual" | "ai-chat" | "ai-scan" | "recurring" | "bill" | "reconcile";
  recurringId?: string;
  billId?: string;
  createdAt: string;
  updatedAt: string;
}

export interface Budget {
  id: string;
  name: string;
  categoryIds: string[]; // Empty = all expense categories
  amount: number;
  rollover: boolean; // Carry over unused/overspent balance to next fiscal month
  alertThreshold: number; // e.g., 80 (%)
  createdAt: string;
}

export type RecurrenceFrequency = "daily" | "weekly" | "monthly" | "yearly";

export interface RecurringRule {
  id: string;
  name: string;
  type: "expense" | "income";
  amount: number;
  walletId: string;
  categoryId: string;
  tagIds: string[];
  frequency: RecurrenceFrequency;
  dayOfMonth?: number; // 1..28
  nextRunDate: string; // YYYY-MM-DD
  active: boolean;
  lastRunDate?: string;
  note?: string;
}

export interface Bill {
  id: string;
  name: string;
  estimatedAmount: number;
  walletId: string;
  categoryId: string;
  dueDay: number; // 1..28
  nextDueDate: string; // YYYY-MM-DD
  remindDaysBefore: number;
  paidMonths: string[]; // Array of YYYY-MM keys
  active: boolean;
  note?: string;
}

export interface TravelEvent {
  id: string;
  name: string;
  startDate: string;
  endDate: string;
  currency: CurrencyCode;
  exchangeRateToBase: number; // e.g. 1 THB = 730 VND
  budget?: number;
  excludeFromMainReport?: boolean;
  isActive: boolean;
  icon: string;
}

export interface QuickTemplate {
  id: string;
  name: string;
  type: "expense" | "income";
  amount: number;
  walletId: string;
  categoryId: string;
  tagIds: string[];
  note: string;
  icon: string;
  order: number;
}

export type ColorSchemePreference = "system" | "light" | "dark";

export type ThemePaletteId =
  | "emerald"
  | "ocean"
  | "terracotta"
  | "violet"
  | "sakura"
  | "slate";

export type HomeWidgetId =
  | "balance"
  | "quickTemplates"
  | "fiscalSummary"
  | "budgets"
  | "miniCalendar"
  | "upcomingBills"
  | "recentTransactions";

export interface HomeWidgetConfig {
  id: HomeWidgetId;
  label: string;
  enabled: boolean;
}

export type DefaultAddAction = "manual" | "ai-chat" | "ai-scan";

export interface AppSettings {
  id: "singleton";
  onboardingCompleted: boolean;
  userName: string;
  baseCurrency: CurrencyCode;
  paydayOfMonth: number; // 1..28 (Custom fiscal cycle start day)
  colorScheme: ColorSchemePreference;
  palette: ThemePaletteId;
  privacyMode: boolean;
  defaultAddAction: DefaultAddAction;
  showAdvancedFormFields: {
    tags: boolean;
    event: boolean;
    excludeFromReport: boolean;
    time: boolean;
  };
  homeWidgets: HomeWidgetConfig[];
  activeTravelEventId: string | null;
  lastBackupAt: string | null;
  googleDriveConnectedEmail: string | null;
}

export interface ParsedAiTransaction {
  type: "expense" | "income" | "transfer";
  amount: number;
  note: string;
  categoryName: string;
  walletName?: string;
  date: string; // YYYY-MM-DD
  confidence?: number;
}

export interface FullBackupPayload {
  version: 1;
  exportedAt: string;
  app: "sotay-thuchi-ai";
  data: {
    wallets: Wallet[];
    categories: Category[];
    tags: Tag[];
    transactions: Transaction[];
    budgets: Budget[];
    recurringRules: RecurringRule[];
    bills: Bill[];
    events: TravelEvent[];
    quickTemplates: QuickTemplate[];
    settings: AppSettings[];
  };
}
