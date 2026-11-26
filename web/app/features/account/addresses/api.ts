import { api } from "~/lib/api-client";
import type { Address, AddressInput } from "@ils/shared";

export const listAddresses = () => api<Address[]>("/me/addresses/");

export const createAddress = (input: AddressInput) =>
  api<Address>("/me/addresses/", { method: "POST", body: input });

export const updateAddress = (id: string, input: Partial<AddressInput>) =>
  api<Address>(`/me/addresses/${id}/`, { method: "PATCH", body: input });

export const deleteAddress = (id: string) => api(`/me/addresses/${id}/`, { method: "DELETE" });

export const makeDefaultAddress = (id: string) =>
  api<Address>(`/me/addresses/${id}/make-default/`, { method: "POST" });
