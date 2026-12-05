import { google } from "googleapis";
import { DEFAULT_FISH } from "../../shared/types.js";
import type { DailyClosing, Expense, Fish, Purchase, Sale, StoreSnapshot, SyncItem } from "../../shared/types.js";
import { parseServiceAccount } from "./env.js";
import { newId, nowIso } from "./ids.js";
import type { DataStore } from "./store.js";

export const SHEETS = {
  fish: "Fish_Master",
  purchases: "Daily_Purchases",
  sales: "Daily_Sales",
  expenses: "Daily_Expenses",
  closing: "Daily_Closing"
} as const;

export const HEADERS = {
  fish: ["id", "name", "malayalamName", "active", "createdAt"],
  purchases: [
    "id",
    "businessDate",
    "timestamp",
    "fishId",
    "fishName",
    "quantityKg",
    "purchaseRate",
    "purchaseAmount",
    "expectedSellingRate",
    "supplier",
    "remarks",
    "createdAt",
    "updatedAt"
  ],
  sales: [
    "id",
    "businessDate",
    "timestamp",
    "fishId",
    "fishName",
    "quantityKg",
    "sellingRate",
    "totalAmount",
    "paymentMethod",
    "cashAmount",
    "upiAmount",
    "creditAmount",
    "location",
    "remarks",
    "createdAt",
    "updatedAt"
  ],
  expenses: ["id", "businessDate", "category", "amount", "paymentMethod", "remarks", "createdAt", "updatedAt"],
  closing: [
    "id",
    "businessDate",
    "fishId",
    "fishName",
    "openingStockKg",
    "purchasedKg",
    "soldKg",
    "cleaningLossKg",
    "wastageKg",
    "closingStockKg",
    "closingStockValue",
    "wastageCost",
    "cashCollection",
    "upiCollection",
    "creditAmount",
    "remarks",
    "createdAt",
    "updatedAt"
  ]
} as const;

/**
 * Google Sheets concurrency:
 * The API has no row-level transactions. Two serverless instances can read-modify-write
 * the same sheet and last write wins. This app is owner-only / single operator.
 * We mitigate with UUID idempotency (create with an existing id updates in place)
 * and an in-process write queue. Cross-instance races remain possible.
 */
export class SheetsStore implements DataStore {
  source = "sheets" as const;
  private queue: Promise<void> = Promise.resolve();
  private spreadsheetId = process.env.GOOGLE_SHEETS_ID ?? "";

  private run<T>(fn: () => Promise<T>): Promise<T> {
    const next = this.queue.then(fn, fn);
    this.queue = next.then(
      () => undefined,
      () => undefined
    );
    return next;
  }

  private async sheets() {
    const creds = parseServiceAccount();
    const auth = new google.auth.JWT({
      email: creds.client_email,
      key: creds.private_key,
      scopes: ["https://www.googleapis.com/auth/spreadsheets"]
    });
    return google.sheets({ version: "v4", auth });
  }

  async ensureSetup() {
    const sheets = await this.sheets();
    const meta = await sheets.spreadsheets.get({ spreadsheetId: this.spreadsheetId });
    const existing = new Set((meta.data.sheets ?? []).map((s) => s.properties?.title).filter(Boolean) as string[]);
    const needed: { title: string; headers: readonly string[] }[] = [
      { title: SHEETS.fish, headers: HEADERS.fish },
      { title: SHEETS.purchases, headers: HEADERS.purchases },
      { title: SHEETS.sales, headers: HEADERS.sales },
      { title: SHEETS.expenses, headers: HEADERS.expenses },
      { title: SHEETS.closing, headers: HEADERS.closing }
    ];
    const add = needed.filter((n) => !existing.has(n.title)).map((n) => ({ addSheet: { properties: { title: n.title } } }));
    if (add.length) {
      await sheets.spreadsheets.batchUpdate({
        spreadsheetId: this.spreadsheetId,
        requestBody: { requests: add }
      });
    }
    for (const n of needed) {
      await this.ensureHeaders(n.title, n.headers);
    }
    const fishRows = await this.readObjects<Fish>(SHEETS.fish, HEADERS.fish, mapFish);
    if (fishRows.length === 0) {
      const createdAt = nowIso();
      const rows = DEFAULT_FISH.map((f) => ({
        id: newId(),
        name: f.name,
        malayalamName: f.malayalamName,
        active: true,
        createdAt
      }));
      await this.appendObjects(SHEETS.fish, HEADERS.fish, rows, serializeFish);
    }
  }

  private async ensureHeaders(title: string, headers: readonly string[]) {
    const sheets = await this.sheets();
    const res = await sheets.spreadsheets.values.get({
      spreadsheetId: this.spreadsheetId,
      range: `'${title}'!1:1`
    });
    const current = (res.data.values?.[0] ?? []).map(String);
    if (current.length === 0) {
      await sheets.spreadsheets.values.update({
        spreadsheetId: this.spreadsheetId,
        range: `'${title}'!A1`,
        valueInputOption: "RAW",
        requestBody: { values: [headers.slice()] }
      });
      return;
    }
    const missing = headers.filter((h) => !current.includes(h));
    if (!missing.length) return;
    const next = [...current, ...missing];
    await sheets.spreadsheets.values.update({
      spreadsheetId: this.spreadsheetId,
      range: `'${title}'!A1`,
      valueInputOption: "RAW",
      requestBody: { values: [next] }
    });
  }

  private async headerMap(title: string): Promise<string[]> {
    const sheets = await this.sheets();
    const res = await sheets.spreadsheets.values.get({
      spreadsheetId: this.spreadsheetId,
      range: `'${title}'!1:1`
    });
    return (res.data.values?.[0] ?? []).map(String);
  }

  private async readObjects<T>(title: string, fallbackHeaders: readonly string[], map: (r: Record<string, string>) => T): Promise<T[]> {
    const sheets = await this.sheets();
    const res = await sheets.spreadsheets.values.get({
      spreadsheetId: this.spreadsheetId,
      range: `'${title}'`
    });
    const values = res.data.values ?? [];
    if (values.length < 2) return [];
    const headers = (values[0] ?? fallbackHeaders).map(String);
    return values.slice(1).map((row) => {
      const rec: Record<string, string> = {};
      headers.forEach((h, i) => {
        rec[h] = String(row[i] ?? "");
      });
      return map(rec);
    });
  }

  private async appendObjects(title: string, headers: readonly string[], rows: object[], serialize: (row: object, headers: string[]) => string[]) {
    if (!rows.length) return;
    const sheets = await this.sheets();
    const hdrs = await this.headerMap(title);
    const cols = hdrs.length ? hdrs : [...headers];
    await sheets.spreadsheets.values.append({
      spreadsheetId: this.spreadsheetId,
      range: `'${title}'!A1`,
      valueInputOption: "RAW",
      insertDataOption: "INSERT_ROWS",
      requestBody: { values: rows.map((r) => serialize(r, cols)) }
    });
  }

  private async upsertById(title: string, headers: readonly string[], id: string, row: object, serialize: (row: object, headers: string[]) => string[]) {
    const sheets = await this.sheets();
    const res = await sheets.spreadsheets.values.get({
      spreadsheetId: this.spreadsheetId,
      range: `'${title}'`
    });
    const values = res.data.values ?? [];
    const hdrs = (values[0] ?? headers).map(String);
    const idIdx = hdrs.indexOf("id");
    let found = -1;
    for (let i = 1; i < values.length; i++) {
      if (String(values[i][idIdx] ?? "") === id) {
        found = i + 1;
        break;
      }
    }
    const line = serialize(row, hdrs);
    if (found === -1) {
      await sheets.spreadsheets.values.append({
        spreadsheetId: this.spreadsheetId,
        range: `'${title}'!A1`,
        valueInputOption: "RAW",
        insertDataOption: "INSERT_ROWS",
        requestBody: { values: [line] }
      });
      return;
    }
    await sheets.spreadsheets.values.update({
      spreadsheetId: this.spreadsheetId,
      range: `'${title}'!A${found}`,
      valueInputOption: "RAW",
      requestBody: { values: [line] }
    });
  }

  private async deleteById(title: string, id: string) {
    const sheets = await this.sheets();
    const meta = await sheets.spreadsheets.get({ spreadsheetId: this.spreadsheetId });
    const sheet = meta.data.sheets?.find((s) => s.properties?.title === title);
    const sheetId = sheet?.properties?.sheetId;
    if (sheetId == null) return;
    const res = await sheets.spreadsheets.values.get({
      spreadsheetId: this.spreadsheetId,
      range: `'${title}'`
    });
    const values = res.data.values ?? [];
    const hdrs = (values[0] ?? []).map(String);
    const idIdx = hdrs.indexOf("id");
    let found = -1;
    for (let i = 1; i < values.length; i++) {
      if (String(values[i][idIdx] ?? "") === id) {
        found = i;
        break;
      }
    }
    if (found === -1) return;
    await sheets.spreadsheets.batchUpdate({
      spreadsheetId: this.spreadsheetId,
      requestBody: {
        requests: [
          {
            deleteDimension: {
              range: { sheetId, dimension: "ROWS", startIndex: found, endIndex: found + 1 }
            }
          }
        ]
      }
    });
  }

  async getSnapshot(): Promise<StoreSnapshot> {
    const [fish, purchases, sales, expenses, closings] = await Promise.all([
      this.listFish(),
      this.listPurchases(),
      this.listSales(),
      this.listExpenses(),
      this.listClosings()
    ]);
    return { fish, purchases, sales, expenses, closings };
  }

  async listFish() {
    return this.readObjects(SHEETS.fish, HEADERS.fish, mapFish);
  }

  async upsertFish(fish: Fish) {
    return this.run(async () => {
      await this.upsertById(SHEETS.fish, HEADERS.fish, fish.id, fish, serializeFish);
      return fish;
    });
  }

  async listPurchases() {
    return this.readObjects(SHEETS.purchases, HEADERS.purchases, mapPurchase);
  }

  async upsertPurchase(row: Purchase) {
    return this.run(async () => {
      await this.upsertById(SHEETS.purchases, HEADERS.purchases, row.id, row, serializePurchase);
      return row;
    });
  }

  async deletePurchase(id: string) {
    return this.run(() => this.deleteById(SHEETS.purchases, id));
  }

  async listSales() {
    return this.readObjects(SHEETS.sales, HEADERS.sales, mapSale);
  }

  async upsertSale(row: Sale) {
    return this.run(async () => {
      await this.upsertById(SHEETS.sales, HEADERS.sales, row.id, row, serializeSale);
      return row;
    });
  }

  async deleteSale(id: string) {
    return this.run(() => this.deleteById(SHEETS.sales, id));
  }

  async listExpenses() {
    return this.readObjects(SHEETS.expenses, HEADERS.expenses, mapExpense);
  }

  async upsertExpense(row: Expense) {
    return this.run(async () => {
      await this.upsertById(SHEETS.expenses, HEADERS.expenses, row.id, row, serializeExpense);
      return row;
    });
  }

  async deleteExpense(id: string) {
    return this.run(() => this.deleteById(SHEETS.expenses, id));
  }

  async listClosings() {
    return this.readObjects(SHEETS.closing, HEADERS.closing, mapClosing);
  }

  async replaceClosingsForDate(businessDate: string, rows: DailyClosing[]) {
    return this.run(async () => {
      const existing = await this.listClosings();
      for (const row of existing.filter((c) => c.businessDate === businessDate)) {
        await this.deleteById(SHEETS.closing, row.id);
      }
      for (const row of rows) {
        await this.upsertById(SHEETS.closing, HEADERS.closing, row.id, row, serializeClosing);
      }
      return rows;
    });
  }

  async applySync(items: SyncItem[]) {
    const results: { id: string; ok: boolean; error?: string }[] = [];
    for (const item of items) {
      try {
        if (item.entity === "fish") {
          if (item.op === "delete") {
            const fish = item.payload as Fish;
            await this.upsertFish({ ...fish, active: false });
          } else await this.upsertFish(item.payload as Fish);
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

function num(v: string): number {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
}

function bool(v: string): boolean {
  return v === "true" || v === "TRUE" || v === "1" || v === "yes";
}

function mapFish(r: Record<string, string>): Fish {
  return {
    id: r.id,
    name: r.name,
    malayalamName: r.malayalamName,
    active: bool(r.active),
    createdAt: r.createdAt
  };
}

function serializeFish(row: object, headers: string[]): string[] {
  const f = row as Fish;
  const rec: Record<string, string> = {
    id: f.id,
    name: f.name,
    malayalamName: f.malayalamName,
    active: String(f.active),
    createdAt: f.createdAt
  };
  return headers.map((h) => rec[h] ?? "");
}

function mapPurchase(r: Record<string, string>): Purchase {
  return {
    id: r.id,
    businessDate: r.businessDate,
    timestamp: r.timestamp,
    fishId: r.fishId,
    fishName: r.fishName,
    quantityKg: num(r.quantityKg),
    purchaseRate: num(r.purchaseRate),
    purchaseAmount: num(r.purchaseAmount),
    expectedSellingRate: num(r.expectedSellingRate),
    supplier: r.supplier ?? "",
    remarks: r.remarks ?? "",
    createdAt: r.createdAt,
    updatedAt: r.updatedAt
  };
}

function serializePurchase(row: object, headers: string[]): string[] {
  const p = row as Purchase;
  const rec: Record<string, string> = {
    id: p.id,
    businessDate: p.businessDate,
    timestamp: p.timestamp,
    fishId: p.fishId,
    fishName: p.fishName,
    quantityKg: String(p.quantityKg),
    purchaseRate: String(p.purchaseRate),
    purchaseAmount: String(p.purchaseAmount),
    expectedSellingRate: String(p.expectedSellingRate),
    supplier: p.supplier,
    remarks: p.remarks,
    createdAt: p.createdAt,
    updatedAt: p.updatedAt
  };
  return headers.map((h) => rec[h] ?? "");
}

function mapSale(r: Record<string, string>): Sale {
  return {
    id: r.id,
    businessDate: r.businessDate,
    timestamp: r.timestamp,
    fishId: r.fishId,
    fishName: r.fishName,
    quantityKg: num(r.quantityKg),
    sellingRate: num(r.sellingRate),
    totalAmount: num(r.totalAmount),
    paymentMethod: (r.paymentMethod || "unspecified") as Sale["paymentMethod"],
    cashAmount: num(r.cashAmount),
    upiAmount: num(r.upiAmount),
    creditAmount: num(r.creditAmount),
    location: r.location ?? "",
    remarks: r.remarks ?? "",
    createdAt: r.createdAt,
    updatedAt: r.updatedAt
  };
}

function serializeSale(row: object, headers: string[]): string[] {
  const s = row as Sale;
  const rec: Record<string, string> = {
    id: s.id,
    businessDate: s.businessDate,
    timestamp: s.timestamp,
    fishId: s.fishId,
    fishName: s.fishName,
    quantityKg: String(s.quantityKg),
    sellingRate: String(s.sellingRate),
    totalAmount: String(s.totalAmount),
    paymentMethod: s.paymentMethod,
    cashAmount: String(s.cashAmount),
    upiAmount: String(s.upiAmount),
    creditAmount: String(s.creditAmount),
    location: s.location,
    remarks: s.remarks,
    createdAt: s.createdAt,
    updatedAt: s.updatedAt
  };
  return headers.map((h) => rec[h] ?? "");
}

function mapExpense(r: Record<string, string>): Expense {
  return {
    id: r.id,
    businessDate: r.businessDate,
    category: r.category,
    amount: num(r.amount),
    paymentMethod: (r.paymentMethod || "unspecified") as Expense["paymentMethod"],
    remarks: r.remarks ?? "",
    createdAt: r.createdAt,
    updatedAt: r.updatedAt
  };
}

function serializeExpense(row: object, headers: string[]): string[] {
  const e = row as Expense;
  const rec: Record<string, string> = {
    id: e.id,
    businessDate: e.businessDate,
    category: e.category,
    amount: String(e.amount),
    paymentMethod: e.paymentMethod,
    remarks: e.remarks,
    createdAt: e.createdAt,
    updatedAt: e.updatedAt
  };
  return headers.map((h) => rec[h] ?? "");
}

function mapClosing(r: Record<string, string>): DailyClosing {
  return {
    id: r.id,
    businessDate: r.businessDate,
    fishId: r.fishId,
    fishName: r.fishName,
    openingStockKg: num(r.openingStockKg),
    purchasedKg: num(r.purchasedKg),
    soldKg: num(r.soldKg),
    cleaningLossKg: num(r.cleaningLossKg),
    wastageKg: num(r.wastageKg),
    closingStockKg: num(r.closingStockKg),
    closingStockValue: num(r.closingStockValue),
    wastageCost: num(r.wastageCost),
    cashCollection: num(r.cashCollection),
    upiCollection: num(r.upiCollection),
    creditAmount: num(r.creditAmount),
    remarks: r.remarks ?? "",
    createdAt: r.createdAt,
    updatedAt: r.updatedAt
  };
}

function serializeClosing(row: object, headers: string[]): string[] {
  const c = row as DailyClosing;
  const rec: Record<string, string> = {
    id: c.id,
    businessDate: c.businessDate,
    fishId: c.fishId,
    fishName: c.fishName,
    openingStockKg: String(c.openingStockKg),
    purchasedKg: String(c.purchasedKg),
    soldKg: String(c.soldKg),
    cleaningLossKg: String(c.cleaningLossKg),
    wastageKg: String(c.wastageKg),
    closingStockKg: String(c.closingStockKg),
    closingStockValue: String(c.closingStockValue),
    wastageCost: String(c.wastageCost),
    cashCollection: String(c.cashCollection),
    upiCollection: String(c.upiCollection),
    creditAmount: String(c.creditAmount),
    remarks: c.remarks,
    createdAt: c.createdAt,
    updatedAt: c.updatedAt
  };
  return headers.map((h) => rec[h] ?? "");
}
