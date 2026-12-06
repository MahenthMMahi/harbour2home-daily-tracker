export function isProd() {
  return process.env.NODE_ENV === "production" || Boolean(process.env.VERCEL);
}

export function sheetsConfigured() {
  return Boolean(process.env.GOOGLE_SHEETS_ID && (process.env.GOOGLE_SERVICE_ACCOUNT_JSON || process.env.GOOGLE_SERVICE_ACCOUNT_JSON_BASE64));
}

export function mockStoreEnabled() {
  if (process.env.USE_MOCK_STORE === "true") return true;
  if (process.env.USE_MOCK_STORE === "false") return false;
  return !sheetsConfigured();
}

export function parseServiceAccount() {
  const raw = process.env.GOOGLE_SERVICE_ACCOUNT_JSON;
  const b64 = process.env.GOOGLE_SERVICE_ACCOUNT_JSON_BASE64;
  const json = raw ?? (b64 ? Buffer.from(b64, "base64").toString("utf8") : null);
  if (!json) throw new Error("Missing GOOGLE_SERVICE_ACCOUNT_JSON");
  return JSON.parse(json) as { client_email: string; private_key: string };
}
