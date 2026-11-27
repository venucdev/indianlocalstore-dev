import { useMutation } from "@tanstack/react-query";

import { api } from "~/lib/api-client";

interface ApiCouponPreview {
  code: string;
  discount: string;
  subtotal: string;
  items_after_discount: string;
}

export interface AppliedCoupon {
  code: string;
  discount: number;
}

/** Ask what a coupon code would take off this shop's part of the cart. Nothing is used up yet. */
export function usePreviewCoupon(shopId: string) {
  return useMutation({
    mutationFn: async (code: string): Promise<AppliedCoupon> => {
      const preview = await api<ApiCouponPreview>("/coupons/preview/", {
        method: "POST",
        body: { shop_id: shopId, code: code.trim() },
      });
      return { code: preview.code, discount: Number(preview.discount) };
    },
  });
}
