import { uploadPhoto, UploadError, type ChosenPhoto } from "./upload";

const mockApi = jest.fn();

jest.mock("expo-image-picker", () => ({}));
jest.mock("~/lib/api-client", () => ({ api: (...args: unknown[]) => mockApi(...args) }));

const ticket = {
  upload_url: "https://uploads.example/image/upload",
  fields: { folder: "ils/shops/1/logo", signature: "abc", api_key: "k" },
  expires_in: 600,
};

const photo: ChosenPhoto = {
  uri: "file:///photo.jpg",
  name: "photo.jpg",
  type: "image/jpeg",
  size: 1000,
};

describe("uploadPhoto", () => {
  const realFetch = globalThis.fetch;
  afterEach(() => {
    globalThis.fetch = realFetch;
    mockApi.mockReset();
  });

  it("asks the server for a ticket, sends the photo to it, and returns the new id", async () => {
    mockApi.mockResolvedValue(ticket);
    const send = jest
      .fn()
      .mockResolvedValue({ ok: true, json: async () => ({ public_id: "ils/x/y" }) });
    globalThis.fetch = send as unknown as typeof fetch;

    const id = await uploadPhoto(photo, "shop_logo");

    expect(id).toBe("ils/x/y");
    expect(mockApi).toHaveBeenCalledWith("/media/sign/", {
      method: "POST",
      body: { purpose: "shop_logo" },
    });
    const [url, init] = send.mock.calls[0];
    expect(url).toBe(ticket.upload_url);
    expect(init.method).toBe("POST");
  });

  it("refuses a photo of the wrong kind before asking for anything", async () => {
    await expect(uploadPhoto({ ...photo, type: "application/pdf" }, "shop_logo")).rejects.toThrow(
      /JPG, PNG or WebP/,
    );
    expect(mockApi).not.toHaveBeenCalled();
  });

  it("refuses a photo that is too large", async () => {
    await expect(
      uploadPhoto({ ...photo, size: 6 * 1024 * 1024 }, "shop_logo"),
    ).rejects.toBeInstanceOf(UploadError);
  });

  it("explains a refused upload in plain words", async () => {
    mockApi.mockResolvedValue(ticket);
    globalThis.fetch = jest.fn().mockResolvedValue({ ok: false }) as unknown as typeof fetch;

    await expect(uploadPhoto(photo, "shop_logo")).rejects.toThrow("The upload was refused");
  });

  it("explains a dropped connection in plain words", async () => {
    mockApi.mockResolvedValue(ticket);
    globalThis.fetch = jest.fn().mockRejectedValue(new Error("network")) as unknown as typeof fetch;

    await expect(uploadPhoto(photo, "shop_logo")).rejects.toThrow("Check your connection");
  });
});
