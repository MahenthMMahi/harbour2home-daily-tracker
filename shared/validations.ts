import { z } from "zod";
import { PAYMENT_METHODS } from "./types.js";

const money = z.coerce.number().finite().min(0);
const kg = z.coerce.number().finite().min(0);
const dateStr = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const uuid = z.string().uuid();

export const fishInput = z.object({
  id: uuid.optional(),
  name: z.string().trim().min(1).max(80),
  malayalamName: z.string().trim().min(1).max(80),
  active: z.boolean().optional().default(true)
});

export const purchaseInput = z.object({
  id: uuid.optional(),
  businessDate: dateStr,
  timestamp: z.string().datetime(),
  fishId: uuid,
  fishName: z.string().min(1),
  quantityKg: kg.positive(),
  purchaseRate: money,
  expectedSellingRate: money,
  supplier: z.string().trim().max(120).default(""),
  remarks: z.string().trim().max(500).default("")
});

export const saleInputBase = z.object({
    id: uuid.optional(),
    businessDate: dateStr,
    timestamp: z.string().datetime(),
    fishId: uuid,
    fishName: z.string().min(1),
    quantityKg: kg.positive(),
    sellingRate: money,
    totalAmount: money.optional(),
    paymentMethod: z.enum(PAYMENT_METHODS),
    cashAmount: money.optional().default(0),
    upiAmount: money.optional().default(0),
    creditAmount: money.optional().default(0),
    location: z.string().trim().max(120).default(""),
    remarks: z.string().trim().max(500).default("")
  });

export const saleInput = saleInputBase.superRefine((val, ctx) => {
    if (val.paymentMethod === "mixed") {
      const sum = (val.cashAmount ?? 0) + (val.upiAmount ?? 0) + (val.creditAmount ?? 0);
      const total = val.totalAmount ?? val.quantityKg * val.sellingRate;
      if (Math.abs(sum - total) > 0.05) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: "Mixed payment amounts must add up to the sale total"
        });
      }
    }
  });

export const expenseInput = z.object({
  id: uuid.optional(),
  businessDate: dateStr,
  category: z.string().trim().min(1).max(80),
  amount: money.positive(),
  paymentMethod: z.enum(PAYMENT_METHODS),
  remarks: z.string().trim().max(500).default("")
});

export const closingLineInput = z.object({
  fishId: uuid,
  fishName: z.string().min(1),
  openingStockKg: kg,
  purchasedKg: kg,
  soldKg: kg,
  cleaningLossKg: kg,
  wastageKg: kg,
  closingStockKg: kg,
  closingStockValue: money,
  wastageCost: money
});

export const closingInput = z.object({
  businessDate: dateStr,
  cashCollection: money,
  upiCollection: money,
  creditAmount: money,
  remarks: z.string().trim().max(500).default(""),
  lines: z.array(closingLineInput).min(1)
});

export const loginInput = z.object({
  password: z.string().min(1).max(200)
});

export const reportQuery = z.object({
  preset: z
    .enum(["today", "yesterday", "this_week", "last_week", "this_month", "last_month", "this_year", "custom"])
    .default("today"),
  from: dateStr.optional(),
  to: dateStr.optional()
});

const syncItemBase = {
  id: uuid,
  entity: z.enum(["fish", "purchase", "sale", "expense", "closing"]),
  createdAt: z.string()
};

export const syncItemInput = z.discriminatedUnion("op", [
  z.object({ ...syncItemBase, op: z.enum(["create", "update"]), payload: z.union([z.record(z.string(), z.unknown()), z.array(z.unknown())]) }),
  z.object({ ...syncItemBase, op: z.literal("delete"), payload: z.union([z.record(z.string(), z.unknown()), z.array(z.unknown())]).optional() })
]);

export const syncInput = z.object({ items: z.array(syncItemInput) });
