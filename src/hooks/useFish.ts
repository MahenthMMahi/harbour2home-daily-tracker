import { useEffect, useState } from "react";
import type { Fish } from "../../shared/types";
import { api } from "@/lib/api";
import { db } from "@/lib/db";

export function useFish() {
  const [fish, setFish] = useState<Fish[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let live = true;
    (async () => {
      const local = await db.fish.toArray();
      if (live && local.length) {
        setFish(local);
        setLoading(false);
      }
      try {
        const res = await api<{ items: Fish[] }>("/api/fish");
        if (!live) return;
        setFish(res.items);
        await db.fish.clear();
        await db.fish.bulkPut(res.items);
      } catch {
        if (live && !local.length) setFish([]);
      } finally {
        if (live) setLoading(false);
      }
    })();
    return () => {
      live = false;
    };
  }, []);

  return { fish, loading, setFish };
}
