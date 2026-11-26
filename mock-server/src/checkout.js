// A stand-in for https://checkout.razorpay.com/v1/checkout.js. The app loads it in place of the real
// script and uses it the same way: new Razorpay(options).open(). Paying here asks the mock server
// for a genuine signature, so the backend's verification runs exactly as it would for real.
(function () {
  var MOCK_URL = "__MOCK_URL__";

  function element(tag, styles, text) {
    var node = document.createElement(tag);
    Object.assign(node.style, styles);
    if (text) node.textContent = text;
    return node;
  }

  function button(label, background, color) {
    return element(
      "button",
      {
        padding: "12px 16px",
        border: "0",
        borderRadius: "10px",
        background: background,
        color: color,
        font: "600 15px system-ui, sans-serif",
        cursor: "pointer",
      },
      label,
    );
  }

  function Razorpay(options) {
    this.options = options;
  }

  Razorpay.prototype.open = function () {
    var options = this.options;
    var rupees = (options.amount / 100).toFixed(2);

    var overlay = element("div", {
      position: "fixed",
      inset: "0",
      zIndex: "2147483647",
      display: "grid",
      placeItems: "center",
      background: "rgba(0, 0, 0, 0.55)",
    });
    var card = element("div", {
      width: "min(360px, 92vw)",
      padding: "24px",
      borderRadius: "16px",
      background: "#fff",
      color: "#1b1b1f",
      font: "15px system-ui, sans-serif",
      display: "flex",
      flexDirection: "column",
      gap: "12px",
    });
    var title = element("div", { font: "700 18px system-ui, sans-serif" }, "Mock Razorpay");
    var note = element(
      "div",
      { color: "#555" },
      options.description + " · test mode, no real money moves",
    );
    var amount = element("div", { font: "700 28px system-ui, sans-serif" }, "₹" + rupees);
    var message = element("div", { minHeight: "20px", color: "#b3261e" });
    var pay = button("Pay ₹" + rupees + " with UPI", "#1a56db", "#fff");
    var fail = button("Simulate a failed payment", "#f1f1f4", "#1b1b1f");
    var close = button("Close", "transparent", "#555");

    function finish() {
      overlay.remove();
    }

    function attempt(outcome) {
      pay.disabled = fail.disabled = true;
      message.textContent = "";
      return fetch(MOCK_URL + "/mock/razorpay/pay", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ order_id: options.order_id, outcome: outcome }),
      }).then(function (response) {
        pay.disabled = fail.disabled = false;
        return response.json().then(function (body) {
          return { ok: response.ok, body: body };
        });
      });
    }

    pay.onclick = function () {
      attempt("success")
        .then(function (result) {
          if (!result.ok) {
            message.textContent = "Something went wrong. Try again.";
            return;
          }
          finish();
          options.handler(result.body);
        })
        .catch(function () {
          pay.disabled = fail.disabled = false;
          message.textContent = "Couldn't reach the mock server.";
        });
    };

    // Like the real sheet, a failed try leaves it open so the customer can try again or leave.
    fail.onclick = function () {
      attempt("fail").then(function (result) {
        message.textContent = result.body.error || "Payment failed.";
      });
    };

    close.onclick = function () {
      finish();
      if (options.modal && options.modal.ondismiss) options.modal.ondismiss();
    };

    [title, note, amount, message, pay, fail, close].forEach(function (part) {
      card.appendChild(part);
    });
    overlay.appendChild(card);
    document.body.appendChild(overlay);
  };

  window.Razorpay = Razorpay;
})();
