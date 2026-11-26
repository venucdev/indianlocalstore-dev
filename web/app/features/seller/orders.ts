import { queryString, type ApiSellerOrder, type OrderStatus, type Page } from "@ils/shared";

import { api } from "~/lib/api-client";

export const listShopOrders = (statuses: OrderStatus[], page: number) =>
  api<Page<ApiSellerOrder>>(
    `/seller/orders/?${queryString({ status: statuses.join(","), page, page_size: 20 })}`,
  );

export const getShopOrder = (id: string) =>
  api<ApiSellerOrder>(`/seller/orders/${encodeURIComponent(id)}/`);

export const moveShopOrder = (id: string, toStatus: OrderStatus, reason = "") =>
  api<ApiSellerOrder>(`/seller/orders/${encodeURIComponent(id)}/transition/`, {
    method: "POST",
    body: { to_status: toStatus, reason },
  });
