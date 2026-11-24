import { useState } from "react";
import { Navigate } from "react-router";

import { Icon } from "~/components/ui/Icon";
import { LoadingScreen } from "~/components/ui/LoadingScreen";
import { PageHeader } from "~/components/ui/PageHeader";
import { ShopForm } from "~/features/seller/ShopForm";
import { useMyShop } from "~/features/seller/queries";

/** Change the shop's details, delivery rules and opening hours. */
export default function SellerShopSettings() {
  const shop = useMyShop();
  const [savedAt, setSavedAt] = useState<number>();

  if (shop.isPending) return <LoadingScreen />;
  if (!shop.data) return <Navigate to="/seller/setup" replace />;

  return (
    <div className="page page--narrow">
      <title>My shop · IndianLocalStore</title>
      <PageHeader title="My shop" subtitle="Details, delivery and opening hours" fallbackTo="/seller" />

      {savedAt && (
        <p key={savedAt} className="notice notice--success" role="status">
          <Icon name="check_circle" filled />
          Your changes are saved.
        </p>
      )}

      <ShopForm
        shop={shop.data}
        onSaved={() => {
          setSavedAt(Date.now());
          window.scrollTo({ top: 0, behavior: "smooth" });
        }}
      />
    </div>
  );
}
