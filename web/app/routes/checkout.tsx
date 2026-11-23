import { useState, type FormEvent } from "react";
import { data, useNavigate } from "react-router";

import { formatINR } from "@ils/shared";

import type { Route } from "./+types/checkout";
import { Button, ButtonLink } from "~/components/ui/Button";
import { EmptyState } from "~/components/ui/EmptyState";
import { Icon } from "~/components/ui/Icon";
import { OptionCard } from "~/components/ui/OptionCard";
import { PageHeader } from "~/components/ui/PageHeader";
import { SegmentedButton } from "~/components/ui/SegmentedButton";
import { TextAreaField } from "~/components/ui/TextField";
import { sampleAddresses } from "~/features/account/sample-addresses";
import { useCart } from "~/features/cart/cart-context";
import { useOrders, type Fulfillment, type PaymentMethod } from "~/features/orders/orders-context";
import { findShop } from "~/features/shops/sample-data";
import { useShop, type ShopView } from "~/features/shops/shop-view";

export function clientLoader({ params }: Route.ClientLoaderArgs) {
  const shop = findShop(params.shopSlug);
  if (!shop) {
    throw data("Shop not found", { status: 404 });
  }
  return { shop };
}

export default function Checkout({ loaderData }: Route.ComponentProps) {
  const shop = useShop(loaderData.shop.slug);
  return shop ? <CheckoutPage shop={shop} /> : null;
}

function CheckoutPage({ shop }: { shop: ShopView }) {
  const navigate = useNavigate();
  const { groups, clearShop } = useCart();
  const { placeOrder } = useOrders();

  const group = groups.find((g) => g.shop.slug === shop.slug);
  const [fulfillment, setFulfillment] = useState<Fulfillment>(shop.canDeliver ? "delivery" : "pickup");
  const [addressId, setAddressId] = useState(sampleAddresses[0].id);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>("online");
  const [note, setNote] = useState("");
  const [placing, setPlacing] = useState(false);

  if (!group) {
    // The cart is cleared the moment the order is placed; render nothing while we navigate away.
    if (placing) return null;
    return (
      <div className="page page--medium">
        <title>Checkout · IndianLocalStore</title>
        <PageHeader title="Checkout" fallbackTo="/cart" />
        <EmptyState
          icon="shopping_cart"
          title="Nothing to check out"
          body={`Your cart has no items from ${shop.name}.`}
          action={<ButtonLink to={`/shops/${shop.slug}`}>Back to shop</ButtonLink>}
        />
      </div>
    );
  }

  const deliveryFee = fulfillment === "delivery" ? group.deliveryFee : 0;
  const total = group.subtotal + deliveryFee;
  const address = sampleAddresses.find((a) => a.id === addressId);
  const blocker = !shop.isOpen
    ? `${shop.name} is closed. It opens at ${shop.opensAt}.`
    : !group.meetsMinimum
      ? `The minimum order is ${formatINR(shop.minOrder)}.`
      : undefined;

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (blocker || !group) return;
    setPlacing(true);

    // TODO(T-5.9): call POST /orders/checkout/ and open Razorpay for online payments.
    const order = placeOrder({
      shopSlug: shop.slug,
      fulfillment,
      paymentMethod,
      items: group.lines.map((line) => ({
        name: line.product.name,
        variantName: line.variant.name,
        unitPrice: line.variant.price,
        quantity: line.quantity,
      })),
      subtotal: group.subtotal,
      deliveryFee,
      total,
      address: fulfillment === "delivery" ? address?.line : undefined,
      note: note.trim() || undefined,
    });
    clearShop(shop.slug);
    navigate(`/orders/${order.id}`, { replace: true });
  }

  return (
    <div className="page page--medium">
      <title>Checkout · IndianLocalStore</title>
      <PageHeader title="Checkout" subtitle={shop.name} fallbackTo="/cart" />

      <form className="stack stack--loose" onSubmit={handleSubmit}>
        <section className="stack" aria-labelledby="fulfillment-heading">
          <h2 className="section__title" id="fulfillment-heading">
            How do you want it?
          </h2>
          <SegmentedButton
            label="Delivery or pickup"
            value={fulfillment}
            onChange={setFulfillment}
            options={[
              { value: "delivery", label: "Delivery", icon: "two_wheeler", disabled: !shop.canDeliver },
              { value: "pickup", label: "Pickup", icon: "shopping_bag" },
            ]}
          />
          {!shop.canDeliver && <p className="form-message">This shop only offers pickup.</p>}
          {fulfillment === "pickup" && (
            <p className="notice">
              <Icon name="location_on" />
              Collect from {shop.address}
            </p>
          )}
        </section>

        {fulfillment === "delivery" && (
          <section className="stack" aria-labelledby="address-heading">
            <h2 className="section__title" id="address-heading">
              Deliver to
            </h2>
            <div className="stack stack--tight">
              {sampleAddresses.map((option) => (
                <OptionCard
                  key={option.id}
                  name="address"
                  icon={option.icon}
                  title={option.label}
                  description={option.line}
                  checked={option.id === addressId}
                  onSelect={() => setAddressId(option.id)}
                />
              ))}
            </div>
          </section>
        )}

        <section className="stack" aria-labelledby="payment-heading">
          <h2 className="section__title" id="payment-heading">
            Payment
          </h2>
          <div className="stack stack--tight">
            <OptionCard
              name="payment"
              icon="payments"
              title="Pay online"
              description="UPI, cards or netbanking"
              checked={paymentMethod === "online"}
              onSelect={() => setPaymentMethod("online")}
            />
            <OptionCard
              name="payment"
              icon="currency_rupee"
              title={fulfillment === "pickup" ? "Pay at the shop" : "Cash on delivery"}
              description={fulfillment === "pickup" ? "Pay when you collect" : "Pay when it arrives"}
              checked={paymentMethod === "cod"}
              onSelect={() => setPaymentMethod("cod")}
            />
          </div>
        </section>

        <TextAreaField
          label="Note for the shop (optional)"
          maxLength={300}
          value={note}
          onChange={(event) => setNote(event.target.value)}
          supportingText={`${note.length}/300`}
        />

        <section className="summary" aria-labelledby="summary-heading">
          <h2 className="section__title" id="summary-heading">
            Order summary
          </h2>
          <ul className="summary__items" role="list">
            {group.lines.map((line) => (
              <li key={line.variantId}>
                <span>
                  {line.quantity} × {line.product.name} ({line.variant.name})
                </span>
                <span>{formatINR(line.lineTotal)}</span>
              </li>
            ))}
          </ul>
          <dl className="bill">
            <div className="bill__row">
              <dt>Subtotal</dt>
              <dd>{formatINR(group.subtotal)}</dd>
            </div>
            <div className="bill__row">
              <dt>{fulfillment === "delivery" ? "Delivery" : "Pickup"}</dt>
              <dd>{deliveryFee === 0 ? "Free" : formatINR(deliveryFee)}</dd>
            </div>
            <div className="bill__row bill__row--total">
              <dt>Total</dt>
              <dd>{formatINR(total)}</dd>
            </div>
          </dl>
        </section>

        {blocker && (
          <p className="notice notice--warning" role="alert">
            <Icon name="info" />
            {blocker}
          </p>
        )}

        <Button type="submit" block loading={placing} disabled={Boolean(blocker)}>
          {paymentMethod === "online" ? `Pay ${formatINR(total)}` : `Place order · ${formatINR(total)}`}
        </Button>
      </form>
    </div>
  );
}
