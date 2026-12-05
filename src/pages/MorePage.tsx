import { ChevronRight, Cloud, Download, Fish, Moon, Settings, Warehouse } from "lucide-react";
import { Link } from "react-router-dom";

const items = [
  { to: "/fish", label: "Fish Master", hint: "English & Malayalam names", icon: Fish },
  { to: "/closing", label: "Daily Closing", hint: "Stock, wastage, collections", icon: Warehouse },
  { to: "/export", label: "Export", hint: "CSV / Excel-compatible", icon: Download },
  { to: "/sync", label: "Synchronization", hint: "Pending queue & retry", icon: Cloud },
  { to: "/settings", label: "Settings", hint: "Theme, session, data source", icon: Settings }
];

export function MorePage() {
  return (
    <div className="space-y-3">
      <h2 className="text-xl font-extrabold">More</h2>
      {items.map((item) => {
        const Icon = item.icon;
        return (
          <Link key={item.to} to={item.to} className="flex items-center justify-between rounded-2xl border bg-card p-4">
            <div className="flex items-center gap-3">
              <div className="rounded-xl bg-ocean/10 p-2 text-ocean"><Icon className="h-5 w-5" /></div>
              <div>
                <p className="font-bold">{item.label}</p>
                <p className="text-xs text-muted-foreground">{item.hint}</p>
              </div>
            </div>
            <ChevronRight className="h-4 w-4 text-muted-foreground" />
          </Link>
        );
      })}
      <p className="flex items-center gap-2 text-xs text-muted-foreground"><Moon className="h-3 w-3" /> Dark mode lives in Settings</p>
    </div>
  );
}
