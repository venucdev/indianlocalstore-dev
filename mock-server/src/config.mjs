// Every value can be overridden with an environment variable. The defaults are the ones the demo
// scripts (scripts/startdemo) give the backend, so the two sides agree without any setup.

export function createConfig(overrides = {}) {
  const env = process.env;
  const port = Number(env.MOCK_PORT ?? 4010);

  return {
    port,
    // Where the browser and the backend can reach this server.
    publicUrl: env.MOCK_PUBLIC_URL ?? `http://localhost:${port}`,
    razorpay: {
      keyId: env.RAZORPAY_KEY_ID ?? "rzp_test_mock",
      keySecret: env.RAZORPAY_KEY_SECRET ?? "mock_key_secret",
      webhookSecret: env.RAZORPAY_WEBHOOK_SECRET ?? "mock_webhook_secret",
      // The backend's webhook address. Set it to "" to turn webhooks off.
      webhookUrl: env.MOCK_WEBHOOK_URL ?? "http://localhost:8000/api/v1/payments/razorpay/webhook/",
      // How long after a payment the webhook is sent, so the app's own confirmation arrives first.
      webhookDelayMs: Number(env.MOCK_WEBHOOK_DELAY_MS ?? 1000),
    },
    cloudinary: {
      cloudName: env.CLOUDINARY_CLOUD_NAME ?? "mockcloud",
      apiKey: env.CLOUDINARY_API_KEY ?? "mock_api_key",
      apiSecret: env.CLOUDINARY_API_SECRET ?? "mock_api_secret",
    },
    ...overrides,
  };
}
