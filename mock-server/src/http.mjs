import { createHash, createHmac, timingSafeEqual } from "node:crypto";

export function hmacHex(secret, message) {
  return createHmac("sha256", secret).update(message).digest("hex");
}

export function sha1Hex(text) {
  return createHash("sha1").update(text).digest("hex");
}

export function sameText(a, b) {
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  return left.length === right.length && timingSafeEqual(left, right);
}

export async function readBody(request) {
  const chunks = [];
  for await (const chunk of request) chunks.push(chunk);
  return Buffer.concat(chunks);
}

export async function readJson(request) {
  const body = await readBody(request);
  return body.length ? JSON.parse(body.toString("utf8")) : {};
}

// The checkout sheet and the photo upload run in a browser on another port, so every answer says
// that is fine.
const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "*",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
};

export function send(response, status, body, headers = {}) {
  response.writeHead(status, { ...CORS, ...headers });
  response.end(body);
}

export function sendJson(response, status, data) {
  send(response, status, JSON.stringify(data), { "Content-Type": "application/json" });
}

/** Razorpay's error shape, so the backend's error handling gets exercised too. */
export function razorpayError(response, status, description) {
  sendJson(response, status, {
    error: { code: "BAD_REQUEST_ERROR", description, source: "business", reason: "mock" },
  });
}

export function preflight(response) {
  send(response, 204, "");
}

/** Reads "user:password" from an Authorization: Basic header. */
export function basicAuth(request) {
  const header = request.headers.authorization ?? "";
  if (!header.startsWith("Basic ")) return null;
  const [user, ...rest] = Buffer.from(header.slice(6), "base64").toString().split(":");
  return { user, password: rest.join(":") };
}
