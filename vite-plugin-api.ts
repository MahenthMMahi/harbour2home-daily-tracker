import type { IncomingMessage, ServerResponse } from "node:http";
import type { Plugin } from "vite";
import { handleApi } from "./api/_lib/router";

function readBody(req: IncomingMessage): Promise<string> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    req.on("data", (c) => chunks.push(Buffer.isBuffer(c) ? c : Buffer.from(c)));
    req.on("end", () => resolve(Buffer.concat(chunks).toString("utf8")));
    req.on("error", reject);
  });
}

function getHeader(req: IncomingMessage, name: string): string | undefined {
  const v = req.headers[name.toLowerCase()];
  if (Array.isArray(v)) return v.join("; ");
  return v;
}

export function localApiPlugin(): Plugin {
  return {
    name: "harbour2home-local-api",
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        const url = req.url ?? "";
        if (!url.startsWith("/api")) return next();
        try {
          const host = getHeader(req, "host") ?? "localhost";
          const proto = getHeader(req, "x-forwarded-proto") ?? "http";
          const request = new Request(`${proto}://${host}${url}`, {
            method: req.method ?? "GET",
            headers: headersFromNode(req),
            body: ["GET", "HEAD"].includes(req.method ?? "GET") ? undefined : await readBody(req)
          });
          const response = await handleApi(request);
          await writeNodeResponse(res, response);
        } catch (error) {
          console.error(error);
          res.statusCode = 500;
          res.setHeader("content-type", "application/json");
          res.end(JSON.stringify({ error: "Internal server error" }));
        }
      });
    }
  };
}

function headersFromNode(req: IncomingMessage): Headers {
  const headers = new Headers();
  for (const [key, value] of Object.entries(req.headers)) {
    if (!value) continue;
    headers.set(key, Array.isArray(value) ? value.join(", ") : value);
  }
  return headers;
}

async function writeNodeResponse(res: ServerResponse, response: Response) {
  res.statusCode = response.status;
  response.headers.forEach((value, key) => {
    if (key.toLowerCase() === "set-cookie") return;
    res.setHeader(key, value);
  });
  const cookies = typeof response.headers.getSetCookie === "function" ? response.headers.getSetCookie() : [];
  if (cookies.length) res.setHeader("set-cookie", cookies);
  const buf = Buffer.from(await response.arrayBuffer());
  res.end(buf);
}
