import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { getSyncStatus, subscribeSync, syncNow, type SyncStatus } from "@/lib/sync";
import { db } from "@/lib/db";

export function SyncPage() {
  const [status, setStatus] = useState<SyncStatus | null>(null);
  const [items, setItems] = useState<string[]>([]);

  async function refresh() {
    setStatus(await getSyncStatus());
    const pending = await db.pending.toArray();
    setItems(pending.map((p) => `${p.entity} · ${p.op} · ${p.id.slice(0, 8)}`));
  }

  useEffect(() => {
    void refresh();
    return subscribeSync(() => void refresh());
  }, []);

  return (
    <div className="space-y-4">
      <h2 className="text-xl font-extrabold">Synchronization</h2>
      <div className="rounded-2xl border bg-card p-4 text-sm">
        <p>Status: {status?.online ? "Online" : "Offline"}</p>
        <p>Pending records: {status?.pending ?? 0}</p>
        <p>Last sync: {status?.lastSync ? new Date(status.lastSync).toLocaleString("en-IN") : "Never"}</p>
        {status?.lastError && <p className="mt-2 text-destructive">{status.lastError}</p>}
      </div>
      <Button className="w-full" size="lg" onClick={() => void syncNow().then((s) => { setStatus(s); toast.message(s.lastError ?? "Sync complete"); })}>
        Sync now
      </Button>
      <p className="text-xs text-muted-foreground">Local drafts stay queued until the server confirms persistence. Failed items are not deleted.</p>
      <ul className="space-y-1 text-sm">
        {items.map((i) => <li key={i} className="rounded-xl bg-muted px-3 py-2">{i}</li>)}
      </ul>
    </div>
  );
}
