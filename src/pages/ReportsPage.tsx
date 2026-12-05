import { useEffect, useState } from "react";
import { Bar, BarChart, CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import type { DatePreset, ReportPayload } from "../../shared/types";
import { formatINR, formatKg } from "../../shared/money";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { api } from "@/lib/api";

const presets: { id: DatePreset; label: string }[] = [
  { id: "today", label: "Today" },
  { id: "yesterday", label: "Yesterday" },
  { id: "this_week", label: "This week" },
  { id: "last_week", label: "Last week" },
  { id: "this_month", label: "This month" },
  { id: "last_month", label: "Last month" },
  { id: "this_year", label: "This year" },
  { id: "custom", label: "Custom" }
];

export function ReportsPage() {
  const [preset, setPreset] = useState<DatePreset>("this_month");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [data, setData] = useState<ReportPayload | null>(null);
  const [loading, setLoading] = useState(true);

  async function load(next = preset) {
    setLoading(true);
    const q = new URLSearchParams({ preset: next });
    if (next === "custom" && from && to) {
      q.set("from", from);
      q.set("to", to);
    }
    try {
      setData(await api<ReportPayload>(`/api/reports?${q}`));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="space-y-4">
      <h2 className="text-xl font-extrabold">Reports</h2>
      <div className="flex flex-wrap gap-2">
        {presets.map((p) => (
          <Button key={p.id} size="sm" variant={preset === p.id ? "default" : "outline"} onClick={() => { setPreset(p.id); if (p.id !== "custom") void load(p.id); }}>
            {p.label}
          </Button>
        ))}
      </div>
      {preset === "custom" && (
        <div className="grid grid-cols-2 gap-2">
          <Input type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
          <Input type="date" value={to} onChange={(e) => setTo(e.target.value)} />
          <Button className="col-span-2" onClick={() => void load("custom")}>Apply</Button>
        </div>
      )}
      {loading || !data ? (
        <Skeleton className="h-48" />
      ) : (
        <>
          <div className="grid grid-cols-2 gap-2">
            <Stat label="Revenue" value={formatINR(data.totals.revenue)} />
            <Stat label="Purchases" value={formatINR(data.totals.purchase)} />
            <Stat label="Expenses" value={formatINR(data.totals.expenses)} />
            <Stat label={data.totals.profitIsEstimated ? "Est. net profit" : "Net profit"} value={formatINR(data.totals.netOperatingProfit)} />
            <Stat label="Sold" value={formatKg(data.totals.soldKg)} />
            <Stat label="Avg selling price" value={formatINR(data.totals.avgSellingPrice)} />
          </div>
          <ChartCard title="Revenue, purchase & profit">
            <ResponsiveContainer width="100%" height={220}>
              <LineChart data={data.revenueTrend}>
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis dataKey="date" tick={{ fontSize: 10 }} />
                <YAxis tick={{ fontSize: 10 }} />
                <Tooltip />
                <Legend />
                <Line type="monotone" dataKey="revenue" stroke="#009DDC" dot={false} />
                <Line type="monotone" dataKey="purchase" stroke="#003B66" dot={false} />
                <Line type="monotone" dataKey="profit" stroke="#00C9B7" dot={false} />
              </LineChart>
            </ResponsiveContainer>
          </ChartCard>
          <ChartCard title="Fish-wise sales quantity">
            <ResponsiveContainer width="100%" height={220}>
              <BarChart data={data.fishSales}>
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis dataKey="fishName" tick={{ fontSize: 10 }} />
                <YAxis />
                <Tooltip />
                <Bar dataKey="quantityKg" fill="#009DDC" />
              </BarChart>
            </ResponsiveContainer>
          </ChartCard>
          <ChartCard title="Fish-wise revenue">
            <ResponsiveContainer width="100%" height={220}>
              <BarChart data={data.fishSales}>
                <XAxis dataKey="fishName" tick={{ fontSize: 10 }} />
                <YAxis />
                <Tooltip />
                <Bar dataKey="revenue" fill="#00C9B7" />
              </BarChart>
            </ResponsiveContainer>
          </ChartCard>
          <ChartCard title="Best-performing weekdays">
            <ResponsiveContainer width="100%" height={220}>
              <BarChart data={data.weekdayPerformance}>
                <XAxis dataKey="weekday" tick={{ fontSize: 10 }} />
                <Tooltip />
                <Bar dataKey="revenue" fill="#003B66" />
              </BarChart>
            </ResponsiveContainer>
          </ChartCard>
          <ChartCard title="Expense categories">
            <ResponsiveContainer width="100%" height={220}>
              <BarChart data={data.expenseBreakdown}>
                <XAxis dataKey="category" tick={{ fontSize: 9 }} />
                <Tooltip />
                <Bar dataKey="amount" fill="#009DDC" />
              </BarChart>
            </ResponsiveContainer>
          </ChartCard>
          <List title="Wastage" rows={data.wastage.map((w) => `${w.fishName}: ${formatKg(w.wastageKg)} (${formatINR(w.wastageCost)})`)} />
          <List title="Location-wise sales" rows={data.locationSales.map((l) => `${l.location}: ${formatINR(l.revenue)} · ${formatKg(l.quantityKg)}`)} />
          <List title="Purchase price history" rows={data.purchasePriceHistory.map((p) => `${p.date} ${p.fishName}: ${formatINR(p.avgRate)}/kg`)} />
          <List title="Selling price history" rows={data.sellingPriceHistory.map((p) => `${p.date} ${p.fishName}: ${formatINR(p.avgRate)}/kg`)} />
          <List title="Monthly comparison" rows={data.monthly.map((m) => `${m.month}: rev ${formatINR(m.revenue)} / profit ${formatINR(m.profit)}`)} />
          <List title="Yearly comparison" rows={data.yearly.map((m) => `${m.year}: rev ${formatINR(m.revenue)} / profit ${formatINR(m.profit)}`)} />
        </>
      )}
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <Card>
      <CardContent className="p-3">
        <p className="text-[11px] text-muted-foreground">{label}</p>
        <p className="font-extrabold">{value}</p>
      </CardContent>
    </Card>
  );
}

function ChartCard({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <Card>
      <CardContent className="p-3">
        <CardTitle className="mb-2 text-sm">{title}</CardTitle>
        {children}
      </CardContent>
    </Card>
  );
}

function List({ title, rows }: { title: string; rows: string[] }) {
  return (
    <Card>
      <CardContent className="p-3">
        <CardTitle className="mb-2 text-sm">{title}</CardTitle>
        {!rows.length && <p className="text-sm text-muted-foreground">No data in this range.</p>}
        <ul className="space-y-1 text-sm">
          {rows.map((r) => (
            <li key={r}>{r}</li>
          ))}
        </ul>
      </CardContent>
    </Card>
  );
}
