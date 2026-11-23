import { Link } from "react-router";

import { Icon } from "~/components/ui/Icon";
import { PageHeader } from "~/components/ui/PageHeader";
import { SegmentedButton } from "~/components/ui/SegmentedButton";
import { useLocationContext } from "~/features/location/location-context";
import { useTheme } from "~/lib/theme";

// TODO(T-5.4): replace the guest card with the signed-in profile once login exists.
export default function Account() {
  const { place } = useLocationContext();
  const { theme, setTheme } = useTheme();

  return (
    <div className="page page--medium">
      <title>Your profile · IndianLocalStore</title>
      <PageHeader title="Your profile" />

      <section className="profile-card">
        <span className="profile-card__avatar">
          <Icon name="person" filled />
        </span>
        <div>
          <h2 className="profile-card__name">Welcome</h2>
          <p className="profile-card__hint">Sign in to track orders and save addresses. Coming soon.</p>
        </div>
      </section>

      <nav className="menu-list" aria-label="Account">
        <Link to="/orders" className="menu-list__item">
          <Icon name="receipt_long" />
          <span>Your orders</span>
          <Icon name="arrow_forward" />
        </Link>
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
    </div>
  );
}
