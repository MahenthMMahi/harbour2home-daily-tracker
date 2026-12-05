import { api } from "./api";
import { db, pendingCount } from "./db";
import type { DailyClosing, Expense, Fish, Purchase, Sale } from "../../shared/types";

export type SyncStatus = {
  pending: number;
  online: boolean;
  lastError: string | null;
  lastSync: string | null;
};

const listeners = new Set<() => void>();

export function subscribeSync(fn: () => void) {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

function notify() {
  listeners.forEach((fn) => fn());
}

let lastError: string | null = null;
let lastSync: string | null = null;
let syncing = false;

export async function getSyncStatus(): Promise<SyncStatus> {
  return {
    pending: await pendingCount(),
    online: navigator.onLine,
    lastError,
    lastSync
  };
}

export async function cacheAll() {
  const [fish, purchases, sales, expenses] = await Promise.all([
    api<{ items: Fish[] }>("/api/fish"),
    api<{ items: Purchase[] }>("/api/purchases"),
    api<{ items: Sale[] }>("/api/sales"),
    api<{ items: Expense[] }>("/api/expenses")
  ]);
  await db.transaction("rw", db.fish, db.purchases, db.sales, db.expenses, async () => {
    await db.fish.clear();
    await db.purchases.clear();
    await db.sales.clear();
    await db.expenses.clear();
    await db.fish.bulkPut(fish.items);
    await db.purchases.bulkPut(purchases.items);
    await db.sales.bulkPut(sales.items);
    await db.expenses.bulkPut(expenses.items);
  });
}

export async function syncNow(): Promise<SyncStatus> {
  if (syncing) return getSyncStatus();
  syncing = true;
  try {
    const items = await db.pending.orderBy("createdAt").toArray();
    if (!items.length) {
      lastError = null;
      lastSync = new Date().toISOString();
      await cacheAll().catch(() => undefined);
      notify();
      return getSyncStatus();
    }
    const res = await api<{ results: { id: string; ok: boolean; error?: string }[] }>("/api/sync", {
      method: "POST",
      body: JSON.stringify({ items })
    });
    const failed = res.results.filter((r) => !r.ok);
    const succeeded = res.results.filter((r) => r.ok).map((r) => r.id);
    await db.pending.bulkDelete(succeeded);
    lastError = failed.length ? failed.map((f) => f.error || "Sync failed").join("; ") : null;
    lastSync = new Date().toISOString();
    if (!failed.length) await cacheAll().catch(() => undefined);
    notify();
    return getSyncStatus();
  } catch (e) {
    lastError = e instanceof Error ? e.message : "Sync failed";
    notify();
    return getSyncStatus();
  } finally {
    syncing = false;
  }
}

export function startSyncListeners() {
  const go = () => {
    if (navigator.onLine) void syncNow();
  };
  window.addEventListener("online", go);
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") go();
  });
  go();
}

export async function saveLocalPurchase(row: Purchase, op: "create" | "update" | "delete") {
  if (op === "delete") await db.purchases.delete(row.id);
  else await db.purchases.put(row);
  await db.pending.put({ id: row.id, entity: "purchase", op, payload: row, createdAt: new Date().toISOString() });
  notify();
  if (navigator.onLine) void syncNow();
}

export async function saveLocalSale(row: Sale, op: "create" | "update" | "delete") {
  if (op === "delete") await db.sales.delete(row.id);
  else await db.sales.put(row);
  await db.pending.put({ id: row.id, entity: "sale", op, payload: row, createdAt: new Date().toISOString() });
  notify();
  if (navigator.onLine) void syncNow();
}

export async function saveLocalExpense(row: Expense, op: "create" | "update" | "delete") {
  if (op === "delete") await db.expenses.delete(row.id);
  else await db.expenses.put(row);
  await db.pending.put({ id: row.id, entity: "expense", op, payload: row, createdAt: new Date().toISOString() });
  notify();
  if (navigator.onLine) void syncNow();
}

export async function saveLocalFish(row: Fish, op: "create" | "update" | "delete") {
  await db.fish.put(op === "delete" ? { ...row, active: false } : row);
  await db.pending.put({
    id: row.id,
    entity: "fish",
    op,
    payload: op === "delete" ? { ...row, active: false } : row,
    createdAt: new Date().toISOString()
  });
  notify();
  if (navigator.onLine) void syncNow();
}

export async function saveLocalClosing(rows: DailyClosing[]) {
  const date = rows[0]?.businessDate;
  if (!date) return;
  const existing = await db.closings.where("businessDate").equals(date).toArray();
  await db.closings.bulkDelete(existing.map((e) => e.id));
  await db.closings.bulkPut(rows);
  await db.pending.put({
    id: rows[0].id,
    entity: "closing",
    op: "create",
    payload: rows,
    createdAt: new Date().toISOString()
  });
  notify();
  if (navigator.onLine) void syncNow();
}
