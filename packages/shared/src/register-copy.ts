export type SignUpRole = "customer" | "seller";

/** What the create-account screen says, for a shopper and for a shop owner. */
export interface RegisterCopy {
  title: string;
  subtitle: string;
  phoneHint: string;
  button: string;
}

const COPY: Record<SignUpRole, RegisterCopy> = {
  customer: {
    title: "Create your account",
    subtitle: "Order from shops on your street in a few taps.",
    phoneHint: "For delivery updates. 10 digits, without +91.",
    button: "Create account",
  },
  seller: {
    title: "Create your shop owner account",
    subtitle:
      "Put your shop in front of neighbours who are already looking. You'll set up the shop right after you confirm your email.",
    phoneHint: "So shoppers and our team can reach you about orders. 10 digits, without +91.",
    button: "Create shop owner account",
  },
};

export const registerCopy = (role: SignUpRole): RegisterCopy => COPY[role];

/** Where to send someone once their email is confirmed, so a new shop owner lands on shop setup. */
export function afterSignUp(role: SignUpRole, next: string | null): string | null {
  if (next) return next;
  return role === "seller" ? "/seller" : null;
}
