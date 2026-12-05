import type { DailyClosing, Expense, Fish, Purchase, Sale, StoreSnapshot, SyncItem } from "../../shared/types.js";

export interface DataStore {
  source: "sheets" | "mock";
  ensureSetup(): Promise<void>;
  listFish(): Promise<Fish[]>;
  upsertFish(fish: Fish): Promise<Fish>;
  getSnapshot(): Promise<StoreSnapshot>;
  listPurchases(): Promise<Purchase[]>;
  upsertPurchase(row: Purchase): Promise<Purchase>;
  deletePurchase(id: string): Promise<void>;
  listSales(): Promise<Sale[]>;
  upsertSale(row: Sale): Promise<Sale>;
  deleteSale(id: string): Promise<void>;
  listExpenses(): Promise<Expense[]>;
  upsertExpense(row: Expense): Promise<Expense>;
  deleteExpense(id: string): Promise<void>;
  listClosings(): Promise<DailyClosing[]>;
  replaceClosingsForDate(businessDate: string, rows: DailyClosing[]): Promise<DailyClosing[]>;
  applySync(items: SyncItem[]): Promise<{ id: string; ok: boolean; error?: string }[]>;
}

let singleton: DataStore | null = null;
let source: "sheets" | "mock" | null = null;

export async function getStore(): Promise<DataStore> {
  const { mockStoreEnabled } = await import("./env.js");
  const mock = mockStoreEnabled();
  if (singleton && source === (mock ? "mock" : "sheets")) return singleton;
  if (mock) {
    const { MockStore } = await import("./mock-store.js");
    singleton = new MockStore();
    source = "mock";
  } else {
    const { SheetsStore } = await import("./sheets-store.js");
    singleton = new SheetsStore();
    source = "sheets";
  }
  await singleton.ensureSetup();
  return singleton;
}

export function resetStoreCache() {
  singleton = null;
  source = null;
}
