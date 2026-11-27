import clsx from "clsx";
import { Link } from "react-router";

import { formatINR } from "@ils/shared";

import { ButtonLink } from "~/components/ui/Button";
import { EmptyState } from "~/components/ui/EmptyState";
import { Icon } from "~/components/ui/Icon";
import { PageHeader } from "~/components/ui/PageHeader";
import { QuantityControl } from "~/components/ui/Stepper";
import { useAuth } from "~/features/auth/auth-context";
import { useCart, type CartGroup, type CartLine } from "~/features/cart/cart-context";
import { toneClassName } from "~/lib/tone";

export default function Cart() {
  const { groups, loading, itemCount } = useCart();
  const { status } = useAuth();

  return (
    <div className="page page--medium">
      <title>Your cart · IndianLocalStore</title>
      <PageHeader
        title="Your cart"
        subtitle={groups.length > 1 ? "Each shop is a separate order" : undefined}
      />

      {status === "anonymous" ? (
        <EmptyState
          icon="shopping_cart"
          title="Sign in to see your cart"
          body={
            itemCount > 0
              ? `You have ${itemCount} ${itemCount === 1 ? "item" : "items"} waiting. Sign in and they will be in your cart.`
              : "Your cart is saved to your account, so it follows you from phone to laptop."
          }
          action={<ButtonLink to="/login?next=%2Fcart">Sign in</ButtonLink>}
        />
      ) : loading ? (
        <p className="form-message" role="status">
          Loading your cart…
        </p>
      ) : groups.length === 0 ? (
        <EmptyState
          icon="shopping_cart"
          title="Your cart is empty"
          body="Add something from a shop near you and it will show up here."
          action={<ButtonLink to="/nearby">Browse nearby shops</ButtonLink>}
        />
      ) : (
        <div className="stack">
          {groups.map((group) => (
            <CartGroupCard key={group.shop.slug} group={group} />
          ))}
        </div>
      )}
    </div>
  );
}

const PROBLEM_TEXT: Record<NonNullable<CartLine["problem"]>, (line: CartLine) => string> = {
  unavailable: () => "No longer available",
  out_of_stock: (line) => (line.maxQuantity === 0 ? "Sold out" : `Only ${line.maxQuantity} left`),
};

function CartGroupCard({ group }: { group: CartGroup }) {
  const { setQuantity, quantityOf } = useCart();
  const { shop, lines, subtotal, deliveryFee, meetsMinimum, ready } = group;
  const missing = shop.minOrder - subtotal;
  const fee = shop.offersDelivery ? deliveryFee : 0;
  const canCheckOut = meetsMinimum && ready && shop.isOpen;

  return (
    <section className="cart-group" aria-label={`Items from ${shop.name}`}>
      <Link
        to={`/shops/${shop.slug}`}
        className={clsx("cart-group__shop", toneClassName(shop.tone))}
      >
        <span className="cart-group__logo">
          <Icon name="storefront" filled />
        </span>
        <span className="cart-group__shop-text">
          <span className="cart-group__shop-name">{shop.name}</span>
          <span className="cart-group__shop-meta">
            {shop.isOpen ? "Open now" : "Closed right now"}
          </span>
        </span>
        <Icon name="arrow_forward" />
      </Link>

      <ul className="cart-lines" role="list">
        {lines.map((line) => {
          const quantity = quantityOf(line.variantId);
          return (
            <li key={line.variantId} className="cart-line">
              <div className="cart-line__text">
                <Link to={`/products/${line.productId}`} className="cart-line__name">
                  {line.productName}
                </Link>
                <span className="cart-line__variant">
                  {line.variantName} · {formatINR(line.price)}
                </span>
                {line.problem && (
                  <span className="cart-line__problem" role="status">
                    <Icon name="warning" />
                    {PROBLEM_TEXT[line.problem](line)}
                  </span>
                )}
              </div>
              <QuantityControl
                quantity={quantity}
                label={`${line.productName} ${line.variantName}`}
                // A line that is short of stock can only go down, never up.
                max={line.problem ? quantity : line.maxQuantity}
                onChange={(next) => setQuantity(line.variantId, next)}
              />
              <span className="cart-line__total">{formatINR(line.lineTotal)}</span>
            </li>
          );
        })}
      </ul>

      {!ready && (
        <p className="notice notice--warning" role="status">
          <Icon name="info" />
          Reduce or remove the items marked above to check out.
        </p>
      )}

      {!meetsMinimum && (
        <div className="min-order" role="status">
          <p>
            Add <strong>{formatINR(missing)}</strong> more to reach this shop's{" "}
            {formatINR(shop.minOrder)} minimum.
          </p>
          <progress value={subtotal} max={shop.minOrder} aria-label="Progress to minimum order" />
        </div>
      )}

      <dl className="bill">
        <div className="bill__row">
          <dt>Subtotal</dt>
          <dd>{formatINR(subtotal)}</dd>
        </div>
        <div className="bill__row">
          <dt>Delivery</dt>
          <dd>{!shop.offersDelivery ? "Pickup only" : fee === 0 ? "Free" : formatINR(fee)}</dd>
        </div>
      </dl>

      <ButtonLink
        to={`/checkout/${shop.slug}`}
        block
        aria-disabled={!canCheckOut}
        className={clsx(!canCheckOut && "button--disabled")}
        onClick={(event) => {
          if (!canCheckOut) event.preventDefault();
        }}
      >
        {!shop.isOpen
          ? "Shop is closed"
          : canCheckOut
            ? `Checkout · ${formatINR(subtotal + fee)}`
            : "Checkout"}
      </ButtonLink>
    </section>
  );
}
