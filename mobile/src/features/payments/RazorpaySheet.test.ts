import { checkoutHtml, parseMessage } from "./RazorpaySheet";

jest.mock("react-native-webview", () => ({ WebView: "WebView" }));

const payment = {
  provider: "razorpay" as const,
  key_id: "rzp_test_123",
  razorpay_order_id: "order_abc",
  amount: 25050,
  currency: "INR" as const,
  order_number: "ILS-ABC123",
};

describe("the Razorpay checkout page", () => {
  it("carries the order to Razorpay and reports back through the web view", () => {
    const html = checkoutHtml(payment, { name: "Asha", email: "a@example.com" }, "#1B7A2B");

    expect(html).toContain("https://checkout.razorpay.com/v1/checkout.js");
    expect(html).toContain('"order_id":"order_abc"');
    expect(html).toContain('"amount":25050');
    expect(html).toContain("ReactNativeWebView.postMessage");
  });

  it("can't be broken out of by a name with markup in it", () => {
    const html = checkoutHtml(payment, { name: "</script><script>alert(1)</script>" }, "#000");

    expect(html).not.toContain("</script><script>alert(1)");
    expect(html).toContain("\\u003c/script>");
  });
});

describe("what the checkout page says back", () => {
  it("reads a finished payment", () => {
    const result = {
      razorpay_order_id: "order_abc",
      razorpay_payment_id: "pay_1",
      razorpay_signature: "sig",
    };
    expect(parseMessage(JSON.stringify({ type: "paid", result }))).toEqual({
      status: "paid",
      result,
    });
  });

  it("reads a closed sheet and a failure", () => {
    expect(parseMessage('{"type":"dismissed"}')).toEqual({ status: "dismissed" });
    expect(parseMessage('{"type":"failed","reason":"No network"}')).toEqual({
      status: "failed",
      reason: "No network",
    });
  });

  it("ignores anything it doesn't understand, and a 'paid' with no signature", () => {
    expect(parseMessage("not json")).toBeNull();
    expect(parseMessage('{"type":"other"}')).toBeNull();
    expect(parseMessage('{"type":"paid","result":{}}')).toBeNull();
  });
});
