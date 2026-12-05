export function roundMoney(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

export function roundKg(n: number): number {
  return Math.round((n + Number.EPSILON) * 1000) / 1000;
}

export function formatINR(n: number): string {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 2
  }).format(Number.isFinite(n) ? n : 0);
}

export function formatKg(n: number): string {
  return `${new Intl.NumberFormat("en-IN", { maximumFractionDigits: 3 }).format(n)} kg`;
}

export function weightedAverage(items: { quantity: number; rate: number }[]): number {
  const qty = items.reduce((s, i) => s + i.quantity, 0);
  if (qty <= 0) return 0;
  const value = items.reduce((s, i) => s + i.quantity * i.rate, 0);
  return roundMoney(value / qty);
}
