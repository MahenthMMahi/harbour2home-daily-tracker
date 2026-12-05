import { inRange } from "./dates.js";
import { roundKg, roundMoney, weightedAverage } from "./money.js";
import type {
  DailyClosing,
  DashboardStats,
  DateRange,
  Fish,
  Purchase,
  ReportPayload,
  Sale,
  StoreSnapshot,
  ClosingLine
} from "./types.js";
import { weekdayName } from "./dates.js";

export function purchaseAmount(quantityKg: number, purchaseRate: number): number {
  return roundMoney(quantityKg * purchaseRate);
}

export function saleAmount(quantityKg: number, sellingRate: number): number {
  return roundMoney(quantityKg * sellingRate);
}

export function expectedRemainingKg(line: {
  openingStockKg: number;
  purchasedKg: number;
  soldKg: number;
  cleaningLossKg: number;
  wastageKg: number;
}): number {
  return roundKg(line.openingStockKg + line.purchasedKg - line.soldKg - line.cleaningLossKg - line.wastageKg);
}

type FishCost = {
  wac: number;
  availableKg: number;
  reliable: boolean;
};

function priorClosing(closings: DailyClosing[], fishId: string, beforeDate: string): DailyClosing | undefined {
  return closings
    .filter((c) => c.fishId === fishId && c.businessDate < beforeDate)
    .sort((a, b) => b.businessDate.localeCompare(a.businessDate))[0];
}

export function fishCostAsOf(
  fishId: string,
  asOfDate: string,
  purchases: Purchase[],
  closings: DailyClosing[]
): FishCost {
  const prev = priorClosing(closings, fishId, asOfDate);
  const openingKg = prev?.closingStockKg ?? 0;
  const openingValue = prev?.closingStockValue ?? 0;
  const dayPurchases = purchases.filter((p) => p.fishId === fishId && p.businessDate === asOfDate);
  const purchasedKg = dayPurchases.reduce((s, p) => s + p.quantityKg, 0);
  const purchasedValue = dayPurchases.reduce((s, p) => s + p.purchaseAmount, 0);
  const availableKg = openingKg + purchasedKg;
  const reliable = openingKg > 0 || purchasedKg > 0;
  const wac = availableKg > 0 ? roundMoney((openingValue + purchasedValue) / availableKg) : 0;
  return { wac, availableKg, reliable };
}

export function buildClosingLines(args: {
  businessDate: string;
  fish: Fish[];
  purchases: Purchase[];
  sales: Sale[];
  closings: DailyClosing[];
  physical: Record<string, { openingStockKg: number; physicalClosingKg: number; cleaningLossKg: number; wastageKg: number }>;
}): ClosingLine[] {
  return args.fish
    .filter((f) => f.active || args.physical[f.id])
    .map((f) => {
      const phys = args.physical[f.id] ?? {
        openingStockKg: priorClosing(args.closings, f.id, args.businessDate)?.closingStockKg ?? 0,
        physicalClosingKg: 0,
        cleaningLossKg: 0,
        wastageKg: 0
      };
      const purchasedKg = args.purchases
        .filter((p) => p.fishId === f.id && p.businessDate === args.businessDate)
        .reduce((s, p) => s + p.quantityKg, 0);
      const soldKg = args.sales
        .filter((s) => s.fishId === f.id && s.businessDate === args.businessDate)
        .reduce((s, p) => s + p.quantityKg, 0);
      const cost = fishCostAsOf(f.id, args.businessDate, args.purchases, args.closings);
      const expectedClosingKg = expectedRemainingKg({
        openingStockKg: phys.openingStockKg,
        purchasedKg,
        soldKg,
        cleaningLossKg: phys.cleaningLossKg,
        wastageKg: phys.wastageKg
      });
      const physicalClosingKg = phys.physicalClosingKg;
      return {
        fishId: f.id,
        fishName: f.name,
        openingStockKg: phys.openingStockKg,
        purchasedKg,
        soldKg,
        cleaningLossKg: phys.cleaningLossKg,
        wastageKg: phys.wastageKg,
        expectedClosingKg,
        physicalClosingKg,
        differenceKg: roundKg(physicalClosingKg - expectedClosingKg),
        weightedAvgCost: cost.wac,
        closingStockValue: roundMoney(physicalClosingKg * cost.wac),
        wastageCost: roundMoney(phys.wastageKg * cost.wac),
        cogs: roundMoney(soldKg * cost.wac),
        valuationReliable: cost.reliable
      };
    });
}

export function periodProfit(snapshot: StoreSnapshot, range: DateRange): {
  revenue: number;
  purchase: number;
  expenses: number;
  soldKg: number;
  cogs: number;
  wastageCost: number;
  grossProfit: number;
  netOperatingProfit: number;
  profitIsEstimated: boolean;
  remainingStockKg: number;
  wastageKg: number;
} {
  const sales = snapshot.sales.filter((s) => inRange(s.businessDate, range));
  const purchases = snapshot.purchases.filter((p) => inRange(p.businessDate, range));
  const expenses = snapshot.expenses.filter((e) => inRange(e.businessDate, range));
  const closings = snapshot.closings.filter((c) => inRange(c.businessDate, range));

  const revenue = roundMoney(sales.reduce((s, x) => s + x.totalAmount, 0));
  const purchase = roundMoney(purchases.reduce((s, x) => s + x.purchaseAmount, 0));
  const expenseTotal = roundMoney(expenses.reduce((s, x) => s + x.amount, 0));
  const soldKg = roundKg(sales.reduce((s, x) => s + x.quantityKg, 0));
  const wastageKg = roundKg(closings.reduce((s, x) => s + x.wastageKg, 0));
  const remainingFromClosing = roundKg(
    closings
      .filter((c) => c.businessDate === range.to)
      .reduce((s, x) => s + x.closingStockKg, 0)
  );

  const hasClosing = closings.length > 0;
  let cogs = 0;
  let wastageCost = 0;
  let reliable = true;

  if (hasClosing) {
    cogs = roundMoney(
      sales.reduce((sum, sale) => {
        const cost = fishCostAsOf(sale.fishId, sale.businessDate, snapshot.purchases, snapshot.closings);
        if (!cost.reliable) reliable = false;
        return sum + sale.quantityKg * cost.wac;
      }, 0)
    );
    wastageCost = roundMoney(closings.reduce((s, x) => s + x.wastageCost, 0));
  } else {
    reliable = false;
    const wacByFish = new Map<string, number>();
    for (const p of purchases) {
      const prev = wacByFish.get(p.fishId);
      const items = purchases.filter((x) => x.fishId === p.fishId).map((x) => ({ quantity: x.quantityKg, rate: x.purchaseRate }));
      wacByFish.set(p.fishId, prev ?? weightedAverage(items));
    }
    cogs = roundMoney(
      sales.reduce((sum, sale) => {
        const wac = wacByFish.get(sale.fishId) ?? 0;
        if (wac === 0) reliable = false;
        return sum + sale.quantityKg * wac;
      }, 0)
    );
  }

  const remainingStockKg =
    remainingFromClosing > 0
      ? remainingFromClosing
      : roundKg(purchases.reduce((s, x) => s + x.quantityKg, 0) - soldKg);

  const grossProfit = roundMoney(revenue - cogs - wastageCost);
  const netOperatingProfit = roundMoney(grossProfit - expenseTotal);
  return {
    revenue,
    purchase,
    expenses: expenseTotal,
    soldKg,
    cogs,
    wastageCost,
    grossProfit,
    netOperatingProfit,
    profitIsEstimated: !reliable || !hasClosing,
    remainingStockKg,
    wastageKg
  };
}

export function dashboardStats(snapshot: StoreSnapshot, businessDate: string, dataSource: "sheets" | "mock"): DashboardStats {
  const range = { from: businessDate, to: businessDate };
  const profit = periodProfit(snapshot, range);
  const sales = snapshot.sales.filter((s) => s.businessDate === businessDate);
  const purchases = snapshot.purchases.filter((p) => p.businessDate === businessDate);
  const expenses = snapshot.expenses.filter((e) => e.businessDate === businessDate);

  const byFish = new Map<string, { fishId: string; fishName: string; quantityKg: number; revenue: number }>();
  for (const s of sales) {
    const cur = byFish.get(s.fishId) ?? { fishId: s.fishId, fishName: s.fishName, quantityKg: 0, revenue: 0 };
    cur.quantityKg += s.quantityKg;
    cur.revenue += s.totalAmount;
    byFish.set(s.fishId, cur);
  }
  const top = [...byFish.values()].sort((a, b) => b.quantityKg - a.quantityKg)[0] ?? null;

  const recent = [
    ...purchases.map((p) => ({
      id: p.id,
      type: "purchase" as const,
      title: `Purchase · ${p.fishName}`,
      amount: p.purchaseAmount,
      at: p.timestamp
    })),
    ...sales.map((s) => ({
      id: s.id,
      type: "sale" as const,
      title: `Sale · ${s.fishName}`,
      amount: s.totalAmount,
      at: s.timestamp
    })),
    ...expenses.map((e) => ({
      id: e.id,
      type: "expense" as const,
      title: `Expense · ${e.category}`,
      amount: e.amount,
      at: e.createdAt
    }))
  ]
    .sort((a, b) => b.at.localeCompare(a.at))
    .slice(0, 8);

  const cashCollection = roundMoney(sales.reduce((s, x) => s + x.cashAmount, 0));
  const upiCollection = roundMoney(sales.reduce((s, x) => s + x.upiAmount, 0));
  const creditAmount = roundMoney(sales.reduce((s, x) => s + x.creditAmount, 0));

  return {
    businessDate,
    revenue: profit.revenue,
    purchaseAmount: profit.purchase,
    expenses: profit.expenses,
    purchasedKg: roundKg(purchases.reduce((s, x) => s + x.quantityKg, 0)),
    soldKg: profit.soldKg,
    remainingStockKg: profit.remainingStockKg,
    wastageKg: profit.wastageKg,
    grossProfit: profit.grossProfit,
    netOperatingProfit: profit.netOperatingProfit,
    profitIsEstimated: profit.profitIsEstimated,
    profitNote: profit.profitIsEstimated
      ? "Estimated profit — complete Daily Closing for weighted-average stock valuation. Remaining unsold stock is not treated as COGS."
      : "Profit uses quantity-weighted average purchase cost. Unsold stock is held in inventory, not expensed.",
    cashCollection,
    upiCollection,
    creditAmount,
    topSellingFish: top,
    recent,
    dataSource
  };
}

export function buildReports(snapshot: StoreSnapshot, range: DateRange): ReportPayload {
  const profit = periodProfit(snapshot, range);
  const sales = snapshot.sales.filter((s) => inRange(s.businessDate, range));
  const purchases = snapshot.purchases.filter((p) => inRange(p.businessDate, range));
  const expenses = snapshot.expenses.filter((e) => inRange(e.businessDate, range));
  const closings = snapshot.closings.filter((c) => inRange(c.businessDate, range));

  const dates = new Set([...sales.map((s) => s.businessDate), ...purchases.map((p) => p.businessDate), ...expenses.map((e) => e.businessDate)]);
  const revenueTrend = [...dates].sort().map((date) => {
    const day = periodProfit(snapshot, { from: date, to: date });
    return { date, revenue: day.revenue, purchase: day.purchase, profit: day.netOperatingProfit };
  });

  const fishMap = new Map<string, { fishId: string; fishName: string; quantityKg: number; revenue: number }>();
  for (const s of sales) {
    const cur = fishMap.get(s.fishId) ?? { fishId: s.fishId, fishName: s.fishName, quantityKg: 0, revenue: 0 };
    cur.quantityKg += s.quantityKg;
    cur.revenue += s.totalAmount;
    fishMap.set(s.fishId, cur);
  }
  const fishSales = [...fishMap.values()].map((f) => ({
    ...f,
    quantityKg: roundKg(f.quantityKg),
    revenue: roundMoney(f.revenue),
    avgSellingRate: f.quantityKg > 0 ? roundMoney(f.revenue / f.quantityKg) : 0
  }));

  const purchasePriceHistory = groupRateHistory(purchases.map((p) => ({ date: p.businessDate, fishId: p.fishId, fishName: p.fishName, qty: p.quantityKg, amount: p.purchaseAmount })));
  const sellingPriceHistory = groupRateHistory(sales.map((s) => ({ date: s.businessDate, fishId: s.fishId, fishName: s.fishName, qty: s.quantityKg, amount: s.totalAmount })));

  const weekdayMap = new Map<string, { weekday: string; revenue: number; quantityKg: number }>();
  for (const s of sales) {
    const weekday = weekdayName(s.businessDate);
    const cur = weekdayMap.get(weekday) ?? { weekday, revenue: 0, quantityKg: 0 };
    cur.revenue += s.totalAmount;
    cur.quantityKg += s.quantityKg;
    weekdayMap.set(weekday, cur);
  }

  const expenseBreakdownMap = new Map<string, number>();
  for (const e of expenses) {
    expenseBreakdownMap.set(e.category, (expenseBreakdownMap.get(e.category) ?? 0) + e.amount);
  }

  const wastageMap = new Map<string, { fishId: string; fishName: string; wastageKg: number; wastageCost: number }>();
  for (const c of closings) {
    const cur = wastageMap.get(c.fishId) ?? { fishId: c.fishId, fishName: c.fishName, wastageKg: 0, wastageCost: 0 };
    cur.wastageKg += c.wastageKg;
    cur.wastageCost += c.wastageCost;
    wastageMap.set(c.fishId, cur);
  }

  const locMap = new Map<string, { location: string; revenue: number; quantityKg: number }>();
  for (const s of sales) {
    const location = s.location.trim() || "Unspecified";
    const cur = locMap.get(location) ?? { location, revenue: 0, quantityKg: 0 };
    cur.revenue += s.totalAmount;
    cur.quantityKg += s.quantityKg;
    locMap.set(location, cur);
  }

  const monthMap = new Map<string, { month: string; revenue: number; purchase: number; expenses: number; profit: number }>();
  const yearMap = new Map<string, { year: string; revenue: number; purchase: number; expenses: number; profit: number }>();
  for (const row of revenueTrend) {
    const month = row.date.slice(0, 7);
    const year = row.date.slice(0, 4);
    const m = monthMap.get(month) ?? { month, revenue: 0, purchase: 0, expenses: 0, profit: 0 };
    m.revenue += row.revenue;
    m.purchase += row.purchase;
    m.profit += row.profit;
    monthMap.set(month, m);
    const y = yearMap.get(year) ?? { year, revenue: 0, purchase: 0, expenses: 0, profit: 0 };
    y.revenue += row.revenue;
    y.purchase += row.purchase;
    y.profit += row.profit;
    yearMap.set(year, y);
  }
  for (const e of expenses) {
    const month = e.businessDate.slice(0, 7);
    const year = e.businessDate.slice(0, 4);
    const m = monthMap.get(month);
    if (m) m.expenses += e.amount;
    const y = yearMap.get(year);
    if (y) y.expenses += e.amount;
  }

  const avgSellingPrice = profit.soldKg > 0 ? roundMoney(profit.revenue / profit.soldKg) : 0;

  return {
    range,
    revenueTrend,
    fishSales,
    purchasePriceHistory,
    sellingPriceHistory,
    weekdayPerformance: [...weekdayMap.values()].map((w) => ({
      ...w,
      revenue: roundMoney(w.revenue),
      quantityKg: roundKg(w.quantityKg)
    })),
    expenseBreakdown: [...expenseBreakdownMap.entries()].map(([category, amount]) => ({
      category,
      amount: roundMoney(amount)
    })),
    wastage: [...wastageMap.values()].map((w) => ({
      ...w,
      wastageKg: roundKg(w.wastageKg),
      wastageCost: roundMoney(w.wastageCost)
    })),
    locationSales: [...locMap.values()].map((l) => ({
      ...l,
      revenue: roundMoney(l.revenue),
      quantityKg: roundKg(l.quantityKg)
    })),
    monthly: [...monthMap.values()].sort((a, b) => a.month.localeCompare(b.month)).map(roundMonth),
    yearly: [...yearMap.values()].sort((a, b) => a.year.localeCompare(b.year)).map(roundYear),
    totals: {
      revenue: profit.revenue,
      purchase: profit.purchase,
      expenses: profit.expenses,
      soldKg: profit.soldKg,
      avgSellingPrice,
      grossProfit: profit.grossProfit,
      netOperatingProfit: profit.netOperatingProfit,
      profitIsEstimated: profit.profitIsEstimated
    }
  };
}

function roundMonth(m: { month: string; revenue: number; purchase: number; expenses: number; profit: number }) {
  return {
    month: m.month,
    revenue: roundMoney(m.revenue),
    purchase: roundMoney(m.purchase),
    expenses: roundMoney(m.expenses),
    profit: roundMoney(m.profit)
  };
}

function roundYear(m: { year: string; revenue: number; purchase: number; expenses: number; profit: number }) {
  return {
    year: m.year,
    revenue: roundMoney(m.revenue),
    purchase: roundMoney(m.purchase),
    expenses: roundMoney(m.expenses),
    profit: roundMoney(m.profit)
  };
}

function groupRateHistory(
  rows: { date: string; fishId: string; fishName: string; qty: number; amount: number }[]
): { date: string; fishId: string; fishName: string; avgRate: number }[] {
  const map = new Map<string, { date: string; fishId: string; fishName: string; qty: number; amount: number }>();
  for (const r of rows) {
    const key = `${r.date}:${r.fishId}`;
    const cur = map.get(key) ?? { ...r, qty: 0, amount: 0 };
    cur.qty += r.qty;
    cur.amount += r.amount;
    map.set(key, cur);
  }
  return [...map.values()].map((r) => ({
    date: r.date,
    fishId: r.fishId,
    fishName: r.fishName,
    avgRate: r.qty > 0 ? roundMoney(r.amount / r.qty) : 0
  }));
}

export function estimatedStockForFish(
  fishId: string,
  businessDate: string,
  snapshot: StoreSnapshot
): { remainingKg: number; warning: string | null } {
  const prev = priorClosing(snapshot.closings, fishId, businessDate);
  const opening = prev?.closingStockKg;
  const purchased = snapshot.purchases
    .filter((p) => p.fishId === fishId && p.businessDate === businessDate)
    .reduce((s, p) => s + p.quantityKg, 0);
  const sold = snapshot.sales
    .filter((s) => s.fishId === fishId && s.businessDate === businessDate)
    .reduce((s, p) => s + p.quantityKg, 0);
  if (opening == null && purchased === 0) {
    return {
      remainingKg: 0,
      warning: "Stock records are incomplete for this fish. The sale will still be saved."
    };
  }
  const remainingKg = roundKg((opening ?? 0) + purchased - sold);
  return {
    remainingKg,
    warning: remainingKg < 0 ? "This sale exceeds estimated remaining stock. It will still be saved." : null
  };
}
