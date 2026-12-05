import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { DEFAULT_FISH } from "../../shared/types.js";
import type { DailyClosing, Expense, Fish, Purchase, Sale, StoreSnapshot, SyncItem } from "../../shared/types.js";
import type { DataStore } from "./store.js";
import { newId, nowIso } from "./ids.js";

const FILE = path.join(process.cwd(), ".data", "mock-store.json");

type Db = StoreSnapshot;

function seed(): Db {
  const createdAt = nowIso();
  return {
    fish: DEFAULT_FISH.map((f) => ({
      id: newId(),
      name: f.name,
      malayalamName: f.malayalamName,
      active: true,
      createdAt
    })),
    purchases: [],
    sales: [],
    expenses: [],
    closings: []
  };
}

export class MockStore implements DataStore {
  source = "mock" as const;
  private db: Db = seed();
  private loaded = false;
  private queue: Promise<void> = Promise.resolve();

  private async persist() {
    await mkdir(path.dirname(FILE), { recursive: true });
    await writeFile(FILE, JSON.stringify(this.db, null, 2), "utf8");
  }

  async ensureSetup() {
    if (this.loaded) return;
    try {
      const raw = await readFile(FILE, "utf8");
      this.db = JSON.parse(raw) as Db;
    } catch {
      this.db = seed();
      await this.persist();
    }
    this.loaded = true;
  }

  private run<T>(fn: () => Promise<T>): Promise<T> {
    const next = this.queue.then(fn, fn);
    this.queue = next.then(
      () => undefined,
      () => undefined
    );
    return next;
  }

  async getSnapshot(): Promise<StoreSnapshot> {
    await this.ensureSetup();
    return structuredClone(this.db);
  }

  async listFish() {
    return (await this.getSnapshot()).fish;
  }

  async upsertFish(fish: Fish) {
    return this.run(async () => {
      const i = this.db.fish.findIndex((f) => f.id === fish.id);
      if (i >= 0) this.db.fish[i] = fish;
      else this.db.fish.push(fish);
      await this.persist();
      return fish;
    });
  }

  async listPurchases() {
    return (await this.getSnapshot()).purchases;
  }

  async upsertPurchase(row: Purchase) {
    return this.run(async () => {
      const i = this.db.purchases.findIndex((x) => x.id === row.id);
      if (i >= 0) this.db.purchases[i] = row;
      else this.db.purchases.push(row);
      await this.persist();
      return row;
    });
  }

  async deletePurchase(id: string) {
    return this.run(async () => {
      this.db.purchases = this.db.purchases.filter((x) => x.id !== id);
      await this.persist();
    });
  }

  async listSales() {
    return (await this.getSnapshot()).sales;
  }

  async upsertSale(row: Sale) {
    return this.run(async () => {
      const i = this.db.sales.findIndex((x) => x.id === row.id);
      if (i >= 0) this.db.sales[i] = row;
      else this.db.sales.push(row);
      await this.persist();
      return row;
    });
  }

  async deleteSale(id: string) {
    return this.run(async () => {
      this.db.sales = this.db.sales.filter((x) => x.id !== id);
      await this.persist();
    });
  }

  async listExpenses() {
    return (await this.getSnapshot()).expenses;
  }

  async upsertExpense(row: Expense) {
    return this.run(async () => {
      const i = this.db.expenses.findIndex((x) => x.id === row.id);
      if (i >= 0) this.db.expenses[i] = row;
      else this.db.expenses.push(row);
      await this.persist();
      return row;
    });
  }

  async deleteExpense(id: string) {
    return this.run(async () => {
      this.db.expenses = this.db.expenses.filter((x) => x.id !== id);
      await this.persist();
    });
  }

  async listClosings() {
    return (await this.getSnapshot()).closings;
  }

  async replaceClosingsForDate(businessDate: string, rows: DailyClosing[]) {
    return this.run(async () => {
      this.db.closings = this.db.closings.filter((c) => c.businessDate !== businessDate).concat(rows);
      await this.persist();
      return rows;
    });
  }

  async applySync(items: SyncItem[]) {
    const results: { id: string; ok: boolean; error?: string }[] = [];
    for (const item of items) {
      try {
        if (item.entity === "fish") {
          if (item.op === "delete") {
            this.db.fish = this.db.fish.map((f) => (f.id === item.id ? { ...f, active: false } : f));
          } else {
            await this.upsertFish(item.payload as Fish);
          }
        } else if (item.entity === "purchase") {
          if (item.op === "delete") await this.deletePurchase(item.id);
          else await this.upsertPurchase(item.payload as Purchase);
        } else if (item.entity === "sale") {
          if (item.op === "delete") await this.deleteSale(item.id);
          else await this.upsertSale(item.payload as Sale);
        } else if (item.entity === "expense") {
          if (item.op === "delete") await this.deleteExpense(item.id);
          else await this.upsertExpense(item.payload as Expense);
        } else if (item.entity === "closing") {
          const rows = item.payload as DailyClosing[];
          const date = rows[0]?.businessDate;
          if (date) await this.replaceClosingsForDate(date, rows);
        }
        results.push({ id: item.id, ok: true });
      } catch (e) {
        results.push({ id: item.id, ok: false, error: e instanceof Error ? e.message : "sync failed" });
      }
    }
    return results;
  }
}
