import { loginInput } from "../../shared/validations.js";
import { businessApi, json, readJson } from "../../shared/business-api.js";
import { checkOwnerPassword, clearSessionCookie, createSessionCookie, loginAllowed, readSession } from "./auth.js";
import { isProd, mockStoreEnabled, sheetsConfigured } from "./env.js";

import { getStore } from "./store.js";

export async function handleApi(request: Request): Promise<Response> {
  const url = new URL(request.url);
  const path = url.pathname.replace(/\/$/, "") || "/";
  const method = request.method.toUpperCase();

  if (isProd() && !sheetsConfigured()) {
    return json({ok:false, storage:"sheets", deviceOnly:false, error:"Google Sheets setup is incomplete. Add the service-account credentials in Vercel Production and redeploy."},503);
  }
  if (path === "/api/health") {
    return json({ ok: true, mock: mockStoreEnabled(), deviceOnly: false });
  }

  if (path === "/api/auth/login" && method === "POST") {
    const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
    if (!loginAllowed(ip)) return json({ error: "Too many login attempts" }, 429);
    const body = loginInput.safeParse(await readJson(request));
    if (!body.success) return json({ error: "Invalid request" }, 400);
    const ok = await checkOwnerPassword(body.data.password);
    if (!ok) return json({ error: "Invalid password" }, 401);
    return json({ ok: true }, 200, { "set-cookie": createSessionCookie() });
  }

  if (path === "/api/auth/logout" && method === "POST") {
    return json({ ok: true }, 200, { "set-cookie": clearSessionCookie() });
  }

  const session = readSession(request.headers.get("cookie"));
  if (path === "/api/auth/me" && method === "GET") {
    if (!session) return json({ authenticated: false, mock: mockStoreEnabled() });
    return json({ authenticated: true, mock: mockStoreEnabled() });
  }

  if (!session) return json({ error: "Unauthorized" }, 401);

  return businessApi(request, await getStore());
}
