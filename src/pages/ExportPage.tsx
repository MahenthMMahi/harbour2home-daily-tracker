import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { legacyDeviceDb } from "@/lib/db";
import { api } from "@/lib/api";
import type { Expense, Purchase, Sale } from "../../shared/types";

function toCsv(rows: Record<string, unknown>[]): string {
  if (!rows.length) return "";
  const headers = Object.keys(rows[0]);
  const lines = [headers.join(",")];
  for (const row of rows) {
    lines.push(headers.map((h) => csvCell(row[h])).join(","));
  }
  return `\uFEFF${lines.join("\n")}`;
}

function csvCell(v: unknown) {
  const s = String(v ?? "");
  if (/[",\n]/.test(s)) return `"${s.replaceAll('"', '""')}"`;
  return s;
}

function download(name: string, content: string, type = "text/csv;charset=utf-8") {
  const blob = new Blob([content], { type });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  URL.revokeObjectURL(url);
}

export function DeviceBackup() {
  const [busy, setBusy] = useState(false);

  async function backupDevice() {
    setBusy(true);
    try {
      const save = async () => {
        const raw = localStorage.getItem("harbour2home-device-ledger");
        const pending = await legacyDeviceDb.pending.toArray();
        if (!raw && !pending.length) throw new Error("No device records to back up yet.");
        const backup = { version: 1, exportedAt: new Date().toISOString(), ledger: raw ? JSON.parse(raw) : null, pending };
        download("harbour2home-backup-" + Date.now() + ".json", JSON.stringify(backup, null, 2), "application/json");
      };
      if (navigator.locks) await navigator.locks.request("harbour2home-device-ledger", save);
      else await save();
      toast.success("Device backup downloaded");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Backup failed");
    } finally {
      setBusy(false);
    }
  }

  return <Button disabled={busy} onClick={() => void backupDevice()}>Download full device backup</Button>;
}

export function ExportPage() {
  const [busy, setBusy] = useState(false);
  async function exportAll() {
    setBusy(true);
    try {
      const [p, s, e] = await Promise.all([
        api<{ items: Purchase[] }>("/api/purchases"),
        api<{ items: Sale[] }>("/api/sales"),
        api<{ items: Expense[] }>("/api/expenses")
      ]);
      download("harbour2home-purchases.csv", toCsv(p.items as unknown as Record<string, unknown>[]));
      download("harbour2home-sales.csv", toCsv(s.items as unknown as Record<string, unknown>[]));
      download("harbour2home-expenses.csv", toCsv(e.items as unknown as Record<string, unknown>[]));
      toast.success("CSV files downloaded (Excel-compatible UTF-8 BOM)");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Export failed");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-4">
      <h2 className="text-xl font-extrabold">Export</h2>
      <p className="text-sm text-muted-foreground">
        Downloads UTF-8 CSV with a BOM so Excel opens Indian currency and Malayalam names correctly. No sample data is invented.
      </p>
      <DeviceBackup />
      <Button className="w-full" size="lg" disabled={busy} onClick={() => void exportAll()}>
        {busy ? "Preparing…" : "Download purchases, sales & expenses"}
      </Button>
    </div>
  );
}
