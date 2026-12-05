import { useState } from "react";
import { toast } from "sonner";
import type { Fish } from "../../shared/types";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useFish } from "@/hooks/useFish";
import { saveLocalFish } from "@/lib/sync";

export function FishPage() {
  const { fish, setFish } = useFish();
  const [name, setName] = useState("");
  const [malayalamName, setMalayalamName] = useState("");
  const [editing, setEditing] = useState<Fish | null>(null);

  async function save() {
    const row: Fish = {
      id: editing?.id ?? crypto.randomUUID(),
      name,
      malayalamName,
      active: editing?.active ?? true,
      createdAt: editing?.createdAt ?? new Date().toISOString()
    };
    await saveLocalFish(row, editing ? "update" : "create");
    setFish((prev) => {
      const i = prev.findIndex((f) => f.id === row.id);
      if (i >= 0) return prev.map((f) => (f.id === row.id ? row : f));
      return [...prev, row];
    });
    setEditing(null);
    setName("");
    setMalayalamName("");
    toast.success("Fish saved");
  }

  async function toggle(row: Fish) {
    const next = { ...row, active: !row.active };
    await saveLocalFish(next, next.active ? "update" : "delete");
    setFish((prev) => prev.map((f) => (f.id === row.id ? next : f)));
  }

  return (
    <div className="space-y-4">
      <h2 className="text-xl font-extrabold">Fish master</h2>
      <div className="space-y-2 rounded-2xl border bg-card p-4">
        <div className="space-y-1"><Label>English name</Label><Input value={name} onChange={(e) => setName(e.target.value)} /></div>
        <div className="space-y-1"><Label>Malayalam name</Label><Input value={malayalamName} onChange={(e) => setMalayalamName(e.target.value)} /></div>
        <Button className="w-full" onClick={() => void save()}>{editing ? "Update" : "Add fish"}</Button>
      </div>
      <div className="space-y-2">
        {fish.map((f) => (
          <div key={f.id} className="flex items-center justify-between rounded-2xl border bg-card p-3">
            <button className="text-left" onClick={() => { setEditing(f); setName(f.name); setMalayalamName(f.malayalamName); }}>
              <p className="font-bold">{f.name}</p>
              <p className="text-sm text-muted-foreground">{f.malayalamName}</p>
            </button>
            <Button size="sm" variant={f.active ? "outline" : "default"} onClick={() => void toggle(f)}>
              {f.active ? "Deactivate" : "Activate"}
            </Button>
          </div>
        ))}
      </div>
    </div>
  );
}
