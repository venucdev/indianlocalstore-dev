import { z } from "zod";

// These checks only catch typos early. The server has the final say, including on password strength.

const email = z.string().trim().pipe(z.email("Enter a valid email address."));
const code = z.string().regex(/^\d{6}$/, "Enter the 6-digit code.");
const newPassword = z.string().min(8, "Use at least 8 characters.");

export const loginSchema = z.object({
  email,
  password: z.string().min(1, "Enter your password."),
});

export const registerSchema = z.object({
  full_name: z.string().trim().min(2, "Enter your name."),
  email,
  phone: z.string().regex(/^$|^[6-9]\d{9}$/, "Enter a 10-digit mobile number."),
  password: newPassword,
  accepted_terms: z.boolean().refine((agreed) => agreed, "Please agree to continue."),
});

export const verifySchema = z.object({ code });

export const forgotEmailSchema = z.object({ email });

export const resetSchema = z.object({ code, new_password: newPassword });

export type LoginValues = z.infer<typeof loginSchema>;
export type RegisterValues = z.infer<typeof registerSchema>;
export type VerifyValues = z.infer<typeof verifySchema>;
export type ForgotEmailValues = z.infer<typeof forgotEmailSchema>;
export type ResetValues = z.infer<typeof resetSchema>;
