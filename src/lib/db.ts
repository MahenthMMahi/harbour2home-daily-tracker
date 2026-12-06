import Dexie, { type Table } from "dexie";
import type { DailyClosing, Expense, Fish, Purchase, Sale, SyncEntity, SyncItem, SyncOpType, SyncPayload } from "../../shared/types";

export type CachedTables = {
  fish: Fish;
  purchases: Purchase;
  sales: Sale;
  expenses: Expense;
  closings: DailyClosing;
};

class HarbourDB extends Dexie {
  pending!: Table<SyncItem, string>;
  fish!: Table<Fish, string>;
  purchases!: Table<Purchase, string>;
  sales!: Table<Sale, string>;
  expenses!: Table<Expense, string>;
  closings!: Table<DailyClosing, string>;
  meta!: Table<{ key: string; value: string }, string>;

  constructor(name = "harbour2home") {
    super(name);
    this.version(1).stores({
      pending: "id, entity, createdAt",
      fish: "id, name, active",
      purchases: "id, businessDate, fishId, timestamp",
      sales: "id, businessDate, fishId, timestamp",
      expenses: "id, businessDate, category",
      closings: "id, businessDate, fishId",
      meta: "key"
    });
  }
}

export const db = new HarbourDB();
export const legacyDeviceDb = new HarbourDB("harbour2home-device");

export async function queueOp(entity: SyncEntity, op: "create" | "update", payload: SyncPayload, id: string): Promise<void>;
export async function queueOp(entity: SyncEntity, op: "delete", payload: SyncPayload | undefined, id: string): Promise<void>;
export async function queueOp(entity: SyncEntity, op: SyncOpType, payload: SyncPayload | undefined, id: string) {
  const base = { id, entity, createdAt: new Date().toISOString() };
  const item: SyncItem = op === "delete"
    ? { ...base, op, ...(payload === undefined ? {} : { payload }) }
    : payload === undefined
      ? (() => { throw new Error("Create and update operations require a payload"); })()
      : { ...base, op, payload };
  await db.pending.put(item);
}

export async function pendingCount() {
  return db.pending.count();
}
