import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { api } from "@/lib/api";

export function SettingsPage() {
  const [dark, setDark] = useState(document.documentElement.classList.contains("dark"));
  const [mock, setMock] = useState(false);

  useEffect(() => {
    void api<{ mock: boolean }>("/api/auth/me").then((r) => setMock(r.mock));
  }, []);

  function toggleTheme() {
    const next = !dark;
    setDark(next);
    document.documentElement.classList.toggle("dark", next);
    localStorage.setItem("h2h-theme", next ? "dark" : "light");
  }

  async function logout() {
    await api("/api/auth/logout", { method: "POST" });
    toast.success("Signed out");
    window.location.assign("/login");
  }

  return (
    <div className="space-y-4">
      <h2 className="text-xl font-extrabold">Settings</h2>
      <Button variant="outline" className="w-full" onClick={toggleTheme}>{dark ? "Switch to light mode" : "Switch to dark mode"}</Button>
      <div className="rounded-2xl border bg-card p-4 text-sm">
        <p className="font-semibold">Data source</p>
        <p className="text-muted-foreground">{mock ? "Development mock adapter (.data/mock-store.json). Not for production." : "Google Sheets (server-side service account)."}</p>
      </div>
      <p className="text-xs text-muted-foreground">Timezone Asia/Kolkata · Currency INR · Weight kg</p>
      <Button variant="destructive" className="w-full" onClick={() => void logout()}>Sign out</Button>
    </div>
  );
}
