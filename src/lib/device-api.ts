import {businessApi, json} from "../../shared/business-api";
import {LocalStore} from "../../shared/local-store";
const key = "harbour2home-device-ledger";
export async function deviceRequest(path: string, init: RequestInit) {
  if (path === "/api/auth/me") return json({authenticated:true, mock:true});
  if (path.startsWith("/api/auth/")) return json({ok:true});
  const run = async () => {
    const store = new LocalStore(async () => localStorage.getItem(key), async data => localStorage.setItem(key, data));
    await store.ensureSetup();
    return businessApi(new Request(new URL(path, location.origin), init), store);
  };
  return navigator.locks ? navigator.locks.request(key, run) : run();
}
