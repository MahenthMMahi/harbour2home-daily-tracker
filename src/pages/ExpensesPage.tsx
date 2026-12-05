import { Wallet } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { toast } from "sonner";
import { businessDate } from "../../shared/dates";
import { formatINR } from "../../shared/money";
import { DEFAULT_EXPENSE_CATEGORIES, type Expense, type PaymentMethod } from "../../shared/types";
import { EmptyState } from "@/components/EmptyState";
import { Button } from "@/components/ui/button";
import { ConfirmDialog, Dialog } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { api } from "@/lib/api";
import { db } from "@/lib/db";
import { saveLocalExpense } from "@/lib/sync";

export function ExpensesPage() {
  const [items, setItems] = useState<Expense[]>([]);
  const [open, setOpen] = useState(false);
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [dateFilter, setDateFilter] = useState("");
  const [form, setForm] = useState({
    businessDate: businessDate(),
    category: "Fuel",
    customCategory: "",
    amount: "",
    paymentMethod: "cash" as PaymentMethod,
    remarks: ""
  });
  const [editing, setEditing] = useState<Expense | null>(null);
  const [del, setDel] = useState<Expense | null>(null);
  const [params, setParams] = useSearchParams();

  const categories = useMemo(() => {
    const extra = items.map((e) => e.category).filter((c) => !DEFAULT_EXPENSE_CATEGORIES.includes(c as typeof DEFAULT_EXPENSE_CATEGORIES[number]));
    return [...DEFAULT_EXPENSE_CATEGORIES, ...new Set(extra)];
  }, [items]);

  async function load() {
    const local = await db.expenses.toArray();
    setItems(local.sort((a, b) => b.createdAt.localeCompare(a.createdAt)));
    try {
      const res = await api<{ items: Expense[] }>("/api/expenses");
      setItems(res.items.sort((a, b) => b.createdAt.localeCompare(a.createdAt)));
      await db.expenses.clear();
      await db.expenses.bulkPut(res.items);
    } catch { /* offline */ }
  }

  useEffect(() => { void load(); }, []);
  useEffect(() => {
    if (params.get("new") === "1") {
      setOpen(true);
      params.delete("new");
      setParams(params, { replace: true });
    }
  }, [params, setParams]);

  const filtered = items.filter((e) => (categoryFilter === "all" || e.category === categoryFilter) && (!dateFilter || e.businessDate === dateFilter));

  async function save() {
    const category = form.category === "Other" && form.customCategory.trim() ? form.customCategory.trim() : form.category;
    const row: Expense = {
      id: editing?.id ?? crypto.randomUUID(),
      businessDate: form.businessDate,
      category,
      amount: Number(form.amount) || 0,
      paymentMethod: form.paymentMethod,
      remarks: form.remarks,
      createdAt: editing?.createdAt ?? new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };
    await saveLocalExpense(row, editing ? "update" : "create");
    toast.success("Expense saved");
    setOpen(false);
    await load();
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h2 className="text-xl font-extrabold">Expenses</h2>
        <Button onClick={() => { setEditing(null); setForm({ businessDate: businessDate(), category: "Fuel", customCategory: "", amount: "", paymentMethod: "cash", remarks: "" }); setOpen(true); }}>Add</Button>
      </div>
      <div className="grid grid-cols-2 gap-2">
        <Input type="date" value={dateFilter} onChange={(e) => setDateFilter(e.target.value)} />
        <select className="h-12 rounded-xl border bg-card px-3" value={categoryFilter} onChange={(e) => setCategoryFilter(e.target.value)}>
          <option value="all">All categories</option>
          {categories.map((c) => <option key={c}>{c}</option>)}
        </select>
      </div>
      {!filtered.length ? (
        <EmptyState icon={Wallet} title="No expenses" description="Track fuel, ice, labour and other costs." actionLabel="Add expense" onAction={() => setOpen(true)} />
      ) : (
        <div className="space-y-2">
          {filtered.map((e) => (
            <button key={e.id} className="w-full rounded-2xl border bg-card p-3 text-left" onClick={() => {
              setEditing(e);
              setForm({ businessDate: e.businessDate, category: DEFAULT_EXPENSE_CATEGORIES.includes(e.category as never) ? e.category : "Other", customCategory: DEFAULT_EXPENSE_CATEGORIES.includes(e.category as never) ? "" : e.category, amount: String(e.amount), paymentMethod: e.paymentMethod, remarks: e.remarks });
              setOpen(true);
            }}>
              <div className="flex justify-between">
                <div>
                  <p className="font-bold">{e.category}</p>
                  <p className="text-xs text-muted-foreground">{e.businessDate} · {e.paymentMethod}</p>
                </div>
                <p className="font-extrabold">{formatINR(e.amount)}</p>
              </div>
            </button>
          ))}
        </div>
      )}
      <Dialog open={open} onOpenChange={setOpen} title={editing ? "Edit expense" : "Add expense"}>
        <div className="space-y-3">
          <div className="space-y-1"><Label>Date</Label><Input type="date" value={form.businessDate} onChange={(e) => setForm({ ...form, businessDate: e.target.value })} /></div>
          <div className="flex flex-wrap gap-2">
            {DEFAULT_EXPENSE_CATEGORIES.map((c) => (
              <Button key={c} type="button" size="sm" variant={form.category === c ? "default" : "outline"} onClick={() => setForm({ ...form, category: c })}>{c}</Button>
            ))}
          </div>
          {form.category === "Other" && <Input placeholder="Custom category" value={form.customCategory} onChange={(e) => setForm({ ...form, customCategory: e.target.value })} />}
          <div className="space-y-1"><Label>Amount (INR)</Label><Input inputMode="decimal" value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} /></div>
          <div className="flex flex-wrap gap-2">
            {(["cash", "upi", "credit", "mixed", "unspecified"] as PaymentMethod[]).map((m) => (
              <Button key={m} type="button" size="sm" variant={form.paymentMethod === m ? "default" : "outline"} onClick={() => setForm({ ...form, paymentMethod: m })}>{m}</Button>
            ))}
          </div>
          <Textarea placeholder="Remarks" value={form.remarks} onChange={(e) => setForm({ ...form, remarks: e.target.value })} />
          <Button className="w-full" size="lg" onClick={() => void save()}>Save</Button>
          {editing && <Button variant="destructive" className="w-full" onClick={() => setDel(editing)}>Delete</Button>}
        </div>
      </Dialog>
      <ConfirmDialog open={Boolean(del)} onOpenChange={() => setDel(null)} title="Delete expense?" description="Queued locally until the server confirms." destructive onConfirm={() => {
        if (!del) return;
        void saveLocalExpense(del, "delete").then(() => { toast.success("Deleted"); setOpen(false); setDel(null); void load(); });
      }} />
    </div>
  );
}
