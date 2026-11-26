import { randomBytes } from "node:crypto";

import { readBody, sameText, send, sendJson, sha1Hex } from "./http.mjs";

const ALLOWED_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);
// The fields Cloudinary leaves out of the signature.
const NOT_SIGNED = new Set(["file", "api_key", "signature", "resource_type", "cloud_name"]);

/** Cloudinary's signature: the sorted key=value pairs joined with &, then the secret, SHA-1. */
export function signParams(params, secret) {
  const pairs = Object.keys(params)
    .filter((key) => !NOT_SIGNED.has(key) && params[key] !== "" && params[key] != null)
    .sort()
    .map((key) => `${key}=${params[key]}`)
    .join("&");
  return sha1Hex(pairs + secret);
}

/** Splits a multipart/form-data body into its text fields and the one uploaded file. */
export function parseMultipart(body, contentType) {
  const boundary = /boundary=(?:"([^"]+)"|([^;]+))/.exec(contentType ?? "");
  if (!boundary) return null;
  const marker = Buffer.from(`--${boundary[1] ?? boundary[2]}`);

  const fields = {};
  let file = null;
  let start = body.indexOf(marker);
  while (start !== -1) {
    const next = body.indexOf(marker, start + marker.length);
    if (next === -1) break;
    // Each part is "\r\n<headers>\r\n\r\n<data>\r\n" between two markers.
    const part = body.subarray(start + marker.length + 2, next - 2);
    const split = part.indexOf("\r\n\r\n");
    if (split !== -1) {
      const headers = part.subarray(0, split).toString("latin1");
      const data = part.subarray(split + 4);
      const name = /name="([^"]*)"/.exec(headers)?.[1];
      if (/filename="/.test(headers)) {
        file = { data, type: /Content-Type:\s*([^\r\n]+)/i.exec(headers)?.[1]?.trim() };
      } else if (name) {
        fields[name] = data.toString("utf8");
      }
    }
    start = next;
  }
  return { fields, file };
}

function placeholder(label) {
  const text = label.replace(/[<>&"]/g, "");
  return `<svg xmlns="http://www.w3.org/2000/svg" width="400" height="300" viewBox="0 0 400 300">
  <rect width="400" height="300" fill="#e9edf5"/>
  <text x="200" y="145" text-anchor="middle" font-family="system-ui, sans-serif" font-size="20" fill="#44546a">Mock image</text>
  <text x="200" y="175" text-anchor="middle" font-family="system-ui, sans-serif" font-size="12" fill="#6b7a90">${text}</text>
</svg>`;
}

/**
 * A pretend Cloudinary. Uploads are checked against the same signature rule the real one uses, kept
 * in memory, and shown back at the addresses the backend builds.
 */
export function createCloudinary(config, { log = console.log } = {}) {
  const { cloudName, apiKey, apiSecret } = config.cloudinary;
  const uploads = new Map();

  function rejectIfWrongCloud(response, cloud) {
    if (cloud === cloudName) return false;
    sendJson(response, 404, { error: { message: `Unknown cloud name ${cloud}` } });
    return true;
  }

  async function upload(request, response, cloud) {
    if (rejectIfWrongCloud(response, cloud)) return;
    const form = parseMultipart(await readBody(request), request.headers["content-type"]);
    if (!form?.file) return sendJson(response, 400, { error: { message: "Missing file" } });

    const { fields, file } = form;
    const signature = signParams(fields, apiSecret);
    if (fields.api_key !== apiKey || !sameText(signature, fields.signature ?? "")) {
      log(`upload refused: bad signature for folder ${fields.folder}`);
      return sendJson(response, 401, { error: { message: "Invalid Signature" } });
    }
    if (!ALLOWED_TYPES.has(file.type) || !fields.allowed_formats?.length) {
      return sendJson(response, 400, { error: { message: "Image format is not allowed" } });
    }

    const publicId = `${fields.folder}/${randomBytes(6).toString("hex")}`;
    uploads.set(publicId, { ...file, type: file.type, private: fields.type === "authenticated" });
    log(`uploaded ${publicId} (${file.data.length} bytes)`);
    sendJson(response, 200, {
      public_id: publicId,
      type: fields.type ?? "upload",
      format: file.type.split("/")[1],
      bytes: file.data.length,
      secure_url: `${config.publicUrl}/res/${cloudName}/image/upload/${publicId}`,
    });
  }

  function serve(response, publicId) {
    const stored = uploads.get(publicId);
    if (stored) return send(response, 200, stored.data, { "Content-Type": stored.type });
    send(response, 200, placeholder(publicId), { "Content-Type": "image/svg+xml" });
  }

  /** Public images: /res/<cloud>/image/upload/<transformations>/<public id>. */
  function deliver(_request, response, cloud, rest) {
    if (rejectIfWrongCloud(response, cloud)) return;
    const parts = decodeURIComponent(rest).split("/");
    // A first segment such as "f_auto,q_auto,w_400" is a transformation, not part of the id.
    if (/^[a-z]_[^/]*/.test(parts[0]) && parts.length > 1) parts.shift();
    const publicId = parts.join("/");
    if (uploads.get(publicId)?.private) {
      return sendJson(response, 404, { error: { message: "Resource not found" } });
    }
    serve(response, publicId);
  }

  /** Private documents: a signed link that stops working once `expires_at` has passed. */
  function download(request, response, cloud) {
    if (rejectIfWrongCloud(response, cloud)) return;
    const query = Object.fromEntries(new URL(request.url, config.publicUrl).searchParams);
    const valid =
      query.api_key === apiKey && sameText(signParams(query, apiSecret), query.signature ?? "");
    if (!valid) return sendJson(response, 401, { error: { message: "Invalid Signature" } });
    if (Number(query.expires_at) < Date.now() / 1000) {
      return sendJson(response, 401, { error: { message: "Link has expired" } });
    }
    serve(response, query.public_id);
  }

  return {
    routes: [
      ["POST", /^\/v1_1\/([^/]+)\/image\/upload$/, upload],
      ["GET", /^\/v1_1\/([^/]+)\/image\/download$/, download],
      ["GET", /^\/res\/([^/]+)\/image\/upload\/(.+)$/, deliver],
    ],
    state: () => ({ uploads: uploads.size }),
    uploads,
  };
}
