import { formatINR } from "./format";

// What a shop sees besides orders and products: its coupons, its reviews, and what it is paid.

// --- Coupons -------------------------------------------------------------------------------------

export type CouponKind = "percent" | "flat";

export interface ApiCoupon {
  id: string;
  code: string;
  kind: CouponKind;
  value: string;
  max_discount: string | null;
  min_order_amount: string;
  starts_at: string | null;
  ends_at: string | null;
  usage_limit: number | null;
  per_customer_limit: number;
  is_active: boolean;
  uses: number;
}

export interface Coupon {
  id: string;
  code: string;
  kind: CouponKind;
  value: number;
  maxDiscount: number | null;
  minOrder: number;
  endsAt: string | null;
  usageLimit: number | null;
  perCustomerLimit: number;
  isActive: boolean;
  uses: number;
}

export function toCoupon(coupon: ApiCoupon): Coupon {
  return {
    id: coupon.id,
    code: coupon.code,
    kind: coupon.kind,
    value: Number(coupon.value),
    maxDiscount: coupon.max_discount === null ? null : Number(coupon.max_discount),
    minOrder: Number(coupon.min_order_amount),
    endsAt: coupon.ends_at,
    usageLimit: coupon.usage_limit,
    perCustomerLimit: coupon.per_customer_limit,
    isActive: coupon.is_active,
    uses: coupon.uses,
  };
}

/** "10% off, up to ₹50, on orders of ₹200 or more". */
export function describeCoupon(
  coupon: Pick<Coupon, "kind" | "value" | "maxDiscount" | "minOrder">,
) {
  const parts = [
    coupon.kind === "percent" ? `${coupon.value}% off` : `${formatINR(coupon.value)} off`,
  ];
  if (coupon.kind === "percent" && coupon.maxDiscount !== null) {
    parts.push(`up to ${formatINR(coupon.maxDiscount)}`);
  }
  if (coupon.minOrder > 0) parts.push(`on orders of ${formatINR(coupon.minOrder)} or more`);
  return parts.join(", ");
}

/** What the new-coupon form holds: everything as the text people typed. */
export interface CouponForm {
  code: string;
  kind: CouponKind;
  value: string;
  maxDiscount: string;
  minOrder: string;
  usageLimit: string;
}

export interface NewCouponInput {
  code: string;
  kind: CouponKind;
  value: string;
  max_discount?: string;
  min_order_amount?: string;
  usage_limit?: number;
}

export const EMPTY_COUPON_FORM: CouponForm = {
  code: "",
  kind: "percent",
  value: "",
  maxDiscount: "",
  minOrder: "",
  usageLimit: "",
};

/** Check the form before sending it. Returns the request, or what to fix, field by field. */
export function couponInput(
  form: CouponForm,
):
  | { ok: true; input: NewCouponInput }
  | { ok: false; errors: Partial<Record<keyof CouponForm, string>> } {
  const errors: Partial<Record<keyof CouponForm, string>> = {};
  const code = form.code.trim().toUpperCase();
  if (!/^[A-Z0-9]{3,20}$/.test(code))
    errors.code = "Use 3 to 20 letters or numbers, with no spaces.";

  const value = Number(form.value);
  if (!form.value.trim() || !Number.isFinite(value) || value <= 0) {
    errors.value = "Enter an amount above zero.";
  } else if (form.kind === "percent" && value > 90) {
    errors.value = "A percentage can be at most 90.";
  }

  const positive = (text: string) => text.trim() === "" || Number(text) > 0;
  if (form.kind === "percent" && !positive(form.maxDiscount)) {
    errors.maxDiscount = "Leave it empty, or enter an amount above zero.";
  }
  if (form.minOrder.trim() !== "" && !(Number(form.minOrder) >= 0)) {
    errors.minOrder = "Enter an amount, or leave it empty.";
  }
  if (form.usageLimit.trim() !== "" && !/^[1-9]\d*$/.test(form.usageLimit.trim())) {
    errors.usageLimit = "Enter a whole number, or leave it empty for no limit.";
  }
  if (Object.keys(errors).length > 0) return { ok: false, errors };

  const input: NewCouponInput = { code, kind: form.kind, value: String(value) };
  if (form.kind === "percent" && form.maxDiscount.trim() !== "") {
    input.max_discount = String(Number(form.maxDiscount));
  }
  if (form.minOrder.trim() !== "") input.min_order_amount = String(Number(form.minOrder));
  if (form.usageLimit.trim() !== "") input.usage_limit = Number(form.usageLimit);
  return { ok: true, input };
}

// --- Reviews -------------------------------------------------------------------------------------

export interface ApiSellerReview {
  id: string;
  rating: number;
  comment: string;
  reviewer: string;
  reply: string;
  replied_at: string | null;
  created_at: string;
  order_number: string;
}

export interface SellerReview {
  id: string;
  rating: number;
  comment: string;
  reviewer: string;
  reply: string;
  at: string;
  orderNumber: string;
}

export function toSellerReview(review: ApiSellerReview): SellerReview {
  return {
    id: review.id,
    rating: review.rating,
    comment: review.comment,
    reviewer: review.reviewer,
    reply: review.reply,
    at: review.created_at,
    orderNumber: review.order_number,
  };
}

// --- Payouts -------------------------------------------------------------------------------------

export interface ApiLedger {
  earned_online: string;
  refunded: string;
  commission_owed_on_cash: string;
  paid_out: string;
  balance: string;
  payouts: { id: string; amount: string; paid_on: string; reference: string; note: string }[];
}

export interface Ledger {
  earnedOnline: number;
  refunded: number;
  commissionOnCash: number;
  paidOut: number;
  balance: number;
  payouts: { id: string; amount: number; paidOn: string; reference: string; note: string }[];
}

export function toLedger(ledger: ApiLedger): Ledger {
  return {
    earnedOnline: Number(ledger.earned_online),
    refunded: Number(ledger.refunded),
    commissionOnCash: Number(ledger.commission_owed_on_cash),
    paidOut: Number(ledger.paid_out),
    balance: Number(ledger.balance),
    payouts: ledger.payouts.map((payout) => ({
      id: payout.id,
      amount: Number(payout.amount),
      paidOn: payout.paid_on,
      reference: payout.reference,
      note: payout.note,
    })),
  };
}

/** One sentence about the balance: who owes whom. */
export function describeBalance(balance: number): string {
  if (balance > 0) return `We owe you ${formatINR(balance)}`;
  if (balance < 0) return `You owe us ${formatINR(-balance)} in commission on cash orders`;
  return "You are all settled";
}
