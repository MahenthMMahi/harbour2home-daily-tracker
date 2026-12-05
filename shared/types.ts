export const TIMEZONE = "Asia/Kolkata";
export const CURRENCY = "INR";
export const WEIGHT_UNIT = "kg";

export const PAYMENT_METHODS = ["cash", "upi", "credit", "mixed", "unspecified"] as const;
export type PaymentMethod = (typeof PAYMENT_METHODS)[number];

export const DEFAULT_EXPENSE_CATEGORIES = [
  "Fuel",
  "Ice",
  "Labour",
  "Packing",
  "Cleaning",
  "Harbour charges",
  "Transportation",
  "Vehicle maintenance",
  "Electricity",
  "Marketing",
  "Other"
] as const;

export const DEFAULT_FISH: { name: string; malayalamName: string }[] = [
  { name: "Mathi", malayalamName: "മത്തി" },
  { name: "Ayala", malayalamName: "അയല" },
  { name: "Choora", malayalamName: "ചൂര" },
  { name: "Neymeen", malayalamName: "നെയ്മീൻ" },
  { name: "Konch", malayalamName: "കൊഞ്ച്" },
  { name: "Aavoli", malayalamName: "ആവോലി" },
  { name: "Vaala", malayalamName: "വാള" },
  { name: "Netholi", malayalamName: "നെത്തോലി" },
  { name: "Kilimeen", malayalamName: "കിളിമീൻ" },
  { name: "Karimeen", malayalamName: "കരിമീൻ" }
];

export type Fish = {
  id: string;
  name: string;
  malayalamName: string;
  active: boolean;
  createdAt: string;
};

export type Purchase = {
  id: string;
  businessDate: string;
  timestamp: string;
  fishId: string;
  fishName: string;
  quantityKg: number;
  purchaseRate: number;
  purchaseAmount: number;
  expectedSellingRate: number;
  supplier: string;
  remarks: string;
  createdAt: string;
  updatedAt: string;
};

export type Sale = {
  id: string;
  businessDate: string;
  timestamp: string;
  fishId: string;
  fishName: string;
  quantityKg: number;
  sellingRate: number;
  totalAmount: number;
  paymentMethod: PaymentMethod;
  cashAmount: number;
  upiAmount: number;
  creditAmount: number;
  location: string;
  remarks: string;
  createdAt: string;
  updatedAt: string;
};

export type Expense = {
  id: string;
  businessDate: string;
  category: string;
  amount: number;
  paymentMethod: PaymentMethod;
  remarks: string;
  createdAt: string;
  updatedAt: string;
};

export type ClosingLine = {
  fishId: string;
  fishName: string;
  openingStockKg: number;
  purchasedKg: number;
  soldKg: number;
  cleaningLossKg: number;
  wastageKg: number;
  expectedClosingKg: number;
  physicalClosingKg: number;
  differenceKg: number;
  weightedAvgCost: number;
  closingStockValue: number;
  wastageCost: number;
  cogs: number;
  valuationReliable: boolean;
};

export type DailyClosing = {
  id: string;
  businessDate: string;
  fishId: string;
  fishName: string;
  openingStockKg: number;
  purchasedKg: number;
  soldKg: number;
  cleaningLossKg: number;
  wastageKg: number;
  closingStockKg: number;
  closingStockValue: number;
  wastageCost: number;
  cashCollection: number;
  upiCollection: number;
  creditAmount: number;
  remarks: string;
  createdAt: string;
  updatedAt: string;
};

export type DatePreset =
  | "today"
  | "yesterday"
  | "this_week"
  | "last_week"
  | "this_month"
  | "last_month"
  | "this_year"
  | "custom";

export type DateRange = {
  from: string;
  to: string;
};

export type DashboardStats = {
  businessDate: string;
  revenue: number;
  purchaseAmount: number;
  expenses: number;
  purchasedKg: number;
  soldKg: number;
  remainingStockKg: number;
  wastageKg: number;
  grossProfit: number;
  netOperatingProfit: number;
  profitIsEstimated: boolean;
  profitNote: string;
  cashCollection: number;
  upiCollection: number;
  creditAmount: number;
  topSellingFish: { fishId: string; fishName: string; quantityKg: number; revenue: number } | null;
  recent: Array<{ id: string; type: "purchase" | "sale" | "expense"; title: string; amount: number; at: string }>;
  dataSource: "sheets" | "mock";
};

export type ReportPayload = {
  range: DateRange;
  revenueTrend: { date: string; revenue: number; purchase: number; profit: number }[];
  fishSales: { fishId: string; fishName: string; quantityKg: number; revenue: number; avgSellingRate: number }[];
  purchasePriceHistory: { date: string; fishId: string; fishName: string; avgRate: number }[];
  sellingPriceHistory: { date: string; fishId: string; fishName: string; avgRate: number }[];
  weekdayPerformance: { weekday: string; revenue: number; quantityKg: number }[];
  expenseBreakdown: { category: string; amount: number }[];
  wastage: { fishId: string; fishName: string; wastageKg: number; wastageCost: number }[];
  locationSales: { location: string; revenue: number; quantityKg: number }[];
  monthly: { month: string; revenue: number; purchase: number; expenses: number; profit: number }[];
  yearly: { year: string; revenue: number; purchase: number; expenses: number; profit: number }[];
  totals: {
    revenue: number;
    purchase: number;
    expenses: number;
    soldKg: number;
    avgSellingPrice: number;
    grossProfit: number;
    netOperatingProfit: number;
    profitIsEstimated: boolean;
  };
};

export type SyncOpType = "create" | "update" | "delete";
export type SyncEntity = "fish" | "purchase" | "sale" | "expense" | "closing";

type SyncItemBase = {
  id: string;
  entity: SyncEntity;
  createdAt: string;
};
export type SyncItem =
  | (SyncItemBase & { op: "create" | "update"; payload: SyncPayload })
  | (SyncItemBase & { op: "delete"; payload?: SyncPayload });
export type SyncPayload = Record<string, unknown> | unknown[];

export type StoreSnapshot = {
  fish: Fish[];
  purchases: Purchase[];
  sales: Sale[];
  expenses: Expense[];
  closings: DailyClosing[];
};
