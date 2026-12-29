// Checks the request-safety helpers by calling them directly. No server, no HTTP.
import assert from "node:assert/strict";
import { resolvePlaceSlug } from "../server/location-catalog";
import {
  PLACE_QUERY_MAX,
  parsePlaceQuery,
  publicError,
  securityHeaders,
  socialImageUrl,
  visitorKey,
} from "../server/request-safety";
import {
  BROWSE_LIMIT,
  RATE_LIMIT_BURST,
  __resetRateLimiter,
  checkRateLimit,
} from "../server/runtime-cache";

// Search text: bounded, and only ever a plain string.
assert.equal(parsePlaceQuery("  Helsinki "), "Helsinki");
assert.equal(parsePlaceQuery("a"), null);
assert.equal(parsePlaceQuery(["he", "ls"]), null);
assert.equal(parsePlaceQuery(undefined), null);
assert.equal(parsePlaceQuery("x".repeat(PLACE_QUERY_MAX)), "x".repeat(PLACE_QUERY_MAX));
assert.equal(parsePlaceQuery("x".repeat(PLACE_QUERY_MAX + 1)), null);

// Errors: keep the status, never the internal text.
assert.deepEqual(publicError(new Error("connect failed at 10.0.0.1")), { status: 500, message: "Internal Server Error" });
assert.deepEqual(publicError({ status: 400, message: "Unexpected token b" }), { status: 400, message: "Invalid request" });
assert.deepEqual(publicError({ statusCode: 413, message: "too large" }), { status: 413, message: "Invalid request" });
assert.equal(publicError({ status: 200 }).status, 500);
assert.equal(publicError(null).status, 500);

// Image address: always the site's own, and safe inside an HTML attribute.
const image = socialImageUrl("https://fupit.com", { place: `x"><script>`, lat: "60", lng: ["1", "2"], score: "99" });
assert.ok(image.startsWith("https://fupit.com/api/og?"));
assert.ok(!/["<>]/.test(image));
assert.ok(!image.includes("score") && !image.includes("lng"));
assert.equal(socialImageUrl("https://fupit.com", {}), "https://fupit.com/api/og");

// Limits: one visitor, one allowance per kind of request.
assert.equal(visitorKey({ ip: "::ffff:192.0.2.1" }), "192.0.2.1");
assert.equal(visitorKey({ socket: { remoteAddress: "192.0.2.2" } }), "192.0.2.2");
assert.equal(visitorKey({}), "unknown");
__resetRateLimiter();
for (let i = 0; i < BROWSE_LIMIT.burst; i++) assert.ok(checkRateLimit("place:192.0.2.1", 0, BROWSE_LIMIT));
assert.equal(checkRateLimit("place:192.0.2.1", 0, BROWSE_LIMIT), false);
assert.ok(checkRateLimit("192.0.2.1", 0), "reading place pages must not use up the forecast allowance");
assert.ok(BROWSE_LIMIT.burst > RATE_LIMIT_BURST, "crawlers read many place pages");
__resetRateLimiter();

// Headers: the policy only reports, because the host adds a script of its own.
const headers = securityHeaders();
assert.equal(headers["X-Content-Type-Options"], "nosniff");
assert.ok(headers["Referrer-Policy"]);
assert.match(headers["Permissions-Policy"], /geolocation=\(self\)/);
assert.ok(headers["Content-Security-Policy-Report-Only"]);
assert.equal(headers["Content-Security-Policy"], undefined);

// Badly encoded place names are unknown places, not server errors.
assert.equal(resolvePlaceSlug("%E0"), null);
assert.equal(resolvePlaceSlug("100%"), null);
assert.equal(resolvePlaceSlug("helsinki-finland")?.name, "Helsinki");

console.log("request safety smoke passed");
