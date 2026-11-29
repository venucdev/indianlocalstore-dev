import { api } from "~/lib/api-client";
import type { AuthResponse, RegisterInput, User } from "./types";

type OtpPurpose = "verify_email" | "reset_password";

export const loginRequest = (email: string, password: string) =>
  api<AuthResponse>("/auth/login/", { method: "POST", body: { email, password }, auth: false });

export const registerRequest = (input: RegisterInput) =>
  api("/auth/register/", { method: "POST", body: input, auth: false });

export const verifyEmailRequest = (email: string, code: string) =>
  api<AuthResponse>("/auth/otp/verify/", { method: "POST", body: { email, code }, auth: false });

// The server answers the same way whether or not the email exists.
export const sendCode = (email: string, purpose: OtpPurpose) =>
  api("/auth/otp/send/", { method: "POST", body: { email, purpose }, auth: false });

export const resetPassword = (input: { email: string; code: string; new_password: string }) =>
  api("/auth/password/reset/", { method: "POST", body: input, auth: false });

export const fetchMe = () => api<User>("/me/");

/** Close the account for good. The server needs the password again before it will. */
export const deleteAccountRequest = (password: string) =>
  api("/me/", { method: "DELETE", body: { password } });

export const logoutRequest = (refresh: string | null) =>
  api("/auth/logout/", { method: "POST", body: refresh ? { refresh } : {} });
