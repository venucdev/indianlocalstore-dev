import { zodResolver } from "@hookform/resolvers/zod";
import { useState } from "react";
import { useForm } from "react-hook-form";

import { formatINR } from "@ils/shared";

import { Button } from "~/components/ui/Button";
import { TextField } from "~/components/ui/TextField";
import { showServerError } from "~/features/auth/form-errors";
import { ApiError } from "~/lib/api-client";
import { useAddVariant, useChangeStock, useDeactivateVariant, useUpdateVariant } from "./queries";
import { blankVariant, variantSchema, variantToInput, type VariantValues } from "./product-form";
import type { SellerProduct, SellerVariant } from "./types";

const SIZE_FIELDS = ["name", "price", "sale_price", "stock_quantity"] as const;

function StockControl({ variant }: { variant: SellerVariant }) {
  const change = useChangeStock();
  const [amount, setAmount] = useState("");
  const [error, setError] = useState<string>();

  const quantity = Number(amount);
  const valid = Number.isInteger(quantity) && quantity > 0 && quantity <= 100_000;

  async function apply(direction: 1 | -1) {
    setError(undefined);
    try {
      await change.mutateAsync({
        id: variant.id,
        change: direction * quantity,
        reason: direction === 1 ? "restock" : "adjustment",
      });
      setAmount("");
    } catch (failure) {
      setError(
        failure instanceof ApiError ? failure.message : "Something went wrong. Please try again.",
      );
    }
  }

  const low = variant.stock_quantity <= variant.low_stock_threshold;

  return (
    <div className="stock-control">
      <p className="stock-control__now">
        <span className={low ? "stock-pill stock-pill--low" : "stock-pill"}>
          {variant.stock_quantity === 0 ? "Out of stock" : `${variant.stock_quantity} in stock`}
        </span>
        {low && variant.stock_quantity > 0 && (
          <span className="stock-control__hint">Running low</span>
        )}
      </p>
      <div className="stock-control__row">
        <input
          className="stock-control__input"
          inputMode="numeric"
          aria-label={`Units to add or remove for ${variant.name}`}
          placeholder="Units"
          value={amount}
          onChange={(event) => setAmount(event.target.value.replace(/\D/g, "").slice(0, 6))}
        />
        <Button
          variant="tonal"
          icon="add"
          disabled={!valid}
          loading={change.isPending}
          onClick={() => apply(1)}
        >
          Add
        </Button>
        <Button
          variant="outlined"
          icon="remove"
          disabled={!valid || change.isPending}
          onClick={() => apply(-1)}
        >
          Remove
        </Button>
      </div>
      {error && (
        <p className="form-message form-message--error" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}

export function VariantCard({ variant, onlyOne }: { variant: SellerVariant; onlyOne: boolean }) {
  const update = useUpdateVariant();
  const deactivate = useDeactivateVariant();
  const [formError, setFormError] = useState<string>();
  const [saved, setSaved] = useState(false);

  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting, isDirty },
  } = useForm<VariantValues>({
    resolver: zodResolver(variantSchema),
    defaultValues: {
      name: variant.name,
      price: String(Number(variant.price)),
      sale_price: variant.sale_price ? String(Number(variant.sale_price)) : "",
      stock_quantity: String(variant.stock_quantity),
    },
  });

  async function onSubmit(values: VariantValues) {
    setFormError(undefined);
    setSaved(false);
    const { name, price, sale_price } = variantToInput(values);
    try {
      await update.mutateAsync({ id: variant.id, input: { name, price, sale_price } });
      setSaved(true);
    } catch (error) {
      setFormError(showServerError(error, setError, SIZE_FIELDS));
    }
  }

  return (
    <li className={variant.is_active ? "variant-card" : "variant-card variant-card--off"}>
      <header className="variant-card__header">
        <h3 className="variant-card__name">{variant.name}</h3>
        <span className="variant-card__price">
          {variant.sale_price ? (
            <>
              {formatINR(Number(variant.sale_price))} <s>{formatINR(Number(variant.price))}</s>
            </>
          ) : (
            formatINR(Number(variant.price))
          )}
        </span>
      </header>

      {variant.is_active ? (
        <>
          <StockControl variant={variant} />
          <form className="variant-card__form" onSubmit={handleSubmit(onSubmit)} noValidate>
            <TextField label="Size" error={errors.name?.message} {...register("name")} />
            <div className="field-pair">
              <TextField
                label="Price (₹)"
                inputMode="decimal"
                error={errors.price?.message}
                {...register("price")}
              />
              <TextField
                label="Sale price (₹)"
                inputMode="decimal"
                error={errors.sale_price?.message}
                {...register("sale_price")}
              />
            </div>
            {formError && (
              <p className="form-message form-message--error" role="alert">
                {formError}
              </p>
            )}
            {saved && !isDirty && (
              <p className="form-message form-message--success" role="status">
                Saved.
              </p>
            )}
            <div className="variant-card__actions">
              <Button type="submit" variant="tonal" loading={isSubmitting} disabled={!isDirty}>
                Save size
              </Button>
              <Button
                variant="text"
                icon="visibility_off"
                disabled={onlyOne}
                loading={deactivate.isPending}
                title={onlyOne ? "A product needs at least one size shoppers can buy." : undefined}
                onClick={() => deactivate.mutate(variant.id)}
              >
                Stop selling
              </Button>
            </div>
          </form>
        </>
      ) : (
        <p className="variant-card__off-note">Not being sold. Its stock history is kept.</p>
      )}
    </li>
  );
}

export function AddVariantForm({ product }: { product: SellerProduct }) {
  const add = useAddVariant(product.id);
  const [open, setOpen] = useState(false);
  const [formError, setFormError] = useState<string>();

  const {
    register,
    handleSubmit,
    setError,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<VariantValues>({
    resolver: zodResolver(variantSchema),
    defaultValues: blankVariant(),
  });

  async function onSubmit(values: VariantValues) {
    setFormError(undefined);
    try {
      await add.mutateAsync(variantToInput(values));
      reset(blankVariant());
      setOpen(false);
    } catch (error) {
      setFormError(showServerError(error, setError, SIZE_FIELDS));
    }
  }

  if (!open) {
    return (
      <Button variant="tonal" icon="add" onClick={() => setOpen(true)}>
        Add another size
      </Button>
    );
  }

  return (
    <form
      className="form-card"
      onSubmit={handleSubmit(onSubmit)}
      noValidate
      aria-label="Add a size"
    >
      <TextField label="Size" error={errors.name?.message} {...register("name")} />
      <div className="field-trio">
        <TextField
          label="Price (₹)"
          inputMode="decimal"
          error={errors.price?.message}
          {...register("price")}
        />
        <TextField
          label="Sale price (₹)"
          inputMode="decimal"
          error={errors.sale_price?.message}
          {...register("sale_price")}
        />
        <TextField
          label="In stock"
          inputMode="numeric"
          error={errors.stock_quantity?.message}
          {...register("stock_quantity")}
        />
      </div>
      {formError && (
        <p className="form-message form-message--error" role="alert">
          {formError}
        </p>
      )}
      <div className="variant-card__actions">
        <Button type="submit" loading={isSubmitting}>
          Add size
        </Button>
        <Button variant="text" onClick={() => setOpen(false)}>
          Cancel
        </Button>
      </div>
    </form>
  );
}
