import { CurrencyCode } from "../types";

const CURRENCY_CONFIG: Record<
  CurrencyCode,
  { symbol: string; decimals: number }
> = {
  NPR: { symbol: "रू ", decimals: 2 },
};

export function formatMoney(
  nprAmount: number,
  _currency: CurrencyCode = "NPR",
  decimalsOverride?: number
): string {
  const cfg = CURRENCY_CONFIG.NPR;
  const amount = Number(nprAmount) || 0;
  const dec = decimalsOverride !== undefined ? decimalsOverride : cfg.decimals;
  return `${cfg.symbol}${amount.toLocaleString(undefined, {
    minimumFractionDigits: dec,
    maximumFractionDigits: dec,
  })}`;
}

export function formatRatePer1k(
  nprRate: number,
  _currency: CurrencyCode = "NPR"
): string {
  return formatMoney(nprRate, "NPR", nprRate < 10 ? 2 : 2);
}

export function formatTimestamp(ts: unknown): string {
  if (!ts) return "Just now";
  if (
    typeof ts === "object" &&
    ts !== null &&
    "toDate" in ts &&
    typeof (ts as { toDate: () => Date }).toDate === "function"
  ) {
    return (ts as { toDate: () => Date }).toDate().toLocaleString([], {
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  }
  if (ts instanceof Date) {
    return ts.toLocaleString([], {
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  }
  return String(ts);
}
