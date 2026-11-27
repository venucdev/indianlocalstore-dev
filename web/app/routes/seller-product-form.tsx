import { useState } from "react";
import { useNavigate, useParams } from "react-router";

import { Button, ButtonLink } from "~/components/ui/Button";
import { EmptyState } from "~/components/ui/EmptyState";
import { LoadingScreen } from "~/components/ui/LoadingScreen";
import { PageHeader } from "~/components/ui/PageHeader";
import { ProductPhotos } from "~/features/seller/ProductPhotos";
import { NewProductForm, ProductDetailsForm } from "~/features/seller/ProductForm";
import { AddVariantForm, VariantCard } from "~/features/seller/VariantEditor";
import { useArchiveProduct, useMyProduct } from "~/features/seller/queries";
import type { SellerProduct } from "~/features/seller/types";
import { ApiError } from "~/lib/api-client";

export default function SellerProductPage() {
  const { id } = useParams();
  return id ? <EditProduct id={id} /> : <AddProduct />;
}

function AddProduct() {
  const navigate = useNavigate();

  return (
    <div className="page page--narrow">
      <title>Add a product · IndianLocalStore</title>
      <PageHeader title="Add a product" fallbackTo="/seller/products" />
      <NewProductForm
        onSaved={(product) => navigate(`/seller/products/${product.id}`, { replace: true })}
      />
    </div>
  );
}

function EditProduct({ id }: { id: string }) {
  const product = useMyProduct(id);

  if (product.isPending) return <LoadingScreen />;

  if (product.isError || product.data.is_archived) {
    const missing =
      product.isError && product.error instanceof ApiError && product.error.status === 404;
    return (
      <div className="page page--narrow">
        <PageHeader title="Product" fallbackTo="/seller/products" />
        <EmptyState
          icon="inventory_2"
          title={
            missing || product.data?.is_archived
              ? "We couldn't find that product"
              : "We couldn't load this product"
          }
          body={
            missing || product.data?.is_archived
              ? "It may have been removed."
              : "Check your connection and try again."
          }
          action={
            missing || product.data?.is_archived ? (
              <ButtonLink to="/seller/products">Back to products</ButtonLink>
            ) : (
              <Button onClick={() => product.refetch()}>Try again</Button>
            )
          }
        />
      </div>
    );
  }

  return <ProductEditor product={product.data} />;
}

function ProductEditor({ product }: { product: SellerProduct }) {
  const navigate = useNavigate();
  const archive = useArchiveProduct();
  const [confirming, setConfirming] = useState(false);
  const activeSizes = product.variants.filter((variant) => variant.is_active);

  async function remove() {
    await archive.mutateAsync(product.id);
    navigate("/seller/products", { replace: true });
  }

  return (
    <div className="page page--narrow">
      <title>{`${product.name} · IndianLocalStore`}</title>
      <PageHeader title={product.name} subtitle="Edit product" fallbackTo="/seller/products" />

      <div className="stack stack--loose">
        <ProductDetailsForm key={product.updated_at} product={product} />

        <ProductPhotos product={product} />

        <section className="stack" aria-labelledby="sizes-heading">
          <h2 className="section__title" id="sizes-heading">
            Sizes, prices and stock
          </h2>
          <ul className="variant-cards" role="list">
            {product.variants.map((variant) => (
              <VariantCard
                key={variant.id}
                variant={variant}
                onlyOne={variant.is_active && activeSizes.length === 1}
              />
            ))}
          </ul>
          <AddVariantForm product={product} />
        </section>

        <section className="danger-zone" aria-labelledby="remove-heading">
          <h2 className="danger-zone__title" id="remove-heading">
            Remove this product
          </h2>
          <p className="danger-zone__body">
            It disappears for shoppers. Your stock history is kept, so past orders stay accurate.
          </p>
          {confirming ? (
            <div className="confirm-row" role="alertdialog" aria-label="Remove this product?">
              <p>Remove {product.name}?</p>
              <div className="confirm-row__actions">
                <Button variant="text" onClick={() => setConfirming(false)}>
                  Keep it
                </Button>
                <Button variant="tonal" icon="delete" loading={archive.isPending} onClick={remove}>
                  Remove
                </Button>
              </div>
            </div>
          ) : (
            <Button variant="outlined" icon="delete" onClick={() => setConfirming(true)}>
              Remove product
            </Button>
          )}
          {archive.isError && (
            <p className="form-message form-message--error" role="alert">
              We couldn't remove it. Please try again.
            </p>
          )}
        </section>
      </div>
    </div>
  );
}
