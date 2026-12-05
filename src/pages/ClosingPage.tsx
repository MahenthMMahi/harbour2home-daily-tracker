import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { buildClosingLines } from "../../shared/calculations";
import { businessDate } from "../../shared/dates";
import { formatINR, formatKg } from "../../shared/money";
import type { DailyClosing, Purchase, Sale } from "../../shared/types";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useFish } from "@/hooks/useFish";
import { api } from "@/lib/api";
import { db } from "@/lib/db";
import { saveLocalClosing } from "@/lib/sync";

export function ClosingPage() {
  const { fish } = useFish();
  const [date, setDate] = useState(businessDate());
  const [purchases, setPurchases] = useState<Purchase[]>([]);
  const [sales, setSales] = useState<Sale[]>([]);
  const [closings, setClosings] = useState<DailyClosing[]>([]);
  const [physical, setPhysical] = useState<Record<string, { openingStockKg: string; physicalClosingKg: string; cleaningLossKg: string; wastageKg: string }>>({});
  const [cash, setCash] = useState("");
  const [upi, setUpi] = useState("");
  const [credit, setCredit] = useState("");
  const [remarks, setRemarks] = useState("");

  useEffect(() => {
    void (async () => {
      const [p, s] = await Promise.all([db.purchases.toArray(), db.sales.toArray()]);
      setPurchases(p);
      setSales(s);
      try {
        const res = await api<{ saved: DailyClosing[] }>(`/api/closing?date=${date}`);
        setClosings(res.saved);
        const next: typeof physical = {};
        for (const row of res.saved) {
          next[row.fishId] = {
            openingStockKg: String(row.openingStockKg),
            physicalClosingKg: String(row.closingStockKg),
            cleaningLossKg: String(row.cleaningLossKg),
            wastageKg: String(row.wastageKg)
          };
          setCash(String(row.cashCollection));
          setUpi(String(row.upiCollection));
          setCredit(String(row.creditAmount));
          setRemarks(row.remarks);
        }
        setPhysical(next);
      } catch {
        setClosings(await db.closings.toArray());
      }
    })();
  }, [date]);

  const lines = useMemo(
    () =>
      buildClosingLines({
        businessDate: date,
        fish,
        purchases,
        sales,
        closings,
        physical: Object.fromEntries(
          Object.entries(physical).map(([id, v]) => [
            id,
            {
              openingStockKg: Number(v.openingStockKg) || 0,
              physicalClosingKg: Number(v.physicalClosingKg) || 0,
              cleaningLossKg: Number(v.cleaningLossKg) || 0,
              wastageKg: Number(v.wastageKg) || 0
            }
          ])
        )
      }),
    [date, fish, purchases, sales, closings, physical]
  );

  function update(id: string, key: "openingStockKg" | "physicalClosingKg" | "cleaningLossKg" | "wastageKg", value: string) {
    setPhysical((prev) => ({
      ...prev,
      [id]: {
        openingStockKg: prev[id]?.openingStockKg ?? "0",
        physicalClosingKg: prev[id]?.physicalClosingKg ?? "0",
        cleaningLossKg: prev[id]?.cleaningLossKg ?? "0",
        wastageKg: prev[id]?.wastageKg ?? "0",
        [key]: value
      }
    }));
  }

  async function save() {
    const rows: DailyClosing[] = lines.map((line) => ({
      id: crypto.randomUUID(),
      businessDate: date,
      fishId: line.fishId,
      fishName: line.fishName,
      openingStockKg: line.openingStockKg,
      purchasedKg: line.purchasedKg,
      soldKg: line.soldKg,
      cleaningLossKg: line.cleaningLossKg,
      wastageKg: line.wastageKg,
      closingStockKg: line.physicalClosingKg,
      closingStockValue: line.closingStockValue,
      wastageCost: line.wastageCost,
      cashCollection: Number(cash) || 0,
      upiCollection: Number(upi) || 0,
      creditAmount: Number(credit) || 0,
      remarks,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    }));
    await saveLocalClosing(rows);
    toast.success("Daily closing saved");
  }

  return (
    <div className="space-y-4">
      <h2 className="text-xl font-extrabold">Daily closing</h2>
      <div className="space-y-1">
        <Label>Business date</Label>
        <Input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
      </div>
      {lines.map((line) => (
        <Card key={line.fishId}>
          <CardContent className="space-y-2 p-4">
            <p className="font-bold">{line.fishName}</p>
            <p className="text-xs text-muted-foreground">Bought {formatKg(line.purchasedKg)} · Sold {formatKg(line.soldKg)} · WAC {formatINR(line.weightedAvgCost)}/kg</p>
            <div className="grid grid-cols-2 gap-2">
              <Field label="Opening kg" value={physical[line.fishId]?.openingStockKg ?? String(line.openingStockKg)} onChange={(v) => update(line.fishId, "openingStockKg", v)} />
              <Field label="Physical close kg" value={physical[line.fishId]?.physicalClosingKg ?? ""} onChange={(v) => update(line.fishId, "physicalClosingKg", v)} />
              <Field label="Cleaning loss kg" value={physical[line.fishId]?.cleaningLossKg ?? "0"} onChange={(v) => update(line.fishId, "cleaningLossKg", v)} />
              <Field label="Wastage kg" value={physical[line.fishId]?.wastageKg ?? "0"} onChange={(v) => update(line.fishId, "wastageKg", v)} />
            </div>
            <p className="text-sm">Expected remaining <b>{formatKg(line.expectedClosingKg)}</b></p>
            <p className="text-sm">Difference <b>{formatKg(line.differenceKg)}</b></p>
            <p className="text-xs text-muted-foreground">Inventory value {formatINR(line.closingStockValue)} · Wastage cost {formatINR(line.wastageCost)} · COGS {formatINR(line.cogs)}</p>
            {!line.valuationReliable && <p className="text-xs text-ocean">Estimated valuation — purchase history incomplete.</p>}
          </CardContent>
        </Card>
      ))}
      <Card>
        <CardContent className="space-y-2 p-4">
          <p className="font-bold">Collections</p>
          <Field label="Cash" value={cash} onChange={setCash} />
          <Field label="UPI" value={upi} onChange={setUpi} />
          <Field label="Credit" value={credit} onChange={setCredit} />
          <Textarea placeholder="Remarks" value={remarks} onChange={(e) => setRemarks(e.target.value)} />
        </CardContent>
      </Card>
      <Button className="w-full" size="lg" onClick={() => void save()}>Save closing</Button>
    </div>
  );
}

function Field({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  return (
    <div className="space-y-1">
      <Label>{label}</Label>
      <Input inputMode="decimal" value={value} onChange={(e) => onChange(e.target.value)} />
    </div>
  );
}
