import assert from "node:assert/strict";
import { afterEach, beforeEach, describe, it } from "node:test";

import { signParams } from "../src/cloudinary.mjs";
import { startMock } from "./helpers.mjs";

const PNG = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]);

describe("mock Cloudinary", () => {
  let mock;
  beforeEach(async () => {
    mock = await startMock();
  });
  afterEach(() => mock.stop());

  /** What the app does: send the fields the backend signed, plus the photo. */
  function signedFields(overrides = {}) {
    const { apiKey, apiSecret } = mock.config.cloudinary;
    const fields = {
      allowed_formats: "jpg,jpeg,png,webp",
      folder: "ils/shops/abc/logo",
      timestamp: "1700000000",
      ...overrides,
    };
    return { ...fields, api_key: apiKey, signature: signParams(fields, apiSecret) };
  }

  async function upload(fields, { type = "image/png" } = {}) {
    const form = new FormData();
    for (const [name, value] of Object.entries(fields)) form.append(name, value);
    form.append("file", new Blob([PNG], { type }), "photo.png");
    const response = await fetch(`${mock.url}/v1_1/mockcloud/image/upload`, {
      method: "POST",
      body: form,
    });
    return { status: response.status, body: await response.json() };
  }

  describe("uploading", () => {
    it("accepts a correctly signed photo and files it under the signed folder", async () => {
      const { status, body } = await upload(signedFields());

      assert.equal(status, 200);
      assert.match(body.public_id, /^ils\/shops\/abc\/logo\/[0-9a-f]{12}$/);
      assert.equal(body.type, "upload");
      assert.equal(body.bytes, PNG.length);
    });

    it("keeps private documents private", async () => {
      const { body } = await upload(
        signedFields({ folder: "ils/shops/abc/kyc", type: "authenticated" }),
      );

      assert.equal(body.type, "authenticated");
      const publicLink = await fetch(`${mock.url}/res/mockcloud/image/upload/${body.public_id}`);
      assert.equal(publicLink.status, 404);
    });

    it("refuses a folder that was changed after signing", async () => {
      const fields = signedFields();
      fields.folder = "ils/shops/someone-else/logo";

      const { status, body } = await upload(fields);

      assert.equal(status, 401);
      assert.equal(body.error.message, "Invalid Signature");
    });

    it("refuses a wrong api key", async () => {
      const { status } = await upload({ ...signedFields(), api_key: "other" });

      assert.equal(status, 401);
    });

    it("refuses files that are not images", async () => {
      const { status } = await upload(signedFields(), { type: "application/pdf" });

      assert.equal(status, 400);
    });

    it("refuses a request with no file", async () => {
      const form = new FormData();
      form.append("folder", "x");
      const response = await fetch(`${mock.url}/v1_1/mockcloud/image/upload`, {
        method: "POST",
        body: form,
      });

      assert.equal(response.status, 400);
    });

    it("does not answer for another cloud", async () => {
      const response = await fetch(`${mock.url}/v1_1/elsewhere/image/upload`, { method: "POST" });

      assert.equal(response.status, 404);
    });
  });

  describe("showing images", () => {
    it("serves an uploaded photo through a resized link", async () => {
      const { body } = await upload(signedFields());

      const response = await fetch(
        `${mock.url}/res/mockcloud/image/upload/f_auto,q_auto,w_400,c_limit/${body.public_id}`,
      );

      assert.equal(response.status, 200);
      assert.equal(response.headers.get("content-type"), "image/png");
      assert.deepEqual(new Uint8Array(await response.arrayBuffer()), PNG);
    });

    it("draws a placeholder for a photo it never received, such as demo data", async () => {
      const response = await fetch(
        `${mock.url}/res/mockcloud/image/upload/f_auto,q_auto/ils/shops/seed/logo/one`,
      );

      assert.equal(response.headers.get("content-type"), "image/svg+xml");
      assert.match(await response.text(), /ils\/shops\/seed\/logo\/one/);
    });
  });

  describe("private downloads", () => {
    async function uploadedDocument() {
      const { body } = await upload(
        signedFields({ folder: "ils/shops/abc/kyc", type: "authenticated" }),
      );
      return body.public_id;
    }

    function link(publicId, { expiresIn = 300, tamper = false } = {}) {
      const { apiKey, apiSecret } = mock.config.cloudinary;
      const signed = {
        expires_at: String(Math.floor(Date.now() / 1000) + expiresIn),
        public_id: publicId,
        timestamp: String(Math.floor(Date.now() / 1000)),
        type: "authenticated",
      };
      const query = new URLSearchParams({
        ...signed,
        api_key: apiKey,
        signature: signParams(signed, apiSecret),
      });
      if (tamper) query.set("public_id", "ils/shops/other/kyc/x");
      return `${mock.url}/v1_1/mockcloud/image/download?${query}`;
    }

    it("opens with a valid, unexpired link", async () => {
      const response = await fetch(link(await uploadedDocument()));

      assert.equal(response.status, 200);
      assert.equal(response.headers.get("content-type"), "image/png");
    });

    it("stops working after the link expires", async () => {
      const response = await fetch(link(await uploadedDocument(), { expiresIn: -10 }));

      assert.equal(response.status, 401);
    });

    it("refuses a link that was edited", async () => {
      const response = await fetch(link(await uploadedDocument(), { tamper: true }));

      assert.equal(response.status, 401);
    });
  });
});

describe("signParams", () => {
  it("sorts the pairs, skips blanks and file fields, and appends the secret", () => {
    const params = { timestamp: "1", folder: "a", file: "ignored", api_key: "k", empty: "" };

    // sha1("folder=a&timestamp=1" + "secret")
    assert.equal(signParams(params, "secret"), "c6ef7a9390efe6740b6adefaf61c776674c6d294");
  });
});
