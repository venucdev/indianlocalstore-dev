import assert from "node:assert/strict";
import { afterEach, beforeEach, describe, it } from "node:test";

import { hmacHex } from "../src/http.mjs";
import { basic, postJson, startMock, startReceiver } from "./helpers.mjs";

describe("mock Razorpay", () => {
  let mock;
  beforeEach(async () => {
    mock = await startMock();
  });
  afterEach(() => mock.stop());

  const createOrder = (body = { amount: 20000, receipt: "ILS-ABC123" }) =>
    postJson(`${mock.url}/v1/orders`, body, { Authorization: basic(mock.config) });

  describe("orders", () => {
    it("creates an order for the amount in paise", async () => {
      const { status, body } = await createOrder();

      assert.equal(status, 200);
      assert.match(body.id, /^order_mock\d+$/);
      assert.equal(body.amount, 20000);
      assert.equal(body.currency, "INR");
      assert.equal(body.receipt, "ILS-ABC123");
    });

    it("gives every order its own id", async () => {
      const first = await createOrder();
      const second = await createOrder();

      assert.notEqual(first.body.id, second.body.id);
    });

    it("refuses wrong credentials", async () => {
      const { status } = await postJson(
        `${mock.url}/v1/orders`,
        { amount: 20000 },
        { Authorization: `Basic ${Buffer.from("rzp_test_mock:wrong").toString("base64")}` },
      );

      assert.equal(status, 401);
    });

    it("refuses an amount below one rupee, as Razorpay does", async () => {
      const { status, body } = await createOrder({ amount: 50 });

      assert.equal(status, 400);
      assert.match(body.error.description, /minimum amount/);
    });
  });

  describe("paying", () => {
    it("returns a signature the backend will accept", async () => {
      const { body: order } = await createOrder();

      const { status, body } = await postJson(`${mock.url}/mock/razorpay/pay`, {
        order_id: order.id,
      });

      assert.equal(status, 200);
      assert.equal(body.razorpay_order_id, order.id);
      assert.equal(
        body.razorpay_signature,
        hmacHex("mock_key_secret", `${order.id}|${body.razorpay_payment_id}`),
      );
      assert.equal(mock.razorpay.orders.get(order.id).status, "paid");
    });

    it("can simulate a failed payment", async () => {
      const { body: order } = await createOrder();

      const { status } = await postJson(`${mock.url}/mock/razorpay/pay`, {
        order_id: order.id,
        outcome: "fail",
      });

      assert.equal(status, 402);
      assert.equal(mock.razorpay.payments.size, 0);
    });

    it("does not know orders it never created", async () => {
      const { status } = await postJson(`${mock.url}/mock/razorpay/pay`, { order_id: "order_x" });

      assert.equal(status, 404);
    });
  });

  describe("refunds", () => {
    async function paidOrder() {
      const { body: order } = await createOrder();
      const { body: paid } = await postJson(`${mock.url}/mock/razorpay/pay`, {
        order_id: order.id,
      });
      return paid.razorpay_payment_id;
    }

    const refund = (paymentId, body) =>
      postJson(`${mock.url}/v1/payments/${paymentId}/refund`, body, {
        Authorization: basic(mock.config),
      });

    it("refunds a payment and starts out pending, like the real thing", async () => {
      const paymentId = await paidOrder();

      const { status, body } = await refund(paymentId, { amount: 20000, receipt: "r1" });

      assert.equal(status, 200);
      assert.equal(body.status, "pending");
      assert.equal(body.payment_id, paymentId);
      assert.equal(body.amount, 20000);
    });

    it("will not refund more than was paid", async () => {
      const paymentId = await paidOrder();
      await refund(paymentId, { amount: 15000 });

      const { status, body } = await refund(paymentId, { amount: 15000 });

      assert.equal(status, 400);
      assert.match(body.error.description, /greater than amount captured/);
    });

    it("does not know unpaid payments", async () => {
      const { status } = await refund("pay_nope", { amount: 100 });

      assert.equal(status, 400);
    });
  });

  describe("checkout script", () => {
    it("is served with the mock server's own address filled in", async () => {
      const response = await fetch(`${mock.url}/mock/razorpay/checkout.js`);
      const script = await response.text();

      assert.equal(response.headers.get("content-type"), "text/javascript; charset=utf-8");
      assert.ok(script.includes(`var MOCK_URL = "${mock.url}"`));
      assert.ok(!script.includes("__MOCK_URL__"));
      assert.match(script, /window\.Razorpay = Razorpay/);
    });
  });
});

describe("mock Razorpay webhooks", () => {
  let receiver;
  let mock;
  beforeEach(async () => {
    receiver = await startReceiver();
    mock = await startMock({ webhookUrl: receiver.url });
  });
  afterEach(async () => {
    await mock.stop();
    await receiver.stop();
  });

  it("sends a signed payment.captured after a payment", async () => {
    const { body: order } = await postJson(
      `${mock.url}/v1/orders`,
      { amount: 20000 },
      { Authorization: basic(mock.config) },
    );
    const { body: paid } = await postJson(`${mock.url}/mock/razorpay/pay`, { order_id: order.id });

    const hook = await receiver.next();

    const event = JSON.parse(hook.body);
    assert.equal(event.event, "payment.captured");
    assert.equal(event.payload.payment.entity.id, paid.razorpay_payment_id);
    assert.equal(event.payload.payment.entity.order_id, order.id);
    assert.equal(hook.headers["x-razorpay-signature"], hmacHex("mock_webhook_secret", hook.body));
    assert.ok(hook.headers["x-razorpay-event-id"]);
  });

  it("sends payment.failed for a simulated failure", async () => {
    const { body: order } = await postJson(
      `${mock.url}/v1/orders`,
      { amount: 20000 },
      { Authorization: basic(mock.config) },
    );
    await postJson(`${mock.url}/mock/razorpay/pay`, { order_id: order.id, outcome: "fail" });

    const event = JSON.parse((await receiver.next()).body);

    assert.equal(event.event, "payment.failed");
    assert.equal(event.payload.payment.entity.order_id, order.id);
  });

  it("sends refund.processed once a refund is made", async () => {
    const { body: order } = await postJson(
      `${mock.url}/v1/orders`,
      { amount: 20000 },
      { Authorization: basic(mock.config) },
    );
    const { body: paid } = await postJson(`${mock.url}/mock/razorpay/pay`, { order_id: order.id });
    await receiver.next(); // the payment.captured

    const { body: refund } = await postJson(
      `${mock.url}/v1/payments/${paid.razorpay_payment_id}/refund`,
      { amount: 20000 },
      { Authorization: basic(mock.config) },
    );
    const event = JSON.parse((await receiver.next()).body);

    assert.equal(event.event, "refund.processed");
    assert.equal(event.payload.refund.entity.id, refund.id);
    assert.equal(event.payload.refund.entity.payment_id, paid.razorpay_payment_id);
    assert.equal(event.payload.refund.entity.status, "processed");
  });
});
