import { useState, type FormEvent } from "react";
import { useNavigate, useParams, useSearchParams } from "react-router";

import { formatINR } from "@ils/shared";

import { Button, ButtonLink } from "~/components/ui/Button";
import { EmptyState } from "~/components/ui/EmptyState";
import { Icon } from "~/components/ui/Icon";
import { LoadingScreen } from "~/components/ui/LoadingScreen";
import { OptionCard } from "~/components/ui/OptionCard";
import { PageHeader } from "~/components/ui/PageHeader";
import { SegmentedButton } from "~/components/ui/SegmentedButton";
import { TextAreaField } from "~/components/ui/TextField";
import { checkDeliveryAddress } from "~/features/account/addresses/delivery";
import { formatAddress } from "~/features/account/addresses/format";
import { useAddresses } from "~/features/account/addresses/queries";
import { useCart } from "~/features/cart/cart-context";
import { useOrders, type Fulfillment, type PaymentMethod } from "~/features/orders/orders-context";
import { useShop } from "~/features/shops/queries";
import type { ShopView } from "~/features/shops/shop-view";

export default function Checkout() {
  const { shopSlug } = useParams();
  const shop = useShop(shopSlug);

  if (shop.isPending) return <LoadingScreen />;
  if (shop.isError) {
    return (
      <div className="page page--medium">
        <title>Checkout · IndianLocalStore</title>
        <PageHeader title="Checkout" fallbackTo="/cart" />
        <EmptyState
          icon="storefront"
          title="We couldn't load this shop"
          body="It may have closed, or the connection dropped."
          action={<ButtonLink to="/cart">Back to cart</ButtonLink>}
        />
      </div>
    );
  }
  return <CheckoutPage shop={shop.data} />;
}

function CheckoutPage({ shop }: { shop: ShopView }) {
  const navigate = useNavigate();
  const { groups, clearShop, loading: cartLoading } = useCart();
  const { placeOrder } = useOrders();

  const group = groups.find((g) => g.shop.slug === shop.slug);
  const [fulfillment, setFulfillment] = useState<Fulfillment>(shop.canDeliver ? "delivery" : "pickup");
  const { data: addresses, isPending: addressesLoading, isError: addressesFailed, refetch } = useAddresses();
  const [searchParams] = useSearchParams();
  // Coming back from the address form, ?address= names the one that was just added or edited.
  const [chosenAddressId, setChosenAddressId] = useState(searchParams.get("address") ?? undefined);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>("online");
  const [note, setNote] = useState("");
  const [placing, setPlacing] = useState(false);

  if (!group) {
    // The cart is cleared the moment the order is placed; render nothing while we navigate away.
    if (placing) return null;
    if (cartLoading) return <LoadingScreen />;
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
  const address =
    addresses?.find((a) => a.id === chosenAddressId) ??
    addresses?.find((a) => a.is_default) ??
    addresses?.[0];
  const addressesUnavailable = fulfillment === "delivery" && (addressesLoading || addressesFailed);
  const addressProblem =
    fulfillment === "delivery" && !addressesUnavailable ? checkDeliveryAddress(address, shop) : undefined;
  const nextPath = encodeURIComponent(`/checkout/${shop.slug}`);

  const blocker = !shop.isOpen
    ? `${shop.name} is closed right now.`
    : !group.meetsMinimum
      ? `The minimum order is ${formatINR(shop.minOrder)}.`
      : addressProblem;

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (blocker || addressesUnavailable || !group) return;
    setPlacing(true);

    // TODO(T-5.9): call POST /orders/checkout/ and open Razorpay for online payments.
    const order = placeOrder({
      shopSlug: shop.slug,
      shopName: shop.name,
      shopPhone: shop.phone,
      shopAddress: shop.address,
      fulfillment,
      paymentMethod,
      items: group.lines.map((line) => ({
        name: line.productName,
        variantName: line.variantName,
        unitPrice: line.price,
        quantity: line.quantity,
      })),
      subtotal: group.subtotal,
      deliveryFee,
      total,
      address: fulfillment === "delivery" && address ? formatAddress(address) : undefined,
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
              { value: "pickup", label: "Pickup", icon: "shopping_bag", disabled: !shop.offersPickup },
            ]}
          />
          {!shop.canDeliver && (
            <p className="form-message">
              {shop.offersDelivery
                ? "You're outside this shop's delivery area, so pickup is the only option."
                : "This shop only offers pickup."}
            </p>
          )}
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

            {addressesLoading && <p className="form-message">Loading your addresses…</p>}

            {addressesFailed && (
              <p className="notice notice--warning" role="alert">
                <Icon name="info" />
                We couldn't load your addresses.
                <Button variant="text" onClick={() => refetch()}>
                  Try again
                </Button>
              </p>
            )}

            {addresses?.length === 0 && (
              <div className="stack stack--tight">
                <p className="form-message">You haven't saved a delivery address yet.</p>
                <ButtonLink to={`/account/addresses/new?next=${nextPath}`} icon="add" variant="tonal">
                  Add an address
                </ButtonLink>
              </div>
            )}

            {addresses && addresses.length > 0 && (
              <>
                <div className="stack stack--tight">
                  {addresses.map((option) => (
                    <OptionCard
                      key={option.id}
                      name="address"
                      icon={option.label === "work" ? "work" : option.label === "other" ? "location_on" : "home"}
                      title={`${option.label[0].toUpperCase()}${option.label.slice(1)} · ${option.recipient_name}`}
                      description={formatAddress(option)}
                      checked={option.id === address?.id}
                      onSelect={() => setChosenAddressId(option.id)}
                    />
                  ))}
                </div>
                <div className="chip-row">
                  <ButtonLink to={`/account/addresses/new?next=${nextPath}`} variant="text" icon="add">
                    Add another
                  </ButtonLink>
                  {address && (
                    <ButtonLink to={`/account/addresses/${address.id}?next=${nextPath}`} variant="text" icon="edit">
                      Edit selected
                    </ButtonLink>
                  )}
                </div>
              </>
            )}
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
                  {line.quantity} × {line.productName} ({line.variantName})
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

        <Button type="submit" block loading={placing} disabled={Boolean(blocker) || addressesUnavailable}>
          {paymentMethod === "online" ? `Pay ${formatINR(total)}` : `Place order · ${formatINR(total)}`}
        </Button>
      </form>
    </div>
  );
}
