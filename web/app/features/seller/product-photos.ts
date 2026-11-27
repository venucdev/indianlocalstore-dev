import type { SellerImage } from "@ils/shared";
import { useMutation, useQueryClient } from "@tanstack/react-query";

import { useAuth } from "~/features/auth/auth-context";
import { api } from "~/lib/api-client";
import { uploadImage } from "~/lib/upload";

/** Every change refreshes the seller's data, which carries each product's pictures. */
function usePictureMutation<Input, Output>(work: (input: Input) => Promise<Output>) {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: work,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["seller", user?.id] }),
  });
}

/** Upload a chosen picture to Cloudinary, then attach it to the product. */
export const useAddPicture = (productId: string) =>
  usePictureMutation(async (file: File) => {
    const publicId = await uploadImage(file, "product_image");
    return api<SellerImage>(`/seller/products/${encodeURIComponent(productId)}/images/`, {
      method: "POST",
      body: { public_id: publicId },
    });
  });

export const useRemovePicture = (productId: string) =>
  usePictureMutation((imageId: string) =>
    api(
      `/seller/products/${encodeURIComponent(productId)}/images/${encodeURIComponent(imageId)}/`,
      { method: "DELETE" },
    ),
  );

/** Put the pictures in this order; the first one leads on cards. */
export const useOrderPictures = (productId: string) =>
  usePictureMutation((ids: string[]) =>
    api<SellerImage[]>(`/seller/products/${encodeURIComponent(productId)}/images/order/`, {
      method: "POST",
      body: { ids },
    }),
  );
