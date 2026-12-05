export class ApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

export async function api<T>(path: string, init?: RequestInit): Promise<T> {
  const transport = localStorage.getItem("h2h-device-mode") === "true" ? (await import("./device-api")).deviceRequest : fetch;
  const res = await transport(path, {
    credentials: "include",
    headers: {
      "content-type": "application/json",
      ...(init?.headers ?? {})
    },
    ...init
  });
  const data = (await res.json().catch(() => ({}))) as { error?: string };
  if (!res.ok) {
    throw new ApiError(res.status, typeof data.error === "string" ? data.error : "Request failed");
  }
  return data as T;
}
