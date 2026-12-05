import { Fish } from "lucide-react";
import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { toast } from "sonner";
import { estimatedStockForFish } from "../../shared/calculations";
import { datetimeLocalValue, formatDateTime, fromDatetimeLocal } from "../../shared/dates";
import { formatINR, formatKg, roundMoney } from "../../shared/money";
import type { PaymentMethod, Sale, StoreSnapshot } from "../../shared/types";
import { EmptyState } from "@/components/EmptyState";
import { FishChips } from "@/components/FishChips";
import { Button } from "@/components/ui/button";
import { ConfirmDialog, Dialog } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useFish } from "@/hooks/useFish";
import { api } from "@/lib/api";
import { db } from "@/lib/db";
import { saveLocalSale } from "@/lib/sync";

const methods: { id: PaymentMethod; label: string }[] = [
  { id: "cash", label: "Cash" },
  { id: "upi", label: "UPI" },
  { id: "credit", label: "Credit" },
  { id: "mixed", label: "Mixed" },
  { id: "unspecified", label: "Unspecified" }
];

const empty = {
  when: datetimeLocalValue(),
  fishId: "",
  quantityKg: "",
  sellingRate: "",
  totalAmount: "",
  paymentMethod: "cash" as PaymentMethod,
  cashAmount: "",
  upiAmount: "",
  creditAmount: "",
  location: "",
  remarks: ""
};

export function SalesPage() {
  const { fish } = useFish();
  const [items, setItems] = useState<Sale[]>([]);
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState(empty);
  const [editing, setEditing] = useState<Sale | null>(null);
  const [del, setDel] = useState<Sale | null>(null);
  const [warn, setWarn] = useState<string | null>(null);
  const [params, setParams] = useSearchParams();

  async function load() {
    const local = await db.sales.orderBy("timestamp").reverse().toArray();
    setItems(local);
    try {
      const res = await api<{ items: Sale[] }>("/api/sales");
      setItems(res.items.sort((a, b) => b.timestamp.localeCompare(a.timestamp)));
      await db.sales.clear();
      await db.sales.bulkPut(res.items);
    } catch {
      /* offline */
    }
  }

  useEffect(() => { void load(); }, []);
  useEffect(() => {
    if (params.get("new") === "1") {
      setEditing(null);
      setForm({ ...empty, when: datetimeLocalValue(), fishId: fish.find((f) => f.active)?.id ?? "" });
      setOpen(true);
      params.delete("new");
      setParams(params, { replace: true });
    }
  }, [params, fish, setParams]);

  const qty = Number(form.quantityKg) || 0;
  const rate = Number(form.sellingRate) || 0;
  const autoTotal = roundMoney(qty * rate);
  const total = form.totalAmount === "" ? autoTotal : Number(form.totalAmount) || 0;
  const selected = fish.find((f) => f.id === form.fishId);

  async function persist() {
    if (!selected) return toast.error("Choose a fish");
    const { businessDate, timestamp } = fromDatetimeLocal(form.when);
    const row: Sale = {
      id: editing?.id ?? crypto.randomUUID(),
      businessDate,
      timestamp,
      fishId: selected.id,
      fishName: selected.name,
      quantityKg: qty,
      sellingRate: rate,
      totalAmount: total,
      paymentMethod: form.paymentMethod,
      cashAmount: form.paymentMethod === "mixed" ? Number(form.cashAmount) || 0 : 0,
      upiAmount: form.paymentMethod === "mixed" ? Number(form.upiAmount) || 0 : 0,
      creditAmount: form.paymentMethod === "mixed" ? Number(form.creditAmount) || 0 : 0,
      location: form.location,
      remarks: form.remarks,
      createdAt: editing?.createdAt ?? new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };
    if (form.paymentMethod === "cash") row.cashAmount = total;
    if (form.paymentMethod === "upi") row.upiAmount = total;
    if (form.paymentMethod === "credit") row.creditAmount = total;
    await saveLocalSale(row, editing ? "update" : "create");
    toast.success("Sale saved");
    setOpen(false);
    setWarn(null);
    await load();
  }

  async function save() {
    if (!selected) return toast.error("Choose a fish");
    const { businessDate } = fromDatetimeLocal(form.when);
    const snapshot: StoreSnapshot = {
      fish,
      purchases: await db.purchases.toArray(),
      sales: await db.sales.toArray(),
      expenses: [],
      closings: await db.closings.toArray()
    };
    const est = estimatedStockForFish(selected.id, businessDate, snapshot);
    if (est.warning) setWarn(est.warning);
    else await persist();
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h2 className="text-xl font-extrabold">Sales</h2>
        <Button onClick={() => { setEditing(null); setForm({ ...empty, when: datetimeLocalValue(), fishId: fish.find((f) => f.active)?.id ?? "" }); setOpen(true); }}>Add</Button>
      </div>
      {!items.length ? (
        <EmptyState icon={Fish} title="No sales yet" description="Record a single sale or a daily aggregated total." actionLabel="Add sale" onAction={() => setOpen(true)} />
      ) : (
        <div className="space-y-2">
          {items.map((s) => (
            <button key={s.id} className="w-full rounded-2xl border bg-card p-3 text-left" onClick={() => {
              setEditing(s);
              setForm({
                when: s.timestamp.slice(0, 16),
                fishId: s.fishId,
                quantityKg: String(s.quantityKg),
                sellingRate: String(s.sellingRate),
                totalAmount: String(s.totalAmount),
                paymentMethod: s.paymentMethod,
                cashAmount: String(s.cashAmount),
                upiAmount: String(s.upiAmount),
                creditAmount: String(s.creditAmount),
                location: s.location,
                remarks: s.remarks
              });
              setOpen(true);
            }}>
              <div className="flex justify-between">
                <div>
                  <p className="font-bold">{s.fishName}</p>
                  <p className="text-xs text-muted-foreground">{formatDateTime(s.timestamp)} · {formatKg(s.quantityKg)} · {s.paymentMethod}</p>
                </div>
                <p className="font-extrabold">{formatINR(s.totalAmount)}</p>
              </div>
            </button>
          ))}
        </div>
      )}

      <Dialog open={open} onOpenChange={setOpen} title={editing ? "Edit sale" : "Add sale"}>
        <div className="space-y-3">
          <div className="space-y-1"><Label>Date and time</Label><Input type="datetime-local" value={form.when} onChange={(e) => setForm({ ...form, when: e.target.value })} /></div>
          <FishChips fish={fish} value={form.fishId} onChange={(fishId) => setForm({ ...form, fishId })} />
          <div className="grid grid-cols-2 gap-2">
            <div className="space-y-1"><Label>Qty sold (kg)</Label><Input inputMode="decimal" value={form.quantityKg} onChange={(e) => setForm({ ...form, quantityKg: e.target.value, totalAmount: "" })} /></div>
            <div className="space-y-1"><Label>Selling rate / kg</Label><Input inputMode="decimal" value={form.sellingRate} onChange={(e) => setForm({ ...form, sellingRate: e.target.value, totalAmount: "" })} /></div>
          </div>
          <div className="space-y-1"><Label>Total amount</Label><Input inputMode="decimal" value={form.totalAmount} placeholder={String(autoTotal)} onChange={(e) => setForm({ ...form, totalAmount: e.target.value })} /></div>
          <p className="text-sm">Revenue <b>{formatINR(total)}</b></p>
          <div className="flex flex-wrap gap-2">
            {methods.map((m) => (
              <Button key={m.id} type="button" size="sm" variant={form.paymentMethod === m.id ? "default" : "outline"} onClick={() => setForm({ ...form, paymentMethod: m.id })}>{m.label}</Button>
            ))}
          </div>
          {form.paymentMethod === "mixed" && (
            <div className="grid grid-cols-3 gap-2">
              <Input placeholder="Cash" inputMode="decimal" value={form.cashAmount} onChange={(e) => setForm({ ...form, cashAmount: e.target.value })} />
              <Input placeholder="UPI" inputMode="decimal" value={form.upiAmount} onChange={(e) => setForm({ ...form, upiAmount: e.target.value })} />
              <Input placeholder="Credit" inputMode="decimal" value={form.creditAmount} onChange={(e) => setForm({ ...form, creditAmount: e.target.value })} />
            </div>
          )}
          <div className="space-y-1"><Label>Location</Label><Input value={form.location} onChange={(e) => setForm({ ...form, location: e.target.value })} /></div>
          <div className="space-y-1"><Label>Remarks</Label><Textarea value={form.remarks} onChange={(e) => setForm({ ...form, remarks: e.target.value })} /></div>
          <Button className="w-full" size="lg" onClick={() => void save()}>Save</Button>
          {editing && <Button variant="destructive" className="w-full" onClick={() => setDel(editing)}>Delete</Button>}
        </div>
      </Dialog>
      <ConfirmDialog
        open={Boolean(warn)}
        onOpenChange={() => setWarn(null)}
        title="Stock warning"
        description={warn ?? ""}
        confirmLabel="Save anyway"
        onConfirm={() => void persist()}
      />
      <ConfirmDialog
        open={Boolean(del)}
        onOpenChange={() => setDel(null)}
        title="Delete sale?"
        description="The sale stays in the local queue until the server confirms."
        destructive
        onConfirm={() => {
          if (!del) return;
          void saveLocalSale(del, "delete").then(() => { toast.success("Deleted"); setOpen(false); setDel(null); void load(); });
        }}
      />
    </div>
  );
}
