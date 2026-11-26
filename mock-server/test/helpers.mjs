import { createServer } from "node:http";

import { createConfig } from "../src/config.mjs";
import { buildServer } from "../src/server.mjs";

/** Starts the mock server on a free port. Call `stop()` when the test is done. */
export async function startMock(overrides = {}) {
  const config = createConfig({ ...overrides });
  // No webhooks unless a test asks for them, and no waiting when it does.
  config.razorpay.webhookUrl = overrides.webhookUrl ?? "";
  config.razorpay.webhookDelayMs = 0;

  const mock = buildServer(config, { log: () => undefined });
  await new Promise((resolve) => mock.server.listen(0, resolve));
  const url = `http://localhost:${mock.server.address().port}`;
  config.publicUrl = url;

  return {
    ...mock,
    config,
    url,
    stop: () => new Promise((resolve) => mock.server.close(resolve)),
  };
}

/** The `Authorization` header the backend sends to Razorpay. */
export function basic(config) {
  const { keyId, keySecret } = config.razorpay;
  return `Basic ${Buffer.from(`${keyId}:${keySecret}`).toString("base64")}`;
}

export async function postJson(url, body, headers = {}) {
  const response = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...headers },
    body: JSON.stringify(body),
  });
  return { status: response.status, body: await response.json() };
}

/** A tiny server that records what is posted to it, standing in for our backend's webhook. */
export async function startReceiver() {
  const received = [];
  const waiting = [];
  const server = createServer(async (request, response) => {
    const chunks = [];
    for await (const chunk of request) chunks.push(chunk);
    const entry = { headers: request.headers, body: Buffer.concat(chunks).toString() };
    // Hand it straight to someone already waiting, or keep it until somebody asks.
    const waiter = waiting.shift();
    if (waiter) waiter(entry);
    else received.push(entry);
    response.end("{}");
  });
  await new Promise((resolve) => server.listen(0, resolve));

  return {
    url: `http://localhost:${server.address().port}/hook/`,
    received,
    /** Resolves with the next request to arrive (or one that already has, not yet taken). */
    next: () =>
      received.length
        ? Promise.resolve(received.shift())
        : new Promise((resolve) => waiting.push(resolve)),
    stop: () => new Promise((resolve) => server.close(resolve)),
  };
}
