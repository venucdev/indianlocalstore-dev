import { useRef, useState } from "react";

import { imageProblem, withFirst, type SellerProduct } from "@ils/shared";

import { Button } from "~/components/ui/Button";
import { ApiError } from "~/lib/api-client";
import { UploadError } from "~/lib/upload";
import { useAddPicture, useOrderPictures, useRemovePicture } from "./product-photos";

const MAX_PICTURES = 8;

/** A product's pictures: add, remove, and choose which one leads. */
export function ProductPhotos({ product }: { product: SellerProduct }) {
  const input = useRef<HTMLInputElement>(null);
  const add = useAddPicture(product.id);
  const remove = useRemovePicture(product.id);
  const order = useOrderPictures(product.id);
  const [error, setError] = useState<string>();

  const busy = add.isPending || remove.isPending || order.isPending;
  const ids = product.images.map((image) => image.id);

  async function run(work: () => Promise<unknown>) {
    setError(undefined);
    try {
      await work();
    } catch (problem) {
      const known = problem instanceof UploadError || problem instanceof ApiError;
      setError(known ? problem.message : "Something went wrong. Please try again.");
    }
  }

  function handleChosen(file: File | undefined) {
    if (input.current) input.current.value = "";
    if (!file) return;
    const problem = imageProblem(file);
    if (problem) {
      setError(problem);
      return;
    }
    void run(() => add.mutateAsync(file));
  }

  return (
    <section className="stack" aria-labelledby="pictures-heading">
      <h2 className="section__title" id="pictures-heading">
        Pictures
      </h2>
      <p className="form-message">
        Shoppers see these on the product page. The first picture also shows on cards.
      </p>

      {product.images.length > 0 && (
        <ul className="product-photos" role="list">
          {product.images.map((image, index) => (
            <li key={image.id} className="product-photos__item">
              <div className="product-photos__image">
                {image.url && <img src={image.url} alt={`${product.name}, picture ${index + 1}`} />}
                {index === 0 && <span className="product-photos__lead">Leads</span>}
              </div>
              <div className="photo-picker__actions">
                {index > 0 && (
                  <Button
                    variant="text"
                    disabled={busy}
                    onClick={() => void run(() => order.mutateAsync(withFirst(ids, image.id)))}
                  >
                    Make first
                  </Button>
                )}
                <Button
                  variant="text"
                  disabled={busy}
                  onClick={() => void run(() => remove.mutateAsync(image.id))}
                >
                  Remove
                </Button>
              </div>
            </li>
          ))}
        </ul>
      )}

      <Button
        variant="tonal"
        loading={add.isPending}
        disabled={busy || product.images.length >= MAX_PICTURES}
        onClick={() => input.current?.click()}
      >
        {product.images.length >= MAX_PICTURES ? "Picture limit reached" : "Add a picture"}
      </Button>
      {error && (
        <p className="form-message form-message--error" role="alert">
          {error}
        </p>
      )}
      <input
        ref={input}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        className="visually-hidden"
        aria-label="Choose a picture"
        onChange={(event) => handleChosen(event.target.files?.[0])}
      />
    </section>
  );
}
