import { describe, expect, it } from "vitest";
import { buildClosingLines, dashboardStats, expectedRemainingKg, periodProfit, purchaseAmount } from "./calculations";
import type { Fish, Purchase, Sale, StoreSnapshot } from "./types";

const fish: Fish[] = [
  { id: "f1", name: "Mathi", malayalamName: "മത്തി", active: true, createdAt: "2026-01-01T00:00:00.000Z" }
];

function snap(partial: Partial<StoreSnapshot> = {}): StoreSnapshot {
  return { fish, purchases: [], sales: [], expenses: [], closings: [], ...partial };
}

describe("purchase amount", () => {
  it("multiplies quantity and rate", () => {
    expect(purchaseAmount(10, 120.5)).toBe(1205);
  });
});

describe("stock and COGS", () => {
  it("does not treat remaining purchase as COGS", () => {
    const purchases: Purchase[] = [
      {
        id: "p1",
        businessDate: "2026-12-05",
        timestamp: "2026-12-05T02:00:00.000Z",
        fishId: "f1",
        fishName: "Mathi",
        quantityKg: 10,
        purchaseRate: 100,
        purchaseAmount: 1000,
        expectedSellingRate: 140,
        supplier: "Harbour",
        remarks: "",
        createdAt: "2026-12-05T02:00:00.000Z",
        updatedAt: "2026-12-05T02:00:00.000Z"
      }
    ];
    const sales: Sale[] = [
      {
        id: "s1",
        businessDate: "2026-12-05",
        timestamp: "2026-12-05T06:00:00.000Z",
        fishId: "f1",
        fishName: "Mathi",
        quantityKg: 4,
        sellingRate: 150,
        totalAmount: 600,
        paymentMethod: "cash",
        cashAmount: 600,
        upiAmount: 0,
        creditAmount: 0,
        location: "Kozhikode",
        remarks: "",
        createdAt: "2026-12-05T06:00:00.000Z",
        updatedAt: "2026-12-05T06:00:00.000Z"
      }
    ];
    const snapshot = snap({
      purchases,
      sales,
      closings: [
        {
          id: "c1",
          businessDate: "2026-12-05",
          fishId: "f1",
          fishName: "Mathi",
          openingStockKg: 0,
          purchasedKg: 10,
          soldKg: 4,
          cleaningLossKg: 0,
          wastageKg: 1,
          closingStockKg: 5,
          closingStockValue: 500,
          wastageCost: 100,
          cashCollection: 600,
          upiCollection: 0,
          creditAmount: 0,
          remarks: "",
          createdAt: "2026-12-05T12:00:00.000Z",
          updatedAt: "2026-12-05T12:00:00.000Z"
        }
      ]
    });
    const profit = periodProfit(snapshot, { from: "2026-12-05", to: "2026-12-05" });
    expect(profit.cogs).toBe(400);
    expect(profit.wastageCost).toBe(100);
    expect(profit.grossProfit).toBe(100);
    expect(profit.profitIsEstimated).toBe(false);
    expect(profit.purchase).toBe(1000);
  });

  it("marks profit as estimated when closing is missing", () => {
    const snapshot = snap({
      purchases: [
        {
          id: "p1",
          businessDate: "2026-12-05",
          timestamp: "2026-12-05T02:00:00.000Z",
          fishId: "f1",
          fishName: "Mathi",
          quantityKg: 10,
          purchaseRate: 100,
          purchaseAmount: 1000,
          expectedSellingRate: 140,
          supplier: "",
          remarks: "",
          createdAt: "2026-12-05T02:00:00.000Z",
          updatedAt: "2026-12-05T02:00:00.000Z"
        }
      ]
    });
    const stats = dashboardStats(snapshot, "2026-12-05", "mock");
    expect(stats.profitIsEstimated).toBe(true);
    expect(stats.profitNote.toLowerCase()).toContain("estimated");
  });

  it("computes expected remaining and difference", () => {
    expect(expectedRemainingKg({ openingStockKg: 2, purchasedKg: 10, soldKg: 7, cleaningLossKg: 0.5, wastageKg: 0.5 })).toBe(4);
    const lines = buildClosingLines({
      businessDate: "2026-12-05",
      fish,
      purchases: [
        {
          id: "p1",
          businessDate: "2026-12-05",
          timestamp: "2026-12-05T02:00:00.000Z",
          fishId: "f1",
          fishName: "Mathi",
          quantityKg: 10,
          purchaseRate: 80,
          purchaseAmount: 800,
          expectedSellingRate: 120,
          supplier: "",
          remarks: "",
          createdAt: "2026-12-05T02:00:00.000Z",
          updatedAt: "2026-12-05T02:00:00.000Z"
        }
      ],
      sales: [
        {
          id: "s1",
          businessDate: "2026-12-05",
          timestamp: "2026-12-05T06:00:00.000Z",
          fishId: "f1",
          fishName: "Mathi",
          quantityKg: 3,
          sellingRate: 120,
          totalAmount: 360,
          paymentMethod: "upi",
          cashAmount: 0,
          upiAmount: 360,
          creditAmount: 0,
          location: "",
          remarks: "",
          createdAt: "2026-12-05T06:00:00.000Z",
          updatedAt: "2026-12-05T06:00:00.000Z"
        }
      ],
      closings: [],
      physical: {
        f1: { openingStockKg: 1, physicalClosingKg: 7.5, cleaningLossKg: 0.2, wastageKg: 0.3 }
      }
    });
    expect(lines[0].expectedClosingKg).toBe(7.5);
    expect(lines[0].differenceKg).toBe(0);
    expect(lines[0].weightedAvgCost).toBeCloseTo(80);
    expect(lines[0].cogs).toBe(240);
  });
});
