import {
  couponInput,
  describeCoupon,
  EMPTY_COUPON_FORM,
  formatDateTime,
  type CouponForm,
} from "@ils/shared";
import { useState, type FormEvent } from "react";

import { Button } from "~/components/ui/Button";
import { Dialog } from "~/components/ui/Dialog";
import { EmptyState } from "~/components/ui/EmptyState";
import { PageHeader } from "~/components/ui/PageHeader";
import { SegmentedButton } from "~/components/ui/SegmentedButton";
import { TextField } from "~/components/ui/TextField";
import { useCoupons, useCreateCoupon, useSetCouponActive } from "~/features/seller/extras-queries";
import { ApiError } from "~/lib/api-client";

export default function SellerCoupons() {
  const coupons = useCoupons();
  const setActive = useSetCouponActive();
  const [creating, setCreating] = useState(false);

  return (
    <div className="page">
      <title>Coupons · IndianLocalStore</title>
      <PageHeader
        title="Coupons"
        subtitle="Codes your shoppers can use at checkout. The discount comes off your items."
        fallbackTo="/seller"
        actions={
          <Button icon="add" onClick={() => setCreating(true)}>
            New coupon
          </Button>
        }
      />

      {coupons.isError ? (
        <EmptyState
          icon="info"
          title="We couldn't load your coupons"
          body="Check your connection and try again."
          action={<Button onClick={() => coupons.refetch()}>Try again</Button>}
        />
      ) : coupons.isPending ? (
        <p className="form-message" role="status">
          Loading…
        </p>
      ) : coupons.data.length === 0 ? (
        <EmptyState
          icon="sell"
          title="No coupons yet"
          body="Make a code like DIWALI10 and tell your regulars about it."
          action={<Button onClick={() => setCreating(true)}>Make a coupon</Button>}
        />
      ) : (
        <ul className="coupon-list" role="list">
          {coupons.data.map((coupon) => (
            <li key={coupon.id} className="coupon-card">
              <div className="coupon-card__text">
                <span className="coupon-card__code">{coupon.code}</span>
                <span>{describeCoupon(coupon)}</span>
                <span className="data-table__sub">
                  Used {coupon.uses}
                  {coupon.usageLimit !== null && ` of ${coupon.usageLimit}`}
                  {coupon.endsAt && ` · ends ${formatDateTime(coupon.endsAt)}`}
                </span>
              </div>
              <Button
                variant={coupon.isActive ? "outlined" : "tonal"}
                disabled={setActive.isPending}
                onClick={() => setActive.mutate({ id: coupon.id, active: !coupon.isActive })}
              >
                {coupon.isActive ? "Switch off" : "Switch on"}
              </Button>
            </li>
          ))}
        </ul>
      )}

      <Dialog open={creating} title="New coupon" onClose={() => setCreating(false)}>
        <NewCouponForm onDone={() => setCreating(false)} />
      </Dialog>
    </div>
  );
}

function NewCouponForm({ onDone }: { onDone: () => void }) {
  const create = useCreateCoupon();
  const [form, setForm] = useState<CouponForm>(EMPTY_COUPON_FORM);
  const [errors, setErrors] = useState<Partial<Record<keyof CouponForm, string>>>({});

  const field = (name: keyof CouponForm) => ({
    value: form[name],
    error: errors[name],
    onChange: (event: { target: { value: string } }) =>
      setForm((current) => ({ ...current, [name]: event.target.value })),
  });

  function submit(event: FormEvent) {
    event.preventDefault();
    const result = couponInput(form);
    if (!result.ok) {
      setErrors(result.errors);
      return;
    }
    setErrors({});
    create.mutate(result.input, {
      onSuccess: onDone,
      onError: (error) => {
        if (error instanceof ApiError && error.fields.code) {
          setErrors({ code: error.fields.code[0] });
        }
      },
    });
  }

  return (
    <form className="stack" onSubmit={submit} noValidate>
      <TextField label="Code" autoCapitalize="characters" maxLength={20} {...field("code")} />
      <SegmentedButton
        label="Kind of discount"
        value={form.kind}
        onChange={(kind) => setForm((current) => ({ ...current, kind }))}
        options={[
          { value: "percent", label: "Percent off" },
          { value: "flat", label: "Rupees off" },
        ]}
      />
      <TextField
        label={form.kind === "percent" ? "Percent (1 to 90)" : "Rupees off"}
        inputMode="decimal"
        {...field("value")}
      />
      {form.kind === "percent" && (
        <TextField
          label="Most it can take off (optional)"
          inputMode="decimal"
          {...field("maxDiscount")}
        />
      )}
      <TextField label="Smallest order (optional)" inputMode="decimal" {...field("minOrder")} />
      <TextField
        label="Most times it can be used (optional)"
        inputMode="numeric"
        supportingText="Each shopper can use it once."
        {...field("usageLimit")}
      />

      {create.isError && !errors.code && (
        <p className="form-message form-message--error" role="alert">
          {create.error instanceof ApiError
            ? create.error.message
            : "We couldn't save it. Please try again."}
        </p>
      )}
      <div className="dialog__actions">
        <Button variant="text" onClick={onDone}>
          Cancel
        </Button>
        <Button type="submit" loading={create.isPending}>
          Save coupon
        </Button>
      </div>
    </form>
  );
}
