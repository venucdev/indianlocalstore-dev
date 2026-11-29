// TODO(T-0.8): replace with types generated from the backend's OpenAPI schema.

export type Role = "customer" | "seller" | "admin";

export interface User {
  id: string;
  email: string;
  phone: string | null;
  full_name: string;
  role: Role;
  is_verified: boolean;
  notification_preferences: Record<string, boolean>;
}

/** Unlike the browser, the app gets the refresh token in the response body. */
export interface AuthResponse {
  access: string;
  refresh: string;
  user: User;
}

export interface RegisterInput {
  full_name: string;
  email: string;
  password: string;
  phone?: string;
  role?: "customer" | "seller";
  /** They ticked "I agree to the Terms of use and Privacy policy". The server refuses without it. */
  accepted_terms: boolean;
}
