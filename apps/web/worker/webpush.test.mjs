// Cross-checks the hand-rolled Web Push crypto against `http_ece` — the
// independent implementation used by the standard Node `web-push` library.
// If http_ece can decrypt what we encrypt, the payload is RFC 8291-correct.
//
//   cd apps/web && npm run test:push
//
import crypto from "node:crypto";
import assert from "node:assert/strict";
import ece from "http_ece";
import { encryptPayload, vapidHeader, b64urlDecode, b64urlEncode } from "./webpush.ts";

function b64url(buf) {
  return Buffer.from(buf).toString("base64url");
}

// --- 1. payload encryption round-trip ---------------------------------------
const receiver = crypto.createECDH("prime256v1");
receiver.generateKeys();
const authSecret = crypto.randomBytes(16);

const subscription = {
  endpoint: "https://push.example.com/send/abc123",
  p256dh: b64url(receiver.getPublicKey()),
  auth: b64url(authSecret),
};

const message = JSON.stringify({
  title: "Today's hydration",
  body: "You logged 1.5L of 2.5L today. Bottle before bed?",
});

const body = await encryptPayload(subscription, message);

const decrypted = ece.decrypt(Buffer.from(body), {
  version: "aes128gcm",
  privateKey: receiver,
  authSecret,
});

assert.equal(decrypted.toString("utf8"), message, "http_ece must decrypt our payload");
console.log("✓ aes128gcm payload decrypts correctly with http_ece");

// --- 2. VAPID JWT is a valid ES256 token ------------------------------------
const vapidPair = crypto.generateKeyPairSync("ec", { namedCurve: "prime256v1" });
const vapidPublicRaw = vapidPair.publicKey.export({ type: "spki", format: "der" }).subarray(-65);
const vapidPrivateRaw = vapidPair.privateKey.export({ format: "jwk" }).d;

const header = await vapidHeader("https://push.example.com/send/abc123", {
  publicKey: b64url(vapidPublicRaw),
  privateKey: vapidPrivateRaw,
  subject: "mailto:hi@example.com",
});

const [, tPart, kPart] = header.match(/^vapid t=([^,]+), k=(.+)$/) ?? [];
assert.ok(tPart && kPart, "header must be `vapid t=…, k=…`");
assert.equal(kPart, b64url(vapidPublicRaw), "k must carry the VAPID public key");

const [h64, p64, s64] = tPart.split(".");
const claims = JSON.parse(Buffer.from(p64, "base64url").toString());
assert.equal(claims.aud, "https://push.example.com", "aud must be the endpoint origin");
assert.equal(claims.sub, "mailto:hi@example.com");
assert.ok(claims.exp > Math.floor(Date.now() / 1000), "token must not be pre-expired");
assert.ok(claims.exp <= Math.floor(Date.now() / 1000) + 24 * 3600, "exp must be within 24h (RFC 8292)");

// Verify the signature with Node, independent of the Web Crypto path that made it.
const sig = Buffer.from(s64, "base64url");
const verified = crypto.verify(
  "sha256",
  Buffer.from(`${h64}.${p64}`),
  { key: vapidPair.publicKey, dsaEncoding: "ieee-p1363" },
  sig,
);
assert.ok(verified, "VAPID JWT signature must verify against the public key");
console.log("✓ VAPID ES256 JWT verifies and carries correct claims");

// --- 3. base64url helpers round-trip ----------------------------------------
const rnd = crypto.randomBytes(65);
assert.deepEqual(Buffer.from(b64urlDecode(b64urlEncode(rnd))), rnd);
console.log("✓ base64url helpers round-trip");

console.log("\nALL WEB PUSH CRYPTO TESTS PASSED ✅");
