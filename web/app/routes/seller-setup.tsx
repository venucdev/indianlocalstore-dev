import { Navigate, useNavigate } from "react-router";

import { Icon } from "~/components/ui/Icon";
import { LoadingScreen } from "~/components/ui/LoadingScreen";
import { useAuth } from "~/features/auth/auth-context";
import { toLocalPhone } from "~/features/account/addresses/format";
import { ShopForm } from "~/features/seller/ShopForm";
import { useMyShop } from "~/features/seller/queries";

/** The first thing a new seller does: tell us about the shop. */
export default function SellerSetup() {
  const { user } = useAuth();
  const shop = useMyShop();
  const navigate = useNavigate();

  if (shop.isPending) return <LoadingScreen />;
  if (shop.data) return <Navigate to="/seller" replace />;

  return (
    <div className="page page--narrow">
      <title>Open your shop · IndianLocalStore</title>

      <section className="setup-hero">
        <span className="setup-hero__art">
          <Icon name="storefront" filled />
        </span>
        <h1 className="setup-hero__title">Let's open your shop</h1>
        <p className="setup-hero__lead">
          Tell us about your shop. You can change anything later, and add products right after.
        </p>
      </section>

      <ShopForm defaultPhone={user?.phone ? toLocalPhone(user.phone) : ""} onSaved={() => navigate("/seller", { replace: true })} />
    </div>
  );
}
