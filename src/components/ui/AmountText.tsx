"use client";

import React from "react";
import { formatMoney } from "@/lib/format";
import type { CurrencyCode } from "@/lib/types";

interface AmountTextProps {
  amount: number;
  currency?: CurrencyCode;
  privacyMode?: boolean;
  compact?: boolean;
  showSign?: boolean;
  className?: string;
}

export function AmountText({
  amount,
  currency = "VND",
  privacyMode = false,
  compact = false,
  showSign = false,
  className = "",
}: AmountTextProps) {
  if (privacyMode) {
    return (
      <span className={`tabular-nums tracking-wider ${className}`} aria-label="Số tiền đang ẩn">
        ••••••
      </span>
    );
  }

  const formatted = formatMoney(Math.abs(amount), currency, compact);
  const prefix = showSign ? (amount > 0 ? "+" : amount < 0 ? "-" : "") : amount < 0 ? "-" : "";

  return <span className={`tabular-nums ${className}`}>{`${prefix}${formatted}`}</span>;
}
