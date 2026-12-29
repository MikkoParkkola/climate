// Small rules for what we accept from a request and what we send back.
// Pure functions, so scripts/smoke-request-safety.ts can call them directly.

export const PLACE_QUERY_MAX = 200;
export const OUTBOUND_TIMEOUT_MS = 5_000;

// Free-text place search: a plain string of 2 to PLACE_QUERY_MAX characters, or null.
export function parsePlaceQuery(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const query = raw.trim();
  return query.length >= 2 && query.length <= PLACE_QUERY_MAX ? query : null;
}

// What a failed request may tell the caller. Details belong in the server log.
export function publicError(err: unknown): { status: number; message: string } {
  const e = err as { status?: unknown; statusCode?: unknown } | null | undefined;
  const raw = Number(e?.status ?? e?.statusCode);
  const status = Number.isInteger(raw) && raw >= 400 && raw <= 599 ? raw : 500;
  return { status, message: status < 500 ? "Invalid request" : "Internal Server Error" };
}

// Social image address on the site's own origin. It never uses the request's
// host headers, which any caller can set. Encoded, so it is safe in an attribute
// once "&" is escaped. `score` is left out: the image route computes it itself.
export function socialImageUrl(base: string, query: Record<string, unknown>): string {
  const params = new URLSearchParams();
  for (const key of ["place", "lat", "lng", "year", "scenario", "country"]) {
    const value = query[key];
    if (typeof value === "string" && value.trim() !== "") params.set(key, value);
  }
  const qs = params.toString();
  return qs ? `${base}/api/og?${qs}` : `${base}/api/og`;
}

// Whose allowance a request uses. Behind a proxy this is the proxy's address
// unless Express is told how many proxies to trust ("trust proxy").
export function visitorKey(req: { ip?: string; socket?: { remoteAddress?: string } }): string {
  return (req.ip || req.socket?.remoteAddress || "unknown").replace(/^::ffff:/, "");
}

// The content policy only reports: the host adds a feedback script to the page,
// and an enforced policy could break it.
export function securityHeaders(): Record<string, string> {
  return {
    "X-Content-Type-Options": "nosniff",
    "Referrer-Policy": "strict-origin-when-cross-origin",
    "Permissions-Policy": "camera=(), microphone=(), geolocation=(self)",
    "Content-Security-Policy-Report-Only":
      "default-src 'self'; script-src 'self' https://replit-cdn.com; style-src 'self' 'unsafe-inline'; " +
      "img-src 'self' data: blob:; font-src 'self' data:; object-src 'none'; base-uri 'self'",
  };
}
