import clsx from "clsx";
import { Link } from "react-router";

import { formatINR } from "@ils/shared";

import { Button, ButtonLink } from "~/components/ui/Button";
import { EmptyState } from "~/components/ui/EmptyState";
import { Icon } from "~/components/ui/Icon";
import { PageHeader } from "~/components/ui/PageHeader";
import { QuantityControl } from "~/components/ui/Stepper";
import { useCart, type CartGroup } from "~/features/cart/cart-context";
import { toneClassName } from "~/lib/tone";

export default function Cart() {
  const { groups, loading, unavailableShops, clearShop } = useCart();

  return (
    <div className="page page--medium">
      <title>Your cart · IndianLocalStore</title>
      <PageHeader title="Your cart" subtitle={groups.length > 1 ? "Each shop is a separate order" : undefined} />

      {unavailableShops.map((slug) => (
        <p key={slug} className="notice notice--warning" role="alert">
          <Icon name="info" />
          A shop in your cart is no longer available.
          <Button variant="text" onClick={() => clearShop(slug)}>
            Remove its items
          </Button>
        </p>
      ))}

      {groups.length === 0 && loading ? (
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

function CartGroupCard({ group }: { group: CartGroup }) {
  const { setQuantity } = useCart();
  const { shop, lines, subtotal, deliveryFee, meetsMinimum } = group;
  const missing = shop.minOrder - subtotal;

  return (
    <section className="cart-group" aria-label={`Items from ${shop.name}`}>
      <Link to={`/shops/${shop.slug}`} className={clsx("cart-group__shop", toneClassName(shop.tone))}>
        <span className="cart-group__logo">
          <Icon name={shop.icon} filled />
        </span>
        <span className="cart-group__shop-text">
          <span className="cart-group__shop-name">{shop.name}</span>
          <span className="cart-group__shop-meta">
            {shop.isOpen ? `Ready in ~${shop.prepMinutes} min` : "Closed right now"}
          </span>
        </span>
        <Icon name="arrow_forward" />
      </Link>

      <ul className="cart-lines" role="list">
        {lines.map((line) => (
          <li key={line.variantId} className="cart-line">
            <div className="cart-line__text">
              <Link to={`/products/${line.productId}`} className="cart-line__name">
                {line.productName}
              </Link>
              <span className="cart-line__variant">
                {line.variantName} · {formatINR(line.price)}
              </span>
            </div>
            <QuantityControl
              quantity={line.quantity}
              label={`${line.productName} ${line.variantName}`}
              max={line.maxQuantity}
              onChange={(quantity) => setQuantity(line, quantity)}
            />
            <span className="cart-line__total">{formatINR(line.lineTotal)}</span>
          </li>
        ))}
      </ul>

      {!meetsMinimum && (
        <div className="min-order" role="status">
          <p>
            Add <strong>{formatINR(missing)}</strong> more to reach this shop's {formatINR(shop.minOrder)} minimum.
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
          <dd>{!shop.canDeliver ? "Pickup only" : deliveryFee === 0 ? "Free" : formatINR(deliveryFee)}</dd>
        </div>
      </dl>

      <ButtonLink
        to={`/checkout/${shop.slug}`}
        block
        aria-disabled={!meetsMinimum}
        className={clsx(!meetsMinimum && "button--disabled")}
        onClick={(event) => {
          if (!meetsMinimum) event.preventDefault();
        }}
      >
        Checkout · {formatINR(subtotal + (shop.canDeliver ? deliveryFee : 0))}
      </ButtonLink>
    </section>
  );
}
