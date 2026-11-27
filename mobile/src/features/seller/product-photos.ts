import type { SellerImage } from "@ils/shared";
import { useMutation, useQueryClient } from "@tanstack/react-query";

import { api } from "~/lib/api-client";
import { useAuth } from "~/lib/auth";
import { choosePhoto, uploadPhoto } from "~/lib/upload";

/** Every change refreshes the seller's data, which carries each product's pictures. */
function usePictureMutation<Input, Output>(work: (input: Input) => Promise<Output>) {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: work,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["seller", user?.id] }),
  });
}

/** Pick a picture, upload it to Cloudinary, then attach it to the product. Nothing if they back out. */
export const useAddPicture = (productId: string) =>
  usePictureMutation(async (source: "gallery" | "camera") => {
    const photo = await choosePhoto(source);
    if (!photo) return null;
    const publicId = await uploadPhoto(photo, "product_image");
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

export const useOrderPictures = (productId: string) =>
  usePictureMutation((ids: string[]) =>
    api<SellerImage[]>(`/seller/products/${encodeURIComponent(productId)}/images/order/`, {
      method: "POST",
      body: { ids },
    }),
  );
