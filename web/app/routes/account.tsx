import { Link } from "react-router";

import { Button, ButtonLink } from "~/components/ui/Button";
import { Icon } from "~/components/ui/Icon";
import { PageHeader } from "~/components/ui/PageHeader";
import { SegmentedButton } from "~/components/ui/SegmentedButton";
import { useAuth } from "~/features/auth/auth-context";
import { useLocationContext } from "~/features/location/location-context";
import { useTheme } from "~/lib/theme";

export default function Account() {
  const { place } = useLocationContext();
  const { theme, setTheme } = useTheme();
  const { status, user, logout } = useAuth();

  return (
    <div className="page page--medium">
      <title>Your profile · IndianLocalStore</title>
      <PageHeader title="Your profile" />

      <section className="profile-card">
        <span className="profile-card__avatar">
          <Icon name="person" filled />
        </span>

        {user ? (
          <div className="profile-card__identity">
            <h2 className="profile-card__name">{user.full_name}</h2>
            <p className="profile-card__email">{user.email}</p>
          </div>
        ) : (
          <div>
            <h2 className="profile-card__name">Welcome</h2>
            <p className="profile-card__hint">Sign in to track orders and save your details.</p>
            {status === "anonymous" && (
              <div className="profile-card__actions">
                <ButtonLink to="/login">Sign in</ButtonLink>
                <ButtonLink to="/register" variant="outlined">
                  Create account
                </ButtonLink>
              </div>
            )}
          </div>
        )}
      </section>

      <nav className="menu-list" aria-label="Account">
        <Link to="/orders" className="menu-list__item">
          <Icon name="receipt_long" />
          <span>Your orders</span>
          <Icon name="arrow_forward" />
        </Link>
        {user && (
          <Link to="/account/addresses" className="menu-list__item">
            <Icon name="location_on" />
            <span>Saved addresses</span>
            <Icon name="arrow_forward" />
          </Link>
        )}
        <Link to="/notifications" className="menu-list__item">
          <Icon name="notifications" />
          <span>Notifications</span>
          <Icon name="arrow_forward" />
        </Link>
        <Link to="/location" className="menu-list__item">
          <Icon name="location_on" />
          <span>
            Delivery location
            <small>
              {place.area}, {place.city} {place.pincode}
            </small>
          </span>
          <Icon name="arrow_forward" />
        </Link>
      </nav>

      <section className="stack" aria-labelledby="appearance-heading">
        <h2 className="section__title" id="appearance-heading">
          Appearance
        </h2>
        <SegmentedButton
          label="Theme"
          value={theme}
          onChange={setTheme}
          options={[
            { value: "system", label: "Device", icon: "brightness_auto" },
            { value: "light", label: "Light", icon: "light_mode" },
            { value: "dark", label: "Dark", icon: "dark_mode" },
          ]}
        />
      </section>

      <section className="sell-card">
        <Icon name="storefront" filled />
        <div>
          <h2 className="sell-card__title">Own a shop?</h2>
          <p className="sell-card__body">
            Put your shop in front of neighbours who are already looking for you. Seller sign-up opens soon.
          </p>
        </div>
      </section>

      {user && (
        <Button variant="outlined" icon="logout" block onClick={logout}>
          Sign out
        </Button>
      )}
    </div>
  );
}
