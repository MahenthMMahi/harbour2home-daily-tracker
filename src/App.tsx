import { useEffect, useState } from "react";
import { Navigate, Route, Routes } from "react-router-dom";
import { AppShell } from "@/components/layout/AppShell";
import { api } from "@/lib/api";
import { startSyncListeners } from "@/lib/sync";
import { ClosingPage } from "@/pages/ClosingPage";
import { ExpensesPage } from "@/pages/ExpensesPage";
import { ExportPage, DeviceBackup } from "@/pages/ExportPage";
import { FishPage } from "@/pages/FishPage";
import { HomePage } from "@/pages/HomePage";
import { LoginPage } from "@/pages/LoginPage";
import { MorePage } from "@/pages/MorePage";
import { PurchasesPage } from "@/pages/PurchasesPage";
import { ReportsPage } from "@/pages/ReportsPage";
import { SalesPage } from "@/pages/SalesPage";
import { SettingsPage } from "@/pages/SettingsPage";
import { SyncPage } from "@/pages/SyncPage";

export default function App() {
  const [auth, setAuth] = useState<"unknown" | "yes" | "no">("unknown");

  const [setupError, setSetupError] = useState("");
  useEffect(() => {
    const theme = localStorage.getItem("h2h-theme");
    document.documentElement.classList.toggle("dark", theme === "dark");
    void api<{ authenticated: boolean }>("/api/auth/me")
      .then((r) => setAuth(r.authenticated ? "yes" : "no"))
      .catch((err: Error) => setSetupError(err.message));
    startSyncListeners();
  }, []);

  if (setupError) return <main className="mx-auto max-w-md space-y-4 p-6"><h1 className="text-xl font-bold">HARBOUR2HOME Daily Tracker</h1><p>{setupError}</p><DeviceBackup /><button className="block underline" onClick={() => location.reload()}>Retry connection</button></main>;
  if (auth === "unknown") {
    return <div className="flex min-h-dvh items-center justify-center text-sm text-muted-foreground">Loading…</div>;
  }

  return (
    <Routes>
      <Route element={<AppShell />}>
        <Route path="/login" element={auth === "yes" ? <Navigate to="/" replace /> : <LoginPage />} />
        <Route path="/" element={auth === "yes" ? <HomePage /> : <Navigate to="/login" replace />} />
        <Route path="/purchases" element={auth === "yes" ? <PurchasesPage /> : <Navigate to="/login" replace />} />
        <Route path="/sales" element={auth === "yes" ? <SalesPage /> : <Navigate to="/login" replace />} />
        <Route path="/expenses" element={auth === "yes" ? <ExpensesPage /> : <Navigate to="/login" replace />} />
        <Route path="/reports" element={auth === "yes" ? <ReportsPage /> : <Navigate to="/login" replace />} />
        <Route path="/more" element={auth === "yes" ? <MorePage /> : <Navigate to="/login" replace />} />
        <Route path="/fish" element={auth === "yes" ? <FishPage /> : <Navigate to="/login" replace />} />
        <Route path="/closing" element={auth === "yes" ? <ClosingPage /> : <Navigate to="/login" replace />} />
        <Route path="/export" element={auth === "yes" ? <ExportPage /> : <Navigate to="/login" replace />} />
        <Route path="/sync" element={auth === "yes" ? <SyncPage /> : <Navigate to="/login" replace />} />
        <Route path="/settings" element={auth === "yes" ? <SettingsPage /> : <Navigate to="/login" replace />} />
      </Route>
    </Routes>
  );
}
