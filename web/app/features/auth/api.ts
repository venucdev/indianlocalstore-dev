import { api } from "~/lib/api-client";

type OtpPurpose = "verify_email" | "reset_password";

/** Ask for a new code. The server answers the same way whether or not the email exists. */
export function sendCode(email: string, purpose: OtpPurpose): Promise<void> {
  return api("/auth/otp/send/", { method: "POST", body: { email, purpose }, auth: false });
}

export function resetPassword(input: {
  email: string;
  code: string;
  new_password: string;
}): Promise<void> {
  return api("/auth/password/reset/", { method: "POST", body: input, auth: false });
}
