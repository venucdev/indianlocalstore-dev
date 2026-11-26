import { readFile } from "node:fs/promises";

import { basicAuth, hmacHex, razorpayError, readJson, send, sendJson } from "./http.mjs";

const CHECKOUT_SCRIPT = new URL("./checkout.js", import.meta.url);

/**
 * A pretend Razorpay. It keeps orders, payments and refunds in memory, answers the three calls the
 * backend makes, serves a stand-in for Razorpay's checkout sheet, and sends the same signed webhooks
 * the real one would.
 */
export function createRazorpay(config, { log = console.log } = {}) {
  const { keyId, keySecret, webhookSecret, webhookUrl, webhookDelayMs } = config.razorpay;
  const orders = new Map();
  const payments = new Map();
  const refunds = new Map();
  let counter = 0;
  const nextId = (prefix) => `${prefix}_mock${String(++counter).padStart(4, "0")}`;

  async function sendWebhook(event, payload) {
    if (!webhookUrl) return;
    const body = JSON.stringify({ event, payload });
    try {
      const response = await fetch(webhookUrl, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Razorpay-Signature": hmacHex(webhookSecret, body),
          "X-Razorpay-Event-Id": nextId("evt"),
        },
        body,
      });
      log(`webhook ${event} -> ${response.status}`);
    } catch (error) {
      // The backend may simply not be running. A real Razorpay would retry; we just say so.
      log(`webhook ${event} could not be delivered: ${error.message}`);
    }
  }

  const later = (work) => setTimeout(work, webhookDelayMs).unref();

  function isSignedIn(request) {
    const credentials = basicAuth(request);
    return Boolean(credentials) && credentials.user === keyId && credentials.password === keySecret;
  }

  async function createOrder(request, response) {
    if (!isSignedIn(request)) return razorpayError(response, 401, "Authentication failed");
    const { amount, currency = "INR", receipt = "", notes = {} } = await readJson(request);
    if (!Number.isInteger(amount) || amount < 100) {
      return razorpayError(response, 400, "Order amount less than minimum amount allowed");
    }
    const order = {
      id: nextId("order"),
      entity: "order",
      amount,
      amount_paid: 0,
      currency,
      receipt,
      notes,
      status: "created",
      created_at: Math.floor(Date.now() / 1000),
    };
    orders.set(order.id, order);
    log(`order ${order.id} for ${amount / 100} ${currency} (${receipt})`);
    sendJson(response, 200, order);
  }

  async function refund(request, response, paymentId) {
    if (!isSignedIn(request)) return razorpayError(response, 401, "Authentication failed");
    const payment = payments.get(paymentId);
    if (!payment) return razorpayError(response, 400, "The id provided does not exist");
    const { amount = payment.amount, receipt = "", notes = {} } = await readJson(request);
    if (payment.refunded + amount > payment.amount) {
      return razorpayError(
        response,
        400,
        "The refund amount provided is greater than amount captured",
      );
    }
    payment.refunded += amount;
    const created = {
      id: nextId("rfnd"),
      entity: "refund",
      payment_id: paymentId,
      amount,
      currency: "INR",
      receipt,
      notes,
      status: "pending",
      created_at: Math.floor(Date.now() / 1000),
    };
    refunds.set(created.id, created);
    log(`refund ${created.id} of ${amount / 100} for ${paymentId}`);
    sendJson(response, 200, created);

    // Real refunds finish later, and tell us by webhook.
    later(() => {
      created.status = "processed";
      sendWebhook("refund.processed", { refund: { entity: created } });
    });
  }

  /** What the stand-in checkout sheet calls when the customer taps Pay (or the failure button). */
  async function pay(request, response) {
    const { order_id: orderId, outcome = "success" } = await readJson(request);
    const order = orders.get(orderId);
    if (!order) return sendJson(response, 404, { error: "Unknown order" });

    const paymentId = nextId("pay");
    if (outcome !== "success") {
      const failed = {
        id: paymentId,
        order_id: orderId,
        amount: order.amount,
        status: "failed",
        error_description: "Payment failed (simulated by the mock server)",
      };
      later(() => sendWebhook("payment.failed", { payment: { entity: failed } }));
      return sendJson(response, 402, { error: failed.error_description });
    }

    const payment = {
      id: paymentId,
      order_id: orderId,
      amount: order.amount,
      refunded: 0,
      status: "captured",
    };
    payments.set(paymentId, payment);
    order.status = "paid";
    order.amount_paid = order.amount;
    log(`payment ${paymentId} captured for ${orderId}`);

    later(() =>
      sendWebhook("payment.captured", {
        payment: { entity: { id: paymentId, order_id: orderId, amount: order.amount } },
      }),
    );
    sendJson(response, 200, {
      razorpay_order_id: orderId,
      razorpay_payment_id: paymentId,
      razorpay_signature: hmacHex(keySecret, `${orderId}|${paymentId}`),
    });
  }

  async function checkoutScript(_request, response) {
    const script = (await readFile(CHECKOUT_SCRIPT, "utf8")).replaceAll(
      "__MOCK_URL__",
      config.publicUrl,
    );
    send(response, 200, script, { "Content-Type": "text/javascript; charset=utf-8" });
  }

  return {
    routes: [
      ["POST", /^\/v1\/orders$/, createOrder],
      ["POST", /^\/v1\/payments\/([^/]+)\/refund$/, refund],
      ["POST", /^\/mock\/razorpay\/pay$/, pay],
      ["GET", /^\/mock\/razorpay\/checkout\.js$/, checkoutScript],
    ],
    state: () => ({ orders: orders.size, payments: payments.size, refunds: refunds.size }),
    // The tests use these to see what happened without going through HTTP.
    orders,
    payments,
    refunds,
  };
}
