import type { VercelRequest, VercelResponse } from "@vercel/node";
import { handleApi } from "./_lib/router.js";

export default async function handler(req: VercelRequest, res: VercelResponse) {
  const proto = (req.headers["x-forwarded-proto"] as string) || "https";
  const host = req.headers.host || "localhost";
  const url = new URL(req.url || "/", `${proto}://${host}`);
  if (url.pathname === "/api/tracker" && typeof req.query.route === "string") {
    url.pathname = "/api/" + req.query.route;
    url.searchParams.delete("route");
  }
  const headers = new Headers();
  for (const [key, value] of Object.entries(req.headers)) {
    if (!value) continue;
    headers.set(key, Array.isArray(value) ? value.join(", ") : String(value));
  }
  const body =
    req.method === "GET" || req.method === "HEAD"
      ? undefined
      : typeof req.body === "string"
        ? req.body
        : JSON.stringify(req.body ?? {});
  const request = new Request(url, { method: req.method, headers, body });
  const response = await handleApi(request);
  res.status(response.status);
  response.headers.forEach((value, key) => {
    if (key.toLowerCase() === "set-cookie") return;
    res.setHeader(key, value);
  });
  const cookies = typeof response.headers.getSetCookie === "function" ? response.headers.getSetCookie() : [];
  if (cookies.length) res.setHeader("Set-Cookie", cookies);
  const buf = Buffer.from(await response.arrayBuffer());
  res.send(buf);
}
