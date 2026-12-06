import type { CurrencyCode } from "./types";

export function formatMoney(
  amount: number,
  currency: CurrencyCode = "VND",
  compact = false
): string {
  const abs = Math.abs(amount);
  const sign = amount < 0 ? "-" : "";

  if (compact && currency === "VND") {
    if (abs >= 1_000_000_000) {
      return `${sign}${(abs / 1_000_000_000).toFixed(1).replace(/\.0$/, "")} tỷ`;
    }
    if (abs >= 1_000_000) {
      return `${sign}${(abs / 1_000_000).toFixed(1).replace(/\.0$/, "")}tr`;
    }
    if (abs >= 1_000) {
      return `${sign}${Math.round(abs / 1_000)}k`;
    }
    return `${sign}${Math.round(abs)}₫`;
  }

  if (currency === "VND") {
    return `${sign}${new Intl.NumberFormat("vi-VN").format(Math.round(abs))}₫`;
  }

  return new Intl.NumberFormat("vi-VN", {
    style: "currency",
    currency,
    maximumFractionDigits: currency === "JPY" || currency === "KRW" ? 0 : 2,
  }).format(amount);
}

export function todayISO(): string {
  const d = new Date();
  return toLocalISO(d);
}

export function nowTimeHHmm(): string {
  const d = new Date();
  return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
}

export function toLocalISO(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export function getMonthKey(year: number, monthIndex0: number): string {
  return `${year}-${String(monthIndex0 + 1).padStart(2, "0")}`;
}

export function parseMonthKey(key: string): { year: number; monthIndex0: number } {
  const [y, m] = key.split("-").map(Number);
  return { year: y, monthIndex0: m - 1 };
}

export function shiftMonthKey(key: string, deltaMonths: number): string {
  const { year, monthIndex0 } = parseMonthKey(key);
  const d = new Date(year, monthIndex0 + deltaMonths, 1);
  return getMonthKey(d.getFullYear(), d.getMonth());
}

/**
 * Given a fiscal month key ("YYYY-MM") and custom paydayOfMonth (1..28),
 * returns the inclusive start/end ISO dates for that fiscal cycle.
 * Example: key = "2026-12", payday = 1 -> 2026-12-01 .. 2026-12-31
 * Example: key = "2026-12", payday = 5 -> 2026-12-05 .. 2027-01-04
 */
export function getFiscalPeriodRange(
  monthKey: string,
  paydayOfMonth: number
): { start: string; end: string; label: string; shortLabel: string; daysTotal: number } {
  const { year, monthIndex0 } = parseMonthKey(monthKey);
  const clampedPayday = Math.min(28, Math.max(1, paydayOfMonth));

  const startDate = new Date(year, monthIndex0, clampedPayday);
  let endDate: Date;
  if (clampedPayday === 1) {
    endDate = new Date(year, monthIndex0 + 1, 0);
  } else {
    endDate = new Date(year, monthIndex0 + 1, clampedPayday - 1);
  }

  const msPerDay = 86_400_000;
  const daysTotal = Math.round((endDate.getTime() - startDate.getTime()) / msPerDay) + 1;

  const shortLabel = `T${monthIndex0 + 1}/${String(year).slice(2)}`;
  const label =
    clampedPayday === 1
      ? `Tháng ${monthIndex0 + 1}/${year}`
      : `Kỳ T${monthIndex0 + 1} (${clampedPayday}/${monthIndex0 + 1} - ${endDate.getDate()}/${endDate.getMonth() + 1})`;

  return {
    start: toLocalISO(startDate),
    end: toLocalISO(endDate),
    label,
    shortLabel,
    daysTotal,
  };
}

/**
 * Determines which fiscal monthKey "today" (or a given ISO date) belongs to.
 */
export function getFiscalMonthKeyForDate(isoDate: string, paydayOfMonth: number): string {
  const [y, m, d] = isoDate.split("-").map(Number);
  const clampedPayday = Math.min(28, Math.max(1, paydayOfMonth));
  if (d >= clampedPayday) {
    return `${y}-${String(m).padStart(2, "0")}`;
  }
  const prev = new Date(y, m - 2, 1);
  return getMonthKey(prev.getFullYear(), prev.getMonth());
}

export function formatShortDateVN(isoDate: string): string {
  const today = todayISO();
  const yesterday = toLocalISO(new Date(Date.now() - 86_400_000));
  if (isoDate === today) return "Hôm nay";
  if (isoDate === yesterday) return "Hôm qua";
  const [y, m, d] = isoDate.split("-").map(Number);
  const dateObj = new Date(y, m - 1, d);
  const weekdays = ["CN", "T2", "T3", "T4", "T5", "T6", "T7"];
  return `${weekdays[dateObj.getDay()]}, ${String(d).padStart(2, "0")}/${String(m).padStart(2, "0")}`;
}

export function uid(prefix = "id"): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return `${prefix}_${crypto.randomUUID().slice(0, 10)}`;
  }
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

/**
 * Safely evaluate simple calculator expressions (+, -, *, /) for the amount keypad.
 */
export function evaluateCalculatorExpr(expr: string): number {
  const cleaned = expr.replace(/[^0-9+\-*/.]/g, "").trim();
  if (!cleaned) return 0;
  try {
    // Tokenize numbers and operators safely without eval
    const tokens = cleaned.match(/(\d+(?:\.\d+)?|[+\-*/])/g);
    if (!tokens || tokens.length === 0) return 0;

    // Pass 1: * and /
    const stack: (number | string)[] = [];
    let i = 0;
    while (i < tokens.length) {
      const tok = tokens[i];
      if ((tok === "*" || tok === "/") && stack.length > 0 && i + 1 < tokens.length) {
        const prev = Number(stack.pop());
        const next = Number(tokens[i + 1]);
        if (!Number.isFinite(next)) break;
        const res = tok === "*" ? prev * next : next === 0 ? prev : prev / next;
        stack.push(res);
        i += 2;
      } else if (tok === "+" || tok === "-") {
        stack.push(tok);
        i += 1;
      } else {
        stack.push(Number(tok));
        i += 1;
      }
    }

    // Pass 2: + and -
    let total = Number(stack[0]) || 0;
    for (let j = 1; j < stack.length; j += 2) {
      const op = stack[j];
      const val = Number(stack[j + 1]) || 0;
      if (op === "+") total += val;
      else if (op === "-") total -= val;
    }
    return Math.max(0, Math.round(total));
  } catch {
    return 0;
  }
}
