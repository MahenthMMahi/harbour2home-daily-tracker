import { ShoppingBag } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { toast } from "sonner";
import { datetimeLocalValue, formatDateTime, fromDatetimeLocal } from "../../shared/dates";
import { formatINR, formatKg, roundMoney } from "../../shared/money";
import type { Purchase } from "../../shared/types";
import { EmptyState } from "@/components/EmptyState";
import { FishChips } from "@/components/FishChips";
import { ConfirmDialog, Dialog } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useFish } from "@/hooks/useFish";
import { api } from "@/lib/api";
import { db } from "@/lib/db";
import { saveLocalPurchase } from "@/lib/sync";

const empty = {
  when: datetimeLocalValue(),
  fishId: "",
  quantityKg: "",
  purchaseRate: "",
  expectedSellingRate: "",
  supplier: "",
  remarks: ""
};

export function PurchasesPage() {
  const { fish } = useFish();
  const [items, setItems] = useState<Purchase[]>([]);
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState(empty);
  const [editing, setEditing] = useState<Purchase | null>(null);
  const [del, setDel] = useState<Purchase | null>(null);
  const [params, setParams] = useSearchParams();

  async function load() {
    const local = await db.purchases.orderBy("timestamp").reverse().toArray();
    setItems(local);
    try {
      const res = await api<{ items: Purchase[] }>("/api/purchases");
      setItems(res.items.sort((a, b) => b.timestamp.localeCompare(a.timestamp)));
      await db.purchases.clear();
      await db.purchases.bulkPut(res.items);
    } catch {
      /* offline cache */
    }
  }

  useEffect(() => {
    void load();
  }, []);

  useEffect(() => {
    if (params.get("new") === "1") {
      setEditing(null);
      setForm({ ...empty, when: datetimeLocalValue(), fishId: fish[0]?.id ?? "" });
      setOpen(true);
      params.delete("new");
      setParams(params, { replace: true });
    }
  }, [params, fish, setParams]);

  const qty = Number(form.quantityKg) || 0;
  const rate = Number(form.purchaseRate) || 0;
  const exp = Number(form.expectedSellingRate) || 0;
  const amount = roundMoney(qty * rate);
  const expectedRev = roundMoney(qty * exp);
  const selected = fish.find((f) => f.id === form.fishId);

  async function save() {
    if (!selected) return toast.error("Choose a fish");
    const { businessDate, timestamp } = fromDatetimeLocal(form.when);
    const row: Purchase = {
      id: editing?.id ?? crypto.randomUUID(),
      businessDate,
      timestamp,
      fishId: selected.id,
      fishName: selected.name,
      quantityKg: qty,
      purchaseRate: rate,
      purchaseAmount: amount,
      expectedSellingRate: exp,
      supplier: form.supplier,
      remarks: form.remarks,
      createdAt: editing?.createdAt ?? new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };
    await saveLocalPurchase(row, editing ? "update" : "create");
    toast.success("Purchase saved");
    setOpen(false);
    await load();
  }

  const todayTotal = useMemo(
    () => items.filter((i) => i.businessDate === items[0]?.businessDate).reduce((s, i) => s + i.purchaseAmount, 0),
    [items]
  );

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h2 className="text-xl font-extrabold">Purchases</h2>
        <Button onClick={() => { setEditing(null); setForm({ ...empty, when: datetimeLocalValue(), fishId: fish.find((f) => f.active)?.id ?? "" }); setOpen(true); }}>Add</Button>
      </div>
      {!items.length ? (
        <EmptyState icon={ShoppingBag} title="No purchases yet" description="Log harbour purchases as you buy." actionLabel="Add purchase" onAction={() => setOpen(true)} />
      ) : (
        <div className="space-y-2">
          <p className="text-xs text-muted-foreground">Latest day total {formatINR(todayTotal)}</p>
          {items.map((p) => (
            <button key={p.id} className="w-full rounded-2xl border bg-card p-3 text-left" onClick={() => {
              setEditing(p);
              setForm({
                when: p.timestamp.slice(0, 16),
                fishId: p.fishId,
                quantityKg: String(p.quantityKg),
                purchaseRate: String(p.purchaseRate),
                expectedSellingRate: String(p.expectedSellingRate),
                supplier: p.supplier,
                remarks: p.remarks
              });
              setOpen(true);
            }}>
              <div className="flex justify-between">
                <div>
                  <p className="font-bold">{p.fishName}</p>
                  <p className="text-xs text-muted-foreground">{formatDateTime(p.timestamp)} · {formatKg(p.quantityKg)}</p>
                </div>
                <p className="font-extrabold">{formatINR(p.purchaseAmount)}</p>
              </div>
            </button>
          ))}
        </div>
      )}

      <Dialog open={open} onOpenChange={setOpen} title={editing ? "Edit purchase" : "Add purchase"}>
        <div className="space-y-3">
          <div className="space-y-1"><Label>Date and time</Label><Input type="datetime-local" value={form.when} onChange={(e) => setForm({ ...form, when: e.target.value })} /></div>
          <div className="space-y-1"><Label>Fish</Label><FishChips fish={fish} value={form.fishId} onChange={(fishId) => setForm({ ...form, fishId })} /></div>
          <div className="grid grid-cols-2 gap-2">
            <div className="space-y-1"><Label>Qty (kg)</Label><Input inputMode="decimal" value={form.quantityKg} onChange={(e) => setForm({ ...form, quantityKg: e.target.value })} /></div>
            <div className="space-y-1"><Label>Rate / kg</Label><Input inputMode="decimal" value={form.purchaseRate} onChange={(e) => setForm({ ...form, purchaseRate: e.target.value })} /></div>
          </div>
          <div className="space-y-1"><Label>Expected selling rate / kg</Label><Input inputMode="decimal" value={form.expectedSellingRate} onChange={(e) => setForm({ ...form, expectedSellingRate: e.target.value })} /></div>
          <div className="rounded-xl bg-muted p-3 text-sm">
            Purchase amount <b>{formatINR(amount)}</b>
            <div>Expected revenue <b>{formatINR(expectedRev)}</b></div>
          </div>
          <div className="space-y-1"><Label>Supplier</Label><Input value={form.supplier} onChange={(e) => setForm({ ...form, supplier: e.target.value })} /></div>
          <div className="space-y-1"><Label>Remarks</Label><Textarea value={form.remarks} onChange={(e) => setForm({ ...form, remarks: e.target.value })} /></div>
          <Button className="w-full" size="lg" onClick={() => void save()}>Save</Button>
          {editing && <Button variant="destructive" className="w-full" onClick={() => setDel(editing)}>Delete</Button>}
        </div>
      </Dialog>
      <ConfirmDialog
        open={Boolean(del)}
        onOpenChange={() => setDel(null)}
        title="Delete purchase?"
        description="This cannot be undone after sync."
        destructive
        onConfirm={() => {
          if (!del) return;
          void saveLocalPurchase(del, "delete").then(() => { toast.success("Deleted"); setOpen(false); setDel(null); void load(); });
        }}
      />
    </div>
  );
}
