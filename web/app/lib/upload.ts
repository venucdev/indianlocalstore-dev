import {
  imageProblem,
  type UploadedImage,
  type UploadPurpose,
  type UploadTicket,
} from "@ils/shared";

import { api } from "~/lib/api-client";

/** The photo can't be uploaded. The message is safe to show the shop owner as it is. */
export class UploadError extends Error {}

/**
 * Upload one photo. The server hands out a signed ticket, then the browser sends the photo straight
 * to Cloudinary, so it never passes through our own server. Returns the id to save on the shop.
 */
export async function uploadImage(file: File, purpose: UploadPurpose): Promise<string> {
  const problem = imageProblem(file);
  if (problem) throw new UploadError(problem);

  const ticket = await api<UploadTicket>("/media/sign/", { method: "POST", body: { purpose } });

  const form = new FormData();
  for (const [name, value] of Object.entries(ticket.fields)) form.append(name, value);
  form.append("file", file);

  let response: Response;
  try {
    response = await fetch(ticket.upload_url, { method: "POST", body: form });
  } catch {
    throw new UploadError("We couldn't upload that. Check your connection and try again.");
  }
  if (!response.ok) throw new UploadError("The upload was refused. Please try another photo.");

  const uploaded = (await response.json()) as UploadedImage;
  return uploaded.public_id;
}
