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
import { shiftMonthKey, toLocalISO, todayISO } from "./format";

export const DEFAULT_SETTINGS: AppSettings = {
  id: "singleton",
  onboardingCompleted: false,
  userName: "Bạn",
  baseCurrency: "VND",
  paydayOfMonth: 1,
  colorScheme: "system",
  palette: "emerald",
  privacyMode: false,
  defaultAddAction: "manual",
  showAdvancedFormFields: {
    tags: true,
    event: true,
    excludeFromReport: true,
    time: false,
  },
  homeWidgets: [
    { id: "balance", label: "Tổng số dư & Ví", enabled: true },
    { id: "quickTemplates", label: "Mẫu ghi nhanh 1 chạm", enabled: true },
    { id: "fiscalSummary", label: "Thu – Chi kỳ này", enabled: true },
    { id: "budgets", label: "Tiến độ Ngân sách", enabled: true },
    { id: "upcomingBills", label: "Hóa đơn sắp tới hạn", enabled: true },
    { id: "miniCalendar", label: "Lịch chi tiêu mini", enabled: false },
    { id: "recentTransactions", label: "Giao dịch gần đây", enabled: true },
  ],
  activeTravelEventId: null,
  lastBackupAt: null,
  googleDriveConnectedEmail: null,
};

export const DEFAULT_CATEGORIES: Category[] = [
  // EXPENSE ROOTS + CHILDREN (2-level global taxonomy)
  { id: "cat_food", name: "Ăn uống", kind: "expense", parentId: null, icon: "Utensils", color: "#f97316", order: 1, isDefault: true },
  { id: "cat_food_breakfast", name: "Ăn sáng", kind: "expense", parentId: "cat_food", icon: "Croissant", color: "#fb923c", order: 11, isDefault: true },
  { id: "cat_food_coffee", name: "Cà phê & Trà sữa", kind: "expense", parentId: "cat_food", icon: "Coffee", color: "#b45309", order: 12, isDefault: true },
  { id: "cat_food_groceries", name: "Đi chợ / Siêu thị", kind: "expense", parentId: "cat_food", icon: "ShoppingBasket", color: "#ea580c", order: 13, isDefault: true },
  { id: "cat_food_dining", name: "Ăn ngoài / Tiệc", kind: "expense", parentId: "cat_food", icon: "UtensilsCrossed", color: "#c2410c", order: 14, isDefault: true },

  { id: "cat_transport", name: "Di chuyển", kind: "expense", parentId: null, icon: "Car", color: "#2563eb", order: 2, isDefault: true },
  { id: "cat_transport_fuel", name: "Đổ xăng", kind: "expense", parentId: "cat_transport", icon: "Fuel", color: "#3b82f6", order: 21, isDefault: true },
  { id: "cat_transport_ride", name: "Grab / Taxi", kind: "expense", parentId: "cat_transport", icon: "Navigation", color: "#1d4ed8", order: 22, isDefault: true },
  { id: "cat_transport_parking", name: "Gửi xe / Bảo dưỡng", kind: "expense", parentId: "cat_transport", icon: "Wrench", color: "#60a5fa", order: 23, isDefault: true },

  { id: "cat_housing", name: "Nhà cửa & Hóa đơn", kind: "expense", parentId: null, icon: "Home", color: "#7c3aed", order: 3, isDefault: true },
  { id: "cat_housing_rent", name: "Tiền nhà / Trả góp", kind: "expense", parentId: "cat_housing", icon: "KeyRound", color: "#6d28d9", order: 31, isDefault: true },
  { id: "cat_housing_utility", name: "Điện, Nước, Internet", kind: "expense", parentId: "cat_housing", icon: "Zap", color: "#8b5cf6", order: 32, isDefault: true },

  { id: "cat_shopping", name: "Mua sắm", kind: "expense", parentId: null, icon: "ShoppingBag", color: "#ec4899", order: 4, isDefault: true },
  { id: "cat_shopping_clothes", name: "Quần áo & Phụ kiện", kind: "expense", parentId: "cat_shopping", icon: "Shirt", color: "#db2777", order: 41, isDefault: true },
  { id: "cat_shopping_tech", name: "Đồ gia dụng & Tech", kind: "expense", parentId: "cat_shopping", icon: "Smartphone", color: "#be185d", order: 42, isDefault: true },

  { id: "cat_health", name: "Sức khỏe", kind: "expense", parentId: null, icon: "HeartPulse", color: "#ef4444", order: 5, isDefault: true },
  { id: "cat_health_med", name: "Thuốc & Khám bệnh", kind: "expense", parentId: "cat_health", icon: "Pill", color: "#dc2626", order: 51, isDefault: true },
  { id: "cat_health_sport", name: "Thể thao / Gym", kind: "expense", parentId: "cat_health", icon: "Dumbbell", color: "#f87171", order: 52, isDefault: true },

  { id: "cat_enjoy", name: "Giải trí & Du lịch", kind: "expense", parentId: null, icon: "Sparkles", color: "#06b6d4", order: 6, isDefault: true },
  { id: "cat_enjoy_travel", name: "Du lịch", kind: "expense", parentId: "cat_enjoy", icon: "Plane", color: "#0891b2", order: 61, isDefault: true },
  { id: "cat_enjoy_sub", name: "Gói cước / Netflix", kind: "expense", parentId: "cat_enjoy", icon: "Tv", color: "#0e7490", order: 62, isDefault: true },

  { id: "cat_family", name: "Gia đình & Quà tặng", kind: "expense", parentId: null, icon: "Gift", color: "#d97706", order: 7, isDefault: true },
  { id: "cat_edu", name: "Học tập & Phát triển", kind: "expense", parentId: null, icon: "BookOpen", color: "#0d9488", order: 8, isDefault: true },
  { id: "cat_other_exp", name: "Chi phí khác", kind: "expense", parentId: null, icon: "MoreHorizontal", color: "#64748b", order: 9, isDefault: true },

  // INCOME ROOTS
  { id: "cat_salary", name: "Lương chính", kind: "income", parentId: null, icon: "Briefcase", color: "#10b981", order: 101, isDefault: true },
  { id: "cat_bonus", name: "Thưởng & Phụ cấp", kind: "income", parentId: null, icon: "Award", color: "#059669", order: 102, isDefault: true },
  { id: "cat_freelance", name: "Làm thêm / Freelance", kind: "income", parentId: null, icon: "Laptop", color: "#14b8a6", order: 103, isDefault: true },
  { id: "cat_invest_inc", name: "Lãi tiết kiệm & Đầu tư", kind: "income", parentId: null, icon: "TrendingUp", color: "#0284c7", order: 104, isDefault: true },
  { id: "cat_other_inc", name: "Thu nhập khác", kind: "income", parentId: null, icon: "PlusCircle", color: "#64748b", order: 105, isDefault: true },
];

export const DEFAULT_TAGS: Tag[] = [
  { id: "tag_work", name: "công-tác", color: "#2563eb" },
  { id: "tag_family", name: "gia-đình", color: "#d97706" },
  { id: "tag_online", name: "mua-online", color: "#ec4899" },
  { id: "tag_fixed", name: "cố-định", color: "#7c3aed" },
  { id: "tag_treat", name: "tự-thưởng", color: "#10b981" },
];

export function createStarterWallets(): Wallet[] {
  const now = new Date().toISOString();
  return [
    {
      id: "wal_cash",
      name: "Tiền mặt",
      type: "cash",
      currency: "VND",
      initialBalance: 2_500_000,
      balance: 2_500_000,
      icon: "Banknote",
      color: "#10b981",
      order: 1,
      createdAt: now,
    },
    {
      id: "wal_bank",
      name: "Ngân hàng VCB",
      type: "bank",
      currency: "VND",
      initialBalance: 18_500_000,
      balance: 18_500_000,
      icon: "Landmark",
      color: "#2563eb",
      order: 2,
      createdAt: now,
    },
    {
      id: "wal_momo",
      name: "Ví MoMo",
      type: "ewallet",
      currency: "VND",
      initialBalance: 1_200_000,
      balance: 1_200_000,
      icon: "Wallet",
      color: "#db2777",
      order: 3,
      createdAt: now,
    },
  ];
}

export function createStarterTemplates(): QuickTemplate[] {
  return [
    {
      id: "tpl_coffee",
      name: "Cà phê sáng",
      type: "expense",
      amount: 35_000,
      walletId: "wal_momo",
      categoryId: "cat_food_coffee",
      tagIds: [],
      note: "Cà phê sáng",
      icon: "Coffee",
      order: 1,
    },
    {
      id: "tpl_lunch",
      name: "Cơm trưa",
      type: "expense",
      amount: 55_000,
      walletId: "wal_cash",
      categoryId: "cat_food",
      tagIds: [],
      note: "Cơm trưa văn phòng",
      icon: "Utensils",
      order: 2,
    },
    {
      id: "tpl_fuel",
      name: "Đổ xăng",
      type: "expense",
      amount: 70_000,
      walletId: "wal_cash",
      categoryId: "cat_transport_fuel",
      tagIds: [],
      note: "Đổ xăng xe máy",
      icon: "Fuel",
      order: 3,
    },
    {
      id: "tpl_parking",
      name: "Gửi xe",
      type: "expense",
      amount: 10_000,
      walletId: "wal_cash",
      categoryId: "cat_transport_parking",
      tagIds: [],
      note: "Phí gửi xe",
      icon: "Navigation",
      order: 4,
    },
  ];
}

/**
 * Generates realistic 6-month Vietnamese demo dataset so users can immediately test
 * the Dual Multi-Month Income vs Expense chart, Budgets with Rollover, Recurring, Bills & AI Advisor!
 */
export function createDemoSeedData(): {
  wallets: Wallet[];
  budgets: Budget[];
  recurringRules: RecurringRule[];
  bills: Bill[];
  events: TravelEvent[];
  transactions: Transaction[];
} {
  const wallets = createStarterWallets();
  const nowIso = new Date().toISOString();
  const today = todayISO();
  const currentMonthKey = today.slice(0, 7);

  const budgets: Budget[] = [
    {
      id: "bdg_food",
      name: "Ăn uống tháng",
      categoryIds: [
        "cat_food",
        "cat_food_breakfast",
        "cat_food_coffee",
        "cat_food_groceries",
        "cat_food_dining",
      ],
      amount: 4_500_000,
      rollover: true,
      alertThreshold: 80,
      createdAt: nowIso,
    },
    {
      id: "bdg_shopping",
      name: "Mua sắm & Tự thưởng",
      categoryIds: ["cat_shopping", "cat_shopping_clothes", "cat_shopping_tech"],
      amount: 2_500_000,
      rollover: true,
      alertThreshold: 80,
      createdAt: nowIso,
    },
    {
      id: "bdg_transport",
      name: "Di chuyển & Xăng xe",
      categoryIds: [
        "cat_transport",
        "cat_transport_fuel",
        "cat_transport_ride",
        "cat_transport_parking",
      ],
      amount: 1_200_000,
      rollover: false,
      alertThreshold: 85,
      createdAt: nowIso,
    },
  ];

  const nextMonth = shiftMonthKey(currentMonthKey, 1);

  const recurringRules: RecurringRule[] = [
    {
      id: "rec_salary",
      name: "Lương hàng tháng",
      type: "income",
      amount: 22_000_000,
      walletId: "wal_bank",
      categoryId: "cat_salary",
      tagIds: ["tag_fixed"],
      frequency: "monthly",
      dayOfMonth: 5,
      nextRunDate: `${nextMonth}-05`,
      lastRunDate: `${currentMonthKey}-05`,
      active: true,
      note: "Lương công ty chuyển khoản",
    },
    {
      id: "rec_rent",
      name: "Tiền thuê nhà",
      type: "expense",
      amount: 5_500_000,
      walletId: "wal_bank",
      categoryId: "cat_housing_rent",
      tagIds: ["tag_fixed"],
      frequency: "monthly",
      dayOfMonth: 5,
      nextRunDate: `${nextMonth}-05`,
      lastRunDate: `${currentMonthKey}-05`,
      active: true,
      note: "Tiền thuê căn hộ",
    },
    {
      id: "rec_netflix",
      name: "Netflix & Spotify",
      type: "expense",
      amount: 180_000,
      walletId: "wal_momo",
      categoryId: "cat_enjoy_sub",
      tagIds: ["tag_fixed"],
      frequency: "monthly",
      dayOfMonth: 15,
      nextRunDate: `${currentMonthKey}-15`,
      active: true,
      note: "Gói giải trí gia đình",
    },
  ];

  const bills: Bill[] = [
    {
      id: "bill_elec",
      name: "Hóa đơn tiền điện EVN",
      estimatedAmount: 850_000,
      walletId: "wal_momo",
      categoryId: "cat_housing_utility",
      dueDay: 18,
      nextDueDate: `${currentMonthKey}-18`,
      remindDaysBefore: 3,
      paidMonths: [shiftMonthKey(currentMonthKey, -1)],
      active: true,
      note: "Kiểm tra chỉ số trước khi thanh toán",
    },
    {
      id: "bill_net",
      name: "Internet cáp quang FPT",
      estimatedAmount: 265_000,
      walletId: "wal_bank",
      categoryId: "cat_housing_utility",
      dueDay: 12,
      nextDueDate: `${currentMonthKey}-12`,
      remindDaysBefore: 3,
      paidMonths: [shiftMonthKey(currentMonthKey, -1)],
      active: true,
    },
  ];

  const events: TravelEvent[] = [
    {
      id: "evt_danang",
      name: "Du lịch Đà Nẵng cùng gia đình",
      startDate: `${shiftMonthKey(currentMonthKey, -1)}-14`,
      endDate: `${shiftMonthKey(currentMonthKey, -1)}-17`,
      currency: "VND",
      exchangeRateToBase: 1,
      budget: 6_000_000,
      excludeFromMainReport: false,
      isActive: false,
      icon: "Plane",
    },
    {
      id: "evt_bangkok",
      name: "Chuyến đi Bangkok (THB)",
      startDate: today,
      endDate: toLocalISO(new Date(Date.now() + 5 * 86_400_000)),
      currency: "THB",
      exchangeRateToBase: 740,
      budget: 10_000_000,
      excludeFromMainReport: false,
      isActive: false,
      icon: "Globe",
    },
  ];

  // Generate 6 months of rich, realistic income & expense history for dual-month charts
  const transactions: Transaction[] = [];
  const monthlyProfiles = [
    { delta: -5, salary: 20_500_000, bonus: 1_500_000, food: 3_900_000, shop: 1_800_000, fun: 950_000, util: 1_050_000, trans: 920_000 },
    { delta: -4, salary: 20_500_000, bonus: 3_200_000, food: 4_350_000, shop: 2_650_000, fun: 1_400_000, util: 1_120_000, trans: 1_050_000 },
    { delta: -3, salary: 22_000_000, bonus: 800_000, food: 3_750_000, shop: 1_350_000, fun: 780_000, util: 980_000, trans: 890_000 },
    { delta: -2, salary: 22_000_000, bonus: 4_500_000, food: 4_600_000, shop: 3_100_000, fun: 1_650_000, util: 1_180_000, trans: 1_100_000 },
    { delta: -1, salary: 22_000_000, bonus: 2_100_000, food: 4_150_000, shop: 1_950_000, fun: 3_400_000, util: 1_090_000, trans: 960_000 },
    { delta: 0, salary: 22_000_000, bonus: 2_800_000, food: 1_650_000, shop: 1_150_000, fun: 420_000, util: 880_000, trans: 430_000 },
  ];

  let seq = 1;
  const pushTx = (tx: Omit<Transaction, "id" | "createdAt" | "updatedAt">) => {
    transactions.push({
      ...tx,
      id: `tx_seed_${seq++}`,
      createdAt: nowIso,
      updatedAt: nowIso,
    });
  };

  for (const p of monthlyProfiles) {
    const mk = shiftMonthKey(currentMonthKey, p.delta);
    const isCurrent = p.delta === 0;
    const maxDay = isCurrent ? Math.min(28, new Date().getDate()) : 27;
    const dayStr = (d: number) => `${mk}-${String(Math.min(d, maxDay)).padStart(2, "0")}`;

    // Income
    pushTx({
      type: "income",
      amount: p.salary,
      walletId: "wal_bank",
      categoryId: "cat_salary",
      tagIds: ["tag_fixed"],
      note: `Lương tháng ${mk.slice(5)}`,
      date: dayStr(5),
      time: "09:00",
      source: "recurring",
    });
    if (p.bonus > 0) {
      pushTx({
        type: "income",
        amount: p.bonus,
        walletId: "wal_bank",
        categoryId: p.delta % 2 === 0 ? "cat_freelance" : "cat_bonus",
        tagIds: ["tag_work"],
        note: p.delta % 2 === 0 ? "Thu nhập dự án Freelance" : "Thưởng hiệu suất tháng",
        date: dayStr(Math.min(18, maxDay)),
        time: "16:30",
        source: "manual",
      });
    }

    // Monthly internal transfers from Bank -> Cash & MoMo so all starter wallets stay realistically positive
    pushTx({
      type: "transfer",
      amount: 2_500_000,
      walletId: "wal_bank",
      toWalletId: "wal_cash",
      tagIds: [],
      note: "Rút tiền mặt tiêu vặt tháng",
      date: dayStr(5),
      time: "11:00",
      excludeFromReport: true,
      source: "manual",
    });
    pushTx({
      type: "transfer",
      amount: 2_000_000,
      walletId: "wal_bank",
      toWalletId: "wal_momo",
      tagIds: [],
      note: "Nạp ví MoMo thanh toán hóa đơn",
      date: dayStr(5),
      time: "11:05",
      excludeFromReport: true,
      source: "manual",
    });

    // Rent
    pushTx({
      type: "expense",
      amount: 5_500_000,
      walletId: "wal_bank",
      categoryId: "cat_housing_rent",
      tagIds: ["tag_fixed"],
      note: "Tiền thuê nhà",
      date: dayStr(5),
      time: "10:15",
      source: "recurring",
    });

    // Utilities
    pushTx({
      type: "expense",
      amount: p.util,
      walletId: "wal_momo",
      categoryId: "cat_housing_utility",
      tagIds: ["tag_fixed"],
      note: "Điện, nước, internet",
      date: dayStr(Math.min(12, maxDay)),
      time: "19:20",
      source: "bill",
    });

    // Split Supermarket receipt (showcases Split Transaction!)
    const grocPart = Math.round(p.food * 0.45);
    const homePart = Math.round(p.shop * 0.3);
    pushTx({
      type: "expense",
      amount: grocPart + homePart,
      walletId: "wal_bank",
      categoryId: "cat_food_groceries",
      splits: [
        { id: `sp_${seq}_1`, categoryId: "cat_food_groceries", amount: grocPart, note: "Thực phẩm tươi & rau củ" },
        { id: `sp_${seq}_2`, categoryId: "cat_shopping_tech", amount: homePart, note: "Đồ dùng sinh hoạt" },
      ],
      tagIds: ["tag_family"],
      note: "Đi siêu thị WinMart cuối tuần",
      date: dayStr(Math.min(8, maxDay)),
      time: "17:45",
      source: "ai-scan",
    });

    // Dining & Coffee
    pushTx({
      type: "expense",
      amount: Math.round(p.food * 0.35),
      walletId: "wal_cash",
      categoryId: "cat_food_dining",
      tagIds: [],
      note: "Ăn trưa & tối cùng đồng nghiệp",
      date: dayStr(Math.min(14, maxDay)),
      time: "12:20",
      source: "manual",
    });
    pushTx({
      type: "expense",
      amount: Math.round(p.food * 0.2),
      walletId: "wal_momo",
      categoryId: "cat_food_coffee",
      tagIds: ["tag_treat"],
      note: "Highlands Coffee & trà sữa",
      date: dayStr(Math.min(19, maxDay)),
      time: "15:10",
      source: "ai-chat",
    });

    // Transport
    pushTx({
      type: "expense",
      amount: p.trans,
      walletId: "wal_cash",
      categoryId: "cat_transport_fuel",
      tagIds: [],
      note: "Đổ xăng & Grab đi làm",
      date: dayStr(Math.min(11, maxDay)),
      time: "08:15",
      source: "manual",
    });

    // Shopping remaining
    pushTx({
      type: "expense",
      amount: Math.round(p.shop * 0.7),
      walletId: "wal_bank",
      categoryId: "cat_shopping_clothes",
      tagIds: ["tag_online"],
      note: "Đặt hàng Shopee & quần áo",
      date: dayStr(Math.min(21, maxDay)),
      time: "21:05",
      source: "manual",
    });

    // Fun / Travel event
    pushTx({
      type: "expense",
      amount: p.fun,
      walletId: "wal_bank",
      categoryId: p.delta === -1 ? "cat_enjoy_travel" : "cat_enjoy",
      tagIds: p.delta === -1 ? ["tag_family"] : ["tag_treat"],
      eventId: p.delta === -1 ? "evt_danang" : undefined,
      note: p.delta === -1 ? "Vé máy bay & khách sạn Đà Nẵng" : "Xem phim & giải trí cuối tuần",
      date: dayStr(Math.min(15, maxDay)),
      time: "20:00",
      source: "manual",
    });
  }

  // Recompute wallet balances from initialBalance + transactions
  const walletMap = new Map(wallets.map((w) => [w.id, { ...w }]));
  for (const tx of transactions) {
    const w = walletMap.get(tx.walletId);
    if (!w) continue;
    if (tx.type === "income") w.balance += tx.amount;
    else if (tx.type === "expense") w.balance -= tx.amount;
    else if (tx.type === "transfer") {
      w.balance -= tx.amount + (tx.transferFee ?? 0);
      const toW = tx.toWalletId ? walletMap.get(tx.toWalletId) : undefined;
      if (toW) toW.balance += tx.amount;
    }
  }

  return {
    wallets: Array.from(walletMap.values()),
    budgets,
    recurringRules,
    bills,
    events,
    transactions,
  };
}
