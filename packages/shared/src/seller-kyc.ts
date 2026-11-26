// TODO(T-0.8): replace with types generated from the backend's OpenAPI schema.

export type KycKind = "id_proof" | "shop_proof" | "other";

export interface KycDocument {
  id: string;
  kind: KycKind;
  public_id: string;
  created_at: string;
}

/** GET /seller/kyc/: how far the shop's approval has got and what is still needed. */
export interface KycOverview {
  status: "pending_kyc" | "active" | "suspended" | "rejected";
  status_note: string;
  required: KycKind[];
  missing: KycKind[];
  documents: KycDocument[];
}

export const KYC_KIND_LABEL: Record<KycKind, { title: string; hint: string }> = {
  id_proof: {
    title: "Your ID",
    hint: "A clear photo of your Aadhaar, PAN or voter ID. Cover the Aadhaar number except the last four digits.",
  },
  shop_proof: {
    title: "Proof of your shop",
    hint: "Trade licence, GST certificate, FSSAI licence or rent agreement showing the shop's address.",
  },
  other: { title: "Anything else", hint: "Something that helps us check your shop." },
};

/** What is left to send, in words the owner would use. */
export function describeMissing(missing: KycKind[]): string {
  if (missing.length === 0) return "Everything we need has been sent.";
  return `Still needed: ${missing.map((kind) => KYC_KIND_LABEL[kind].title.toLowerCase()).join(" and ")}.`;
}

/** What to say when a shop was not approved or was paused, using the platform's own reason. */
export function statusExplanation(status: KycOverview["status"], note: string): string {
  // The admin types the reason freely, so give it exactly one full stop.
  const reason = note ? ` Reason: ${note.replace(/[.!?\s]+$/, "")}.` : "";
  if (status === "rejected") {
    return `We couldn't approve your shop yet.${reason} Fix the details, then send it for review again.`;
  }
  if (status === "suspended") return `Your shop is paused, so shoppers can't see it.${reason}`;
  if (status === "pending_kyc") return "Our team is checking your shop. This usually takes a day.";
  return "";
}

export type UploadPurpose = "shop_logo" | "shop_banner" | "product_image" | "kyc_document";

/** POST /media/sign/: where to send one photo and the fields that prove we allowed it. */
export interface UploadTicket {
  upload_url: string;
  fields: Record<string, string>;
  expires_in: number;
}

/** The part of Cloudinary's reply we use. `public_id` is what gets saved on our side. */
export interface UploadedImage {
  public_id: string;
}
