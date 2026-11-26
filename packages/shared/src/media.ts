/** The photo types the server accepts. They match what it asks Cloudinary to allow. */
export const IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"] as const;

/** Phone photos are big, and shop owners are often on slow connections. */
export const MAX_IMAGE_BYTES = 5 * 1024 * 1024;

/** Why a chosen photo can't be uploaded, in words for the shop owner, or null if it can. */
export function imageProblem(file: { type: string; size: number }): string | null {
  if (!(IMAGE_TYPES as readonly string[]).includes(file.type)) {
    return "Please choose a JPG, PNG or WebP photo.";
  }
  if (file.size > MAX_IMAGE_BYTES) {
    const megabytes = Math.round(MAX_IMAGE_BYTES / (1024 * 1024));
    return `That photo is too large. Please choose one under ${megabytes} MB.`;
  }
  return null;
}
