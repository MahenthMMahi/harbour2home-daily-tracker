import { BarChart3, Fish, Home, Receipt, ShoppingBag, Wallet } from "lucide-react";
import { NavLink, Outlet, useLocation } from "react-router-dom";
import { cn } from "@/lib/cn";
import { useEffect, useState } from "react";
import { getSyncStatus, subscribeSync } from "@/lib/sync";

const tabs = [
  { to: "/", label: "Home", icon: Home },
  { to: "/purchases", label: "Purchases", icon: ShoppingBag },
  { to: "/sales", label: "Sales", icon: Fish },
  { to: "/expenses", label: "Expenses", icon: Wallet },
  { to: "/reports", label: "Reports", icon: BarChart3 }
];

export function AppShell() {
  const location = useLocation();
  const [pending, setPending] = useState(0);

  useEffect(() => {
    const refresh = () => {
      void getSyncStatus().then((s) => setPending(s.pending));
    };
    refresh();
    return subscribeSync(refresh);
  }, []);

  const hideNav = location.pathname === "/login";

  return (
    <div className="mx-auto min-h-dvh max-w-lg bg-background">
      <header className="ocean-gradient px-4 pb-4 pt-[calc(env(safe-area-inset-top)+12px)] text-white">
        <div className="flex items-center justify-between">
          <div>
            <p className="text-[11px] uppercase tracking-[0.2em] text-white/80">Fresh on Wheels</p>
            <h1 className="text-lg font-extrabold">HARBOUR2HOME</h1>
          </div>
          <NavLink to="/more" className="relative rounded-full bg-white/15 p-2">
            <Receipt className="h-5 w-5" />
            {pending > 0 && (
              <span className="absolute -right-1 -top-1 min-w-5 rounded-full bg-aqua px-1 text-center text-[10px] font-bold text-navy">
                {pending}
              </span>
            )}
          </NavLink>
        </div>
      </header>
      <main className={cn("px-4 py-4", hideNav ? "pb-4" : "pb-28")}>
        <Outlet />
      </main>
      {!hideNav && (
        <nav className="fixed inset-x-0 bottom-0 z-40 border-t bg-card/95 pb-[env(safe-area-inset-bottom)] backdrop-blur">
          <div className="mx-auto grid max-w-lg grid-cols-5">
            {tabs.map((tab) => {
              const Icon = tab.icon;
              return (
                <NavLink
                  key={tab.to}
                  to={tab.to}
                  end={tab.to === "/"}
                  className={({ isActive }) =>
                    cn(
                      "flex flex-col items-center gap-1 py-2 text-[11px] font-semibold",
                      isActive ? "text-ocean" : "text-muted-foreground"
                    )
                  }
                >
                  <Icon className="h-5 w-5" />
                  {tab.label}
                </NavLink>
              );
            })}
          </div>
        </nav>
      )}
    </div>
  );
}
