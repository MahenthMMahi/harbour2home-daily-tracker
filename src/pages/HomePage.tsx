import { IndianRupee, Plus, RefreshCw, TrendingUp, Warehouse } from "lucide-react";
import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import type { DashboardStats } from "../../shared/types";
import { formatDateTime } from "../../shared/dates";
import { formatINR, formatKg } from "../../shared/money";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { api } from "@/lib/api";
import { getSyncStatus, subscribeSync, syncNow } from "@/lib/sync";
import { Badge } from "@/components/ui/badge";

export function HomePage() {
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [pending, setPending] = useState(0);
  const [online, setOnline] = useState(navigator.onLine);
  const [error, setError] = useState<string | null>(null);
  const navigate = useNavigate();

  async function load() {
    try {
      const data = await api<DashboardStats>("/api/dashboard");
      setStats(data);
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load dashboard");
    }
    const s = await getSyncStatus();
    setPending(s.pending);
    setOnline(s.online);
  }

  useEffect(() => {
    void load();
    return subscribeSync(() => void load());
  }, []);

  if (!stats && !error) {
    return (
      <div className="grid grid-cols-2 gap-3">
        {Array.from({ length: 6 }).map((_, i) => (
          <Skeleton key={i} className="h-24" />
        ))}
      </div>
    );
  }

  const cards = stats
    ? [
        { label: "Revenue", value: formatINR(stats.revenue), icon: IndianRupee },
        { label: "Purchases", value: formatINR(stats.purchaseAmount), icon: Warehouse },
        { label: "Expenses", value: formatINR(stats.expenses), icon: IndianRupee },
        { label: "Gross profit", value: formatINR(stats.grossProfit), icon: TrendingUp },
        { label: "Bought", value: formatKg(stats.purchasedKg) },
        { label: "Sold", value: formatKg(stats.soldKg) },
        { label: "Remaining", value: formatKg(stats.remainingStockKg) },
        { label: "Wastage", value: formatKg(stats.wastageKg) }
      ]
    : [];

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-xl font-extrabold">Today</h2>
          <p className="text-xs text-muted-foreground">{stats?.businessDate} · Asia/Kolkata</p>
        </div>
        <Button variant="outline" size="sm" onClick={() => void syncNow().then(load)}>
          <RefreshCw className="h-4 w-4" /> Sync
        </Button>
      </div>

      <div className="flex flex-wrap gap-2">
        <Badge className={online ? "bg-aqua/20 text-navy dark:text-aqua" : "bg-destructive/15 text-destructive"}>
          {online ? "Online" : "Offline"}
        </Badge>
        <Badge>{pending} pending sync</Badge>
        {stats && <Badge>{stats.dataSource === "mock" ? (localStorage.getItem("h2h-device-mode") === "true" ? "This device" : "DEV mock store") : "Google Sheets"}</Badge>}
      </div>

      {stats?.dataSource === "mock" && (
        <p className="rounded-xl bg-ocean/10 p-3 text-xs">
          {localStorage.getItem("h2h-device-mode") === "true" ? "Records are saved in this browser. Google Sheets is disconnected." : "Development-only mock adapter is active. Configure Google Sheets env vars for production persistence."}
        </p>
      )}

      {error && <p className="text-sm text-destructive">{error}</p>}

      <div className="grid grid-cols-2 gap-3">
        {cards.map((c) => (
          <Card key={c.label}>
            <CardContent className="p-4">
              <p className="text-xs text-muted-foreground">{c.label}</p>
              <p className="mt-1 text-lg font-extrabold">{c.value}</p>
            </CardContent>
          </Card>
        ))}
      </div>

      {stats && (
        <Card className="border-ocean/30">
          <CardContent className="p-4">
            <p className="text-xs text-muted-foreground">
              {stats.profitIsEstimated ? "Estimated net operating profit" : "Net operating profit"}
            </p>
            <p className="text-2xl font-extrabold text-navy dark:text-aqua">{formatINR(stats.netOperatingProfit)}</p>
            <p className="mt-2 text-xs leading-relaxed text-muted-foreground">{stats.profitNote}</p>
            <div className="mt-3 grid grid-cols-3 gap-2 text-center text-xs">
              <div>
                <div className="text-muted-foreground">Cash</div>
                <div className="font-bold">{formatINR(stats.cashCollection)}</div>
              </div>
              <div>
                <div className="text-muted-foreground">UPI</div>
                <div className="font-bold">{formatINR(stats.upiCollection)}</div>
              </div>
              <div>
                <div className="text-muted-foreground">Credit</div>
                <div className="font-bold">{formatINR(stats.creditAmount)}</div>
              </div>
            </div>
          </CardContent>
        </Card>
      )}

      {stats?.topSellingFish && (
        <Card>
          <CardContent className="p-4">
            <p className="text-xs text-muted-foreground">Top-selling fish</p>
            <p className="font-bold">
              {stats.topSellingFish.fishName} · {formatKg(stats.topSellingFish.quantityKg)}
            </p>
            <p className="text-sm text-ocean">{formatINR(stats.topSellingFish.revenue)}</p>
          </CardContent>
        </Card>
      )}

      <div className="grid grid-cols-2 gap-2">
        <Button onClick={() => navigate("/purchases?new=1")}><Plus className="h-4 w-4" /> Purchase</Button>
        <Button onClick={() => navigate("/sales?new=1")} variant="accent"><Plus className="h-4 w-4" /> Sale</Button>
        <Button onClick={() => navigate("/expenses?new=1")} variant="outline"><Plus className="h-4 w-4" /> Expense</Button>
        <Button onClick={() => navigate("/closing")} variant="outline">Daily Closing</Button>
      </div>

      <div>
        <h3 className="mb-2 font-bold">Recent</h3>
        {!stats?.recent.length && <p className="text-sm text-muted-foreground">No transactions yet today.</p>}
        <div className="space-y-2">
          {stats?.recent.map((r) => (
            <div key={r.id} className="flex items-center justify-between rounded-xl border bg-card px-3 py-2">
              <div>
                <p className="text-sm font-semibold">{r.title}</p>
                <p className="text-xs text-muted-foreground">{formatDateTime(r.at)}</p>
              </div>
              <p className="font-bold">{formatINR(r.amount)}</p>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
