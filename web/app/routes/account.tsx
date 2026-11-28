import { Link } from "react-router";

import { Button, ButtonLink } from "~/components/ui/Button";
import { Icon } from "~/components/ui/Icon";
import { PageHeader } from "~/components/ui/PageHeader";
import { useAuth } from "~/features/auth/auth-context";
import { useLocationContext } from "~/features/location/location-context";
import { useMyShop } from "~/features/seller/queries";

/** "Lakshmi K" becomes "LK". */
function initials(name: string): string {
  const letters = name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((word) => word[0]);
  return letters.join("").toUpperCase() || "?";
}

export default function Account() {
  const { status, user, logout } = useAuth();

  return (
    <div className="page page--medium">
      <title>Your profile · IndianLocalStore</title>
      <PageHeader title="Your profile" />

      {user ? (
        <ProfileHero
          name={user.full_name}
          email={user.email}
          verified={user.is_verified}
          seller={user.role === "seller"}
        />
      ) : (
        <GuestHero ready={status === "anonymous"} />
      )}

      <QuickLinks signedIn={Boolean(user)} />
      <ShopCard role={user?.role} />

      {user && (
        <Button variant="outlined" icon="logout" block onClick={logout}>
          Sign out
        </Button>
      )}
    </div>
  );
}

function ProfileHero({
  name,
  email,
  verified,
  seller,
}: {
  name: string;
  email: string;
  verified: boolean;
  seller: boolean;
}) {
  return (
    <section className="profile-hero" aria-label="Your account">
      <span className="profile-hero__avatar" aria-hidden="true">
        {initials(name)}
      </span>
      <div className="profile-hero__identity">
        <h2 className="profile-hero__name">{name}</h2>
        <p className="profile-hero__email">{email}</p>
        <p className="profile-hero__badges">
          {verified && (
            <span className="profile-hero__badge">
              <Icon name="verified" filled />
              Verified
            </span>
          )}
          {seller && (
            <span className="profile-hero__badge">
              <Icon name="storefront" filled />
              Shop owner
            </span>
          )}
        </p>
      </div>
    </section>
  );
}

function GuestHero({ ready }: { ready: boolean }) {
  return (
    <section className="profile-hero profile-hero--guest" aria-label="Sign in">
      <span className="profile-hero__avatar" aria-hidden="true">
        <Icon name="person" filled />
      </span>
      <div className="profile-hero__identity">
        <h2 className="profile-hero__name">Welcome</h2>
        <p className="profile-hero__email">Sign in to track orders and save your details.</p>
        {ready && (
          <div className="profile-hero__actions">
            <ButtonLink to="/login">Sign in</ButtonLink>
            <ButtonLink to="/register" variant="tonal">
              Create account
            </ButtonLink>
          </div>
        )}
      </div>
    </section>
  );
}

function QuickLinks({ signedIn }: { signedIn: boolean }) {
  const { place } = useLocationContext();

  return (
    <nav className="quick-links" aria-label="Account">
      <Link to="/orders" className="quick-link">
        <span className="quick-link__icon quick-link__icon--primary">
          <Icon name="receipt_long" filled />
        </span>
        <span className="quick-link__title">Your orders</span>
        <span className="quick-link__hint">Track and reorder</span>
      </Link>
      {signedIn && (
        <Link to="/account/addresses" className="quick-link">
          <span className="quick-link__icon quick-link__icon--secondary">
            <Icon name="home_pin" filled />
          </span>
          <span className="quick-link__title">Saved addresses</span>
          <span className="quick-link__hint">Where we deliver</span>
        </Link>
      )}
      {signedIn && (
        <Link to="/chats" className="quick-link">
          <span className="quick-link__icon quick-link__icon--secondary">
            <Icon name="forum" filled />
          </span>
          <span className="quick-link__title">Messages</span>
          <span className="quick-link__hint">Chat with shops</span>
        </Link>
      )}
      {signedIn && (
        <Link to="/account/wishlist" className="quick-link">
          <span className="quick-link__icon quick-link__icon--tertiary">
            <Icon name="favorite" filled />
          </span>
          <span className="quick-link__title">Wishlist</span>
          <span className="quick-link__hint">Saved for later</span>
        </Link>
      )}
      {signedIn && (
        <Link to="/account/settings" className="quick-link">
          <span className="quick-link__icon quick-link__icon--secondary">
            <Icon name="settings" filled />
          </span>
          <span className="quick-link__title">Settings</span>
          <span className="quick-link__hint">Name, phone, alerts</span>
        </Link>
      )}
      <Link to="/location" className="quick-link">
        <span className="quick-link__icon quick-link__icon--tertiary">
          <Icon name="location_on" filled />
        </span>
        <span className="quick-link__title">Delivery area</span>
        <span className="quick-link__hint">
          {place.area}, {place.city}
        </span>
      </Link>
      <Link to="/privacy" className="quick-link">
        <span className="quick-link__icon quick-link__icon--primary">
          <Icon name="shield" filled />
        </span>
        <span className="quick-link__title">Privacy policy</span>
        <span className="quick-link__hint">How we use your data</span>
      </Link>
      <Link to="/terms" className="quick-link">
        <span className="quick-link__icon quick-link__icon--secondary">
          <Icon name="description" filled />
        </span>
        <span className="quick-link__title">Terms of use</span>
        <span className="quick-link__hint">The rules of the app</span>
      </Link>
    </nav>
  );
}

function ShopCard({ role }: { role: string | undefined }) {
  const seller = role === "seller";
  const shop = useMyShop();

  if (seller && shop.data) {
    return (
      <Link to="/seller" className="shop-promo shop-promo--own">
        <span className="shop-promo__art">
          <Icon name="storefront" filled />
        </span>
        <span className="shop-promo__text">
          <span className="shop-promo__eyebrow">Your shop</span>
          <span className="shop-promo__title">{shop.data.name}</span>
          <span className="shop-promo__body">Manage products, stock and opening hours.</span>
        </span>
        <Icon name="arrow_forward" />
      </Link>
    );
  }

  return (
    <section className="shop-promo" aria-labelledby="sell-heading">
      <span className="shop-promo__art">
        <Icon name="storefront" filled />
      </span>
      <div className="shop-promo__text">
        <h2 className="shop-promo__title" id="sell-heading">
          Own a shop?
        </h2>
        <p className="shop-promo__body">
          Put your shop in front of neighbours who are already looking for you. Set up takes a few
          minutes.
        </p>
        <ButtonLink
          to={role ? "/seller" : "/register?next=%2Fseller"}
          variant="tonal"
          icon="arrow_forward"
        >
          {seller ? "Finish setting up" : "Start selling"}
        </ButtonLink>
      </div>
    </section>
  );
}
