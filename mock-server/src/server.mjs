import { createServer } from "node:http";
import { pathToFileURL } from "node:url";

import { createCloudinary } from "./cloudinary.mjs";
import { createConfig } from "./config.mjs";
import { preflight, sendJson } from "./http.mjs";
import { createRazorpay } from "./razorpay.mjs";

/** Builds the server without starting it, so tests can start it on any free port. */
export function buildServer(config = createConfig(), { log = console.log } = {}) {
  const razorpay = createRazorpay(config, { log });
  const cloudinary = createCloudinary(config, { log });
  const routes = [
    ...razorpay.routes,
    ...cloudinary.routes,
    [
      "GET",
      /^\/(?:mock\/state)?$/,
      (_request, response) =>
        sendJson(response, 200, {
          name: "ILS mock server",
          razorpay: razorpay.state(),
          cloudinary: cloudinary.state(),
        }),
    ],
  ];

  const server = createServer(async (request, response) => {
    if (request.method === "OPTIONS") return preflight(response);

    const { pathname } = new URL(request.url, "http://mock");
    for (const [method, pattern, handler] of routes) {
      const match = request.method === method && pattern.exec(pathname);
      if (!match) continue;
      try {
        return await handler(request, response, ...match.slice(1));
      } catch (error) {
        log(`${method} ${pathname} failed: ${error.stack}`);
        return sendJson(response, 500, { error: error.message });
      }
    }
    sendJson(response, 404, { error: `No mock for ${request.method} ${pathname}` });
  });

  return { server, razorpay, cloudinary };
}

// Started with `npm start`, not when a test imports this file.
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const config = createConfig();
  const { server } = buildServer(config);
  server.listen(config.port, () => {
    console.log(`Mock server on ${config.publicUrl}`);
    console.log(
      `  Razorpay  key ${config.razorpay.keyId}, webhooks to ${config.razorpay.webhookUrl}`,
    );
    console.log(`  Cloudinary cloud ${config.cloudinary.cloudName}`);
  });
}
