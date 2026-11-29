// What a shopper sees of a shop's reviews, and the "tell me when it's back" list.

/** GET /shops/{slug}/reviews/ (one page). The reviewer's name is already shortened: "Asha K.". */
export interface ApiShopReview {
  id: string;
  rating: number;
  comment: string;
  reviewer: string;
  reply: string;
  replied_at: string | null;
  created_at: string;
}

export interface ShopReview {
  id: string;
  rating: number;
  comment: string;
  reviewer: string;
  /** The shop's answer, empty until it replies. */
  reply: string;
  at: string;
}

export function toShopReview(review: ApiShopReview): ShopReview {
  return {
    id: review.id,
    rating: review.rating,
    comment: review.comment,
    reviewer: review.reviewer,
    reply: review.reply,
    at: review.created_at,
  };
}

/** "★★★★☆" for 4, so a rating reads the same on every screen and to a screen reader's eye. */
export function starText(rating: number): string {
  const whole = Math.max(0, Math.min(5, Math.round(rating)));
  return "★".repeat(whole) + "☆".repeat(5 - whole);
}

/** "4.5 out of 5 from 12 reviews". */
export function describeRating(average: number, count: number): string {
  return `${average.toFixed(1)} out of 5 from ${count} ${count === 1 ? "review" : "reviews"}`;
}

/** GET /me/stock-alerts/: the sizes the shopper is waiting for. */
export interface ApiStockAlerts {
  variant_ids: string[];
}

/** What to say when someone asks to be told, or can't. */
export function stockAlertMessage(state: "waiting" | "added" | "removed"): string {
  switch (state) {
    case "waiting":
      return "We'll tell you when it's back.";
    case "added":
      return "Done. We'll send you a notification when it's back.";
    case "removed":
      return "You won't be told about this one.";
  }
}
