import { buildClosingLines, dashboardStats, buildReports, purchaseAmount, saleAmount } from "../../shared/calculations.js";
import { businessDate, resolveRange } from "../../shared/dates.js";
import { roundMoney } from "../../shared/money.js";
import type { DailyClosing, Expense, Fish, PaymentMethod, Purchase, Sale } from "../../shared/types.js";
import {
  closingInput,
  expenseInput,
  fishInput,
  loginInput,
  purchaseInput,
  reportQuery,
  saleInput,
  saleInputBase,
  syncInput
} from "../../shared/validations.js";
import { checkOwnerPassword, clearSessionCookie, createSessionCookie, loginAllowed, readSession } from "./auth.js";
import { mockStoreEnabled } from "./env.js";
import { newId, nowIso } from "./ids.js";
import { getStore } from "./store.js";

export async function handleApi(request: Request): Promise<Response> {
  const url = new URL(request.url);
  const path = url.pathname.replace(/\/$/, "") || "/";
  const method = request.method.toUpperCase();

  if (path === "/api/health") {
    return json({ ok: true, mock: mockStoreEnabled() });
  }

  if (path === "/api/auth/login" && method === "POST") {
    const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
    if (!loginAllowed(ip)) return json({ error: "Too many login attempts" }, 429);
    const body = loginInput.safeParse(await readJson(request));
    if (!body.success) return json({ error: "Invalid request" }, 400);
    const ok = await checkOwnerPassword(body.data.password);
    if (!ok) return json({ error: "Invalid password" }, 401);
    return json({ ok: true }, 200, { "set-cookie": createSessionCookie() });
  }

  if (path === "/api/auth/logout" && method === "POST") {
    return json({ ok: true }, 200, { "set-cookie": clearSessionCookie() });
  }

  const session = readSession(request.headers.get("cookie"));
  if (path === "/api/auth/me" && method === "GET") {
    if (!session) return json({ authenticated: false, mock: mockStoreEnabled() });
    return json({ authenticated: true, mock: mockStoreEnabled() });
  }

  if (!session) return json({ error: "Unauthorized" }, 401);

  try {
    const store = await getStore();

    if (path === "/api/fish" && method === "GET") {
      return json({ items: await store.listFish(), mock: store.source === "mock" });
    }
    if (path === "/api/fish" && method === "POST") {
      const parsed = fishInput.safeParse(await readJson(request));
      if (!parsed.success) return json({ error: parsed.error.flatten() }, 400);
      const existing = parsed.data.id ? (await store.listFish()).find((f) => f.id === parsed.data.id) : undefined;
      const fish: Fish = {
        id: parsed.data.id ?? existing?.id ?? newId(),
        name: parsed.data.name,
        malayalamName: parsed.data.malayalamName,
        active: parsed.data.active ?? true,
        createdAt: existing?.createdAt ?? nowIso()
      };
      return json({ item: await store.upsertFish(fish) });
    }
    const fishId = matchId(path, "/api/fish/");
    if (fishId && method === "PATCH") {
      const parsed = fishInput.partial().safeParse(await readJson(request));
      if (!parsed.success) return json({ error: parsed.error.flatten() }, 400);
      const current = (await store.listFish()).find((f) => f.id === fishId);
      if (!current) return json({ error: "Not found" }, 404);
      const fish: Fish = { ...current, ...parsed.data, id: fishId };
      return json({ item: await store.upsertFish(fish) });
    }

    if (path === "/api/purchases" && method === "GET") {
      return json({ items: await store.listPurchases() });
    }
    if (path === "/api/purchases" && method === "POST") {
      const parsed = purchaseInput.safeParse(await readJson(request));
      if (!parsed.success) return json({ error: parsed.error.flatten() }, 400);
      const d = parsed.data;
      const existing = d.id ? (await store.listPurchases()).find((p) => p.id === d.id) : undefined;
      const now = nowIso();
      const row: Purchase = {
        id: d.id ?? existing?.id ?? newId(),
        businessDate: d.businessDate,
        timestamp: d.timestamp,
        fishId: d.fishId,
        fishName: d.fishName,
        quantityKg: d.quantityKg,
        purchaseRate: d.purchaseRate,
        purchaseAmount: purchaseAmount(d.quantityKg, d.purchaseRate),
        expectedSellingRate: d.expectedSellingRate,
        supplier: d.supplier,
        remarks: d.remarks,
        createdAt: existing?.createdAt ?? now,
        updatedAt: now
      };
      return json({ item: await store.upsertPurchase(row) });
    }
    const purchaseId = matchId(path, "/api/purchases/");
    if (purchaseId && method === "PATCH") {
      const parsed = purchaseInput.partial().safeParse(await readJson(request));
      if (!parsed.success) return json({ error: parsed.error.flatten() }, 400);
      const current = (await store.listPurchases()).find((p) => p.id === purchaseId);
      if (!current) return json({ error: "Not found" }, 404);
      const merged = { ...current, ...parsed.data, id: purchaseId, updatedAt: nowIso() };
      merged.purchaseAmount = purchaseAmount(merged.quantityKg, merged.purchaseRate);
      return json({ item: await store.upsertPurchase(merged) });
    }
    if (purchaseId && method === "DELETE") {
      await store.deletePurchase(purchaseId);
      return json({ ok: true });
    }

    if (path === "/api/sales" && method === "GET") {
      return json({ items: await store.listSales() });
    }
    if (path === "/api/sales" && method === "POST") {
      const parsed = saleInput.safeParse(await readJson(request));
      if (!parsed.success) return json({ error: parsed.error.flatten() }, 400);
      const d = parsed.data;
      const existing = d.id ? (await store.listSales()).find((p) => p.id === d.id) : undefined;
      const now = nowIso();
      const total = d.totalAmount ?? saleAmount(d.quantityKg, d.sellingRate);
      const split = splitPayment(d.paymentMethod, total, d.cashAmount, d.upiAmount, d.creditAmount);
      const row: Sale = {
        id: d.id ?? existing?.id ?? newId(),
        businessDate: d.businessDate,
        timestamp: d.timestamp,
        fishId: d.fishId,
        fishName: d.fishName,
        quantityKg: d.quantityKg,
        sellingRate: d.sellingRate,
        totalAmount: total,
        paymentMethod: d.paymentMethod,
        ...split,
        location: d.location,
        remarks: d.remarks,
        createdAt: existing?.createdAt ?? now,
        updatedAt: now
      };
      return json({ item: await store.upsertSale(row) });
    }
    const saleId = matchId(path, "/api/sales/");
    if (saleId && method === "PATCH") {
      const parsed = saleInputBase.partial().safeParse(await readJson(request));
      if (!parsed.success) return json({ error: parsed.error.flatten() }, 400);
      const current = (await store.listSales()).find((p) => p.id === saleId);
      if (!current) return json({ error: "Not found" }, 404);
      const merged = { ...current, ...parsed.data, id: saleId, updatedAt: nowIso() };
      merged.totalAmount = merged.totalAmount || saleAmount(merged.quantityKg, merged.sellingRate);
      const validated = saleInput.safeParse(merged);
      if (!validated.success) return json({ error: validated.error.flatten() }, 400);
      Object.assign(merged, splitPayment(merged.paymentMethod, merged.totalAmount, merged.cashAmount, merged.upiAmount, merged.creditAmount));
      return json({ item: await store.upsertSale(merged) });
    }
    if (saleId && method === "DELETE") {
      await store.deleteSale(saleId);
      return json({ ok: true });
    }

    if (path === "/api/expenses" && method === "GET") {
      return json({ items: await store.listExpenses() });
    }
    if (path === "/api/expenses" && method === "POST") {
      const parsed = expenseInput.safeParse(await readJson(request));
      if (!parsed.success) return json({ error: parsed.error.flatten() }, 400);
      const d = parsed.data;
      const existing = d.id ? (await store.listExpenses()).find((p) => p.id === d.id) : undefined;
      const now = nowIso();
      const row: Expense = {
        id: d.id ?? existing?.id ?? nowIdFallback(d.id),
        businessDate: d.businessDate,
        category: d.category,
        amount: d.amount,
        paymentMethod: d.paymentMethod,
        remarks: d.remarks,
        createdAt: existing?.createdAt ?? now,
        updatedAt: now
      };
      return json({ item: await store.upsertExpense(row) });
    }
    const expenseId = matchId(path, "/api/expenses/");
    if (expenseId && method === "PATCH") {
      const parsed = expenseInput.partial().safeParse(await readJson(request));
      if (!parsed.success) return json({ error: parsed.error.flatten() }, 400);
      const current = (await store.listExpenses()).find((p) => p.id === expenseId);
      if (!current) return json({ error: "Not found" }, 404);
      return json({ item: await store.upsertExpense({ ...current, ...parsed.data, id: expenseId, updatedAt: nowIso() }) });
    }
    if (expenseId && method === "DELETE") {
      await store.deleteExpense(expenseId);
      return json({ ok: true });
    }

    if (path === "/api/closing" && method === "GET") {
      const date = url.searchParams.get("date") ?? businessDate();
      const snapshot = await store.getSnapshot();
      const lines = buildClosingLines({
        businessDate: date,
        fish: snapshot.fish,
        purchases: snapshot.purchases,
        sales: snapshot.sales,
        closings: snapshot.closings,
        physical: Object.fromEntries(
          snapshot.closings
            .filter((c) => c.businessDate === date)
            .map((c) => [
              c.fishId,
              {
                openingStockKg: c.openingStockKg,
                physicalClosingKg: c.closingStockKg,
                cleaningLossKg: c.cleaningLossKg,
                wastageKg: c.wastageKg
              }
            ])
        )
      });
      const saved = snapshot.closings.filter((c) => c.businessDate === date);
      return json({ date, lines, saved });
    }
    if (path === "/api/closing" && method === "POST") {
      const parsed = closingInput.safeParse(await readJson(request));
      if (!parsed.success) return json({ error: parsed.error.flatten() }, 400);
      const d = parsed.data;
      const now = nowIso();
      const existing = (await store.listClosings()).filter((c) => c.businessDate === d.businessDate);
      const rows: DailyClosing[] = d.lines.map((line, i) => ({
        id: existing[i]?.id ?? newId(),
        businessDate: d.businessDate,
        fishId: line.fishId,
        fishName: line.fishName,
        openingStockKg: line.openingStockKg,
        purchasedKg: line.purchasedKg,
        soldKg: line.soldKg,
        cleaningLossKg: line.cleaningLossKg,
        wastageKg: line.wastageKg,
        closingStockKg: line.closingStockKg,
        closingStockValue: line.closingStockValue,
        wastageCost: line.wastageCost,
        cashCollection: d.cashCollection,
        upiCollection: d.upiCollection,
        creditAmount: d.creditAmount,
        remarks: d.remarks,
        createdAt: existing[i]?.createdAt ?? now,
        updatedAt: now
      }));
      return json({ items: await store.replaceClosingsForDate(d.businessDate, rows) });
    }

    if (path === "/api/dashboard" && method === "GET") {
      const date = url.searchParams.get("date") ?? businessDate();
      const snapshot = await store.getSnapshot();
      return json(dashboardStats(snapshot, date, store.source));
    }

    if (path === "/api/reports" && method === "GET") {
      const parsed = reportQuery.safeParse({
        preset: url.searchParams.get("preset") ?? "today",
        from: url.searchParams.get("from") ?? undefined,
        to: url.searchParams.get("to") ?? undefined
      });
      if (!parsed.success) return json({ error: parsed.error.flatten() }, 400);
      const range = resolveRange(parsed.data.preset, parsed.data.from && parsed.data.to ? { from: parsed.data.from, to: parsed.data.to } : undefined);
      const snapshot = await store.getSnapshot();
      return json(buildReports(snapshot, range));
    }

    if (path === "/api/sync" && method === "POST") {
      const parsed = syncInput.safeParse(await readJson(request));
      if (!parsed.success) return json({ error: parsed.error.flatten() }, 400);
      const results = await store.applySync(parsed.data.items);
      return json({ results });
    }

    return json({ error: "Not found" }, 404);
  } catch (error) {
    console.error(error);
    return json({ error: error instanceof Error ? error.message : "Server error" }, 500);
  }
}

function nowIdFallback(id?: string) {
  return id ?? newId();
}

function matchId(path: string, prefix: string): string | null {
  if (!path.startsWith(prefix)) return null;
  const id = path.slice(prefix.length);
  if (!id || id.includes("/")) return null;
  return id;
}

function splitPayment(method: PaymentMethod, total: number, cash = 0, upi = 0, credit = 0) {
  if (method === "cash") return { cashAmount: roundMoney(total), upiAmount: 0, creditAmount: 0 };
  if (method === "upi") return { cashAmount: 0, upiAmount: roundMoney(total), creditAmount: 0 };
  if (method === "credit") return { cashAmount: 0, upiAmount: 0, creditAmount: roundMoney(total) };
  if (method === "mixed") return { cashAmount: cash, upiAmount: upi, creditAmount: credit };
  return { cashAmount: 0, upiAmount: 0, creditAmount: 0 };
}

async function readJson(request: Request): Promise<unknown> {
  const text = await request.text();
  if (!text) return {};
  return JSON.parse(text);
}

function json(data: unknown, status = 200, headers: Record<string, string> = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      ...headers
    }
  });
}
